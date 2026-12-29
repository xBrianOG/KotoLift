import { Router } from 'express';
import { requireSession, authenticatedUserId } from '../services/sessionAuth.js';
import { privateAudioCacheKey } from '../services/privateAudioCache.js';
import { spawn } from 'child_process';
import { join } from 'path';
import { tmpdir } from 'os';
import { existsSync, unlinkSync, mkdirSync, statSync, readFileSync, writeFileSync } from 'fs';
import OpenAI from 'openai';

const router = Router();

// Leave the old global cache untouched; never reuse it across accounts.
const CACHE_DIR = join(tmpdir(), 'tts-private-v2');

if (!existsSync(CACHE_DIR)) {
  try {
    mkdirSync(CACHE_DIR, { recursive: true, mode: 0o700 });
  } catch { /* Cache directory creation is best-effort; speech remains available. */ }
}

const openai = process.env.OPENAI_API_KEY
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null;

const VOICE_BY_LANG: Record<string, string> = {
  en: 'nova',
  ja: 'alloy',
  es: 'shimmer',
};

const MIN_VALID_AUDIO_BYTES = 1000;
const SHORT_TEXT_THRESHOLD = 8;
const JA_VOICE_CHAIN: string[] = ['alloy', 'shimmer', 'onyx', 'nova'];
const PAUSE_PREFIX = '… ';

async function generateOpenAITTS(text: string, voice: string, model: string = 'tts-1'): Promise<Buffer | null> {
  if (!openai) {
    return null;
  }

  try {
    const response = await openai.audio.speech.create({
      model,
      voice: voice as any,
      input: text,
      response_format: 'wav',
    });

    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length < MIN_VALID_AUDIO_BYTES) {
      console.error(`[TTS] OpenAI returned unexpectedly short audio (${buffer.length} bytes)`);
      return null;
    }
    return buffer;
  } catch (err) {
    console.error('[TTS] Provider request failed');
    return null;
  }
}

interface TTSAttempt {
  buffer: Buffer;
  source: string;
}

async function tryOpenAITTSChain(text: string, lang: string, preferredVoice?: string): Promise<TTSAttempt | null> {
  const isShort = text.length <= SHORT_TEXT_THRESHOLD;
  const defaultVoices = lang === 'ja' ? JA_VOICE_CHAIN : [VOICE_BY_LANG[lang] || 'alloy'];
  const voices = preferredVoice && !defaultVoices.includes(preferredVoice)
    ? [preferredVoice, ...defaultVoices]
    : defaultVoices;
  const model = 'tts-1';

  for (const voice of voices) {
    const buf = await generateOpenAITTS(text, voice, model);
    if (buf) {
      return { buffer: buf, source: `openai:${voice}:${model}` };
    }
  }

  if (isShort) {
    const buf = await generateOpenAITTS(PAUSE_PREFIX + text, voices[0], model);
    if (buf) {
      return { buffer: buf, source: `openai:pause-prefix:${voices[0]}:${model}` };
    }
  }

  return null;
}

async function generateMacOSTTS(owner: string, text: string, voice: string, rate: number): Promise<Buffer | null> {
  if (process.platform !== 'darwin') {
    return null;
  }

  const cacheKey = privateAudioCacheKey(owner, text, voice, rate, 'say');
  const wavPath = join(CACHE_DIR, `${cacheKey}.wav`);
  const aiffPath = join(CACHE_DIR, `${cacheKey}.aiff`);

  if (existsSync(wavPath)) {
    try {
      const stats = statSync(wavPath);
      if (stats.size > 0) {
        return readFileSync(wavPath);
      }
    } catch { /* Unreadable cache entry is treated as a cache miss. */ }
  }

  const sayArgs: string[] = [];
  if (voice && voice !== 'default') {
    sayArgs.push('-v', voice);
  }
  sayArgs.push('-r', String(Math.round(200 * rate)));
  sayArgs.push('-o', aiffPath);
  sayArgs.push(text);

  const sayResult = await new Promise<boolean>((resolve) => {
    const proc = spawn('say', sayArgs);
    let stderr = '';
    proc.stderr.on('data', d => { stderr += d.toString(); });
    proc.on('error', () => resolve(false));
    proc.on('close', (code) => {
      if (code !== 0) {
        console.error('[TTS] Local voice generation failed');
        resolve(false);
        return;
      }
      resolve(true);
    });
  });

  if (!sayResult) {
    return null;
  }

  const convertResult = await new Promise<boolean>((resolve) => {
    const proc = spawn('afconvert', ['-f', 'WAVE', '-d', 'LEI16@44100', aiffPath, wavPath]);
    let stderr = '';
    proc.stderr.on('data', d => { stderr += d.toString(); });
    proc.on('error', (err) => {
      console.error('[TTS] Audio conversion failed');
      resolve(false);
    });
    proc.on('close', (code) => {
      if (code !== 0) {
        console.error('[TTS] Audio conversion failed');
        resolve(false);
        return;
      }
      resolve(true);
    });
  });

  try { unlinkSync(aiffPath); } catch { /* Temporary file cleanup is best-effort. */ }

  if (!convertResult) {
    return null;
  }

  try {
    const buffer = readFileSync(wavPath);
    return buffer;
  } catch (e) {
    console.error('[TTS] Audio read failed');
    return null;
  }
}

router.post('/', requireSession, async (req, res) => {
  try {
    const owner = authenticatedUserId(req);
    const { text, voice, rate = 0.9, lang = 'en' } = req.body || {};
    if (!['ja','en','es'].includes(lang) || typeof rate !== 'number' || !Number.isFinite(rate) || rate < 0.25 || rate > 4 || (voice !== undefined && (typeof voice !== 'string' || voice.length > 40))) return res.status(400).json({error:'Invalid audio preferences'});
    
    if (!text || typeof text !== 'string') {
      return res.status(400).json({ error: 'text required' });
    }

    if (text.length > 500) {
      return res.status(400).json({ error: 'text too long' });
    }

    const cacheKey = privateAudioCacheKey(owner, text, `${lang}:${voice ?? 'auto'}`, rate, 'tts-1');
    const cachePath = join(CACHE_DIR, `${cacheKey}.wav`);

    if (existsSync(cachePath)) {
      try {
        const stats = statSync(cachePath);
        if (stats.size > 0) {
          const cached = readFileSync(cachePath);
          res.set({
            'Content-Type': 'audio/wav',
            'Content-Length': String(cached.length),
            'Cache-Control': 'no-store',
            'Accept-Ranges': 'bytes',
          });
          return res.send(cached);
        }
      } catch { /* Unreadable cache entry is treated as a cache miss. */ }
    }

    const result = await tryOpenAITTSChain(text, lang, voice);
    const audioBuffer = result?.buffer ?? null;
    const ttsSource = result?.source ?? 'failed';

    if (audioBuffer) {
      try {
        writeFileSync(cachePath, audioBuffer, { mode: 0o600 });
      } catch { /* Cache write is optional; the generated audio can still be returned. */ }

      res.set({
        'Content-Type': 'audio/wav',
        'Content-Length': String(audioBuffer.length),
        'Cache-Control': 'no-store',
        'Accept-Ranges': 'bytes',
        'X-TTS-Source': ttsSource,
      });
      return res.send(audioBuffer);
    }

    if (process.platform === 'darwin') {
      console.log('[TTS] OpenAI chain exhausted, trying macOS say (local dev)');
      const fallbackVoice = lang === 'ja' ? 'Kyoko' : lang === 'es' ? 'Mónica' : 'Samantha';
      const sayBuffer = await generateMacOSTTS(owner, text, fallbackVoice, rate);
      if (sayBuffer) {
        const sayCacheKey = privateAudioCacheKey(owner, text, `say:${fallbackVoice}`, rate, 'say');
        const sayCachePath = join(CACHE_DIR, `${sayCacheKey}.wav`);
        try { writeFileSync(sayCachePath, sayBuffer, { mode: 0o600 }); } catch { /* Cache write is optional; the generated audio can still be returned. */ }
        res.set({
          'Content-Type': 'audio/wav',
          'Content-Length': String(sayBuffer.length),
          'Cache-Control': 'no-store',
          'Accept-Ranges': 'bytes',
          'X-TTS-Source': `say:${fallbackVoice}`,
        });
        return res.send(sayBuffer);
      }
    }

    return res.status(503).json({
      error: 'TTS unavailable',
      message: 'OpenAI TTS chain exhausted (all voices returned empty audio) and no platform fallback is available on this host.',
    });
  } catch (err) {
    console.error('[TTS] Audio request failed');
    res.status(500).json({ error: 'Internal error' });
  }
});

router.get('/voices', (req, res) => {
  if (process.platform !== 'darwin') {
    res.json({ voices: [], message: 'Only available on macOS' });
    return;
  }
  
  const proc = spawn('say', ['-v', '?']);
  let stdout = '';
  proc.stdout.on('data', d => { stdout += d.toString(); });
  proc.on('close', () => {
    const voices = stdout
      .split('\n')
      .filter(Boolean)
      .map(line => {
        const match = line.match(/^(\S+)\s+/);
        return match ? match[1] : null;
      })
      .filter(Boolean);
    res.json({ voices });
  });
});

export default router;