import 'dotenv/config';
import { webcrypto } from 'node:crypto';

// Polyfill for Node.js < 20 which doesn't have global crypto by default
if (!globalThis.crypto) {
  (globalThis as any).crypto = webcrypto;
}

import express from "express";
import videoRouter from "./routes/video.js";
import authRouter from "./routes/auth.js";
import usageRouter from "./routes/usage.js";
import transcriptRouter from "./routes/transcript.js";
import transcribeRouter from "./routes/transcribe.js";
import explainRouter from "./routes/explain.js";
import vocabularyRouter from "./routes/vocabulary.js";
import lessonsRouter from "./routes/lessons.js";
import conjugationsRouter from "./routes/conjugations.js";
import assessmentRouter from "./routes/assessment.js";
import categoriesRouter from "./routes/categories.js";
import progressRouter from "./routes/progress.js";
import flashcardsRouter from "./routes/flashcards.js";
import studyRouter from "./routes/study.js";
import pronunciationRouter from './routes/pronunciation.js';
import { getPronunciationConfig, wakePronunciationWorker } from './services/pronunciationWorker.js';
import ttsRouter from "./routes/tts.js";
import regenerateExamplesRouter from "./routes/regenerateExamples.js";
import cors from "cors";
import { createChatgptPluginRouter } from "./integrations/chatgptMcp.js";
import fs from "fs";

import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

// Ensure data directory exists for user accounts
const dataDir = path.join(__dirname, "../data");
if (!fs.existsSync(dataDir)) {
  console.log('📁 Creating data directory...');
  fs.mkdirSync(dataDir, { recursive: true });
}

// CORS must be FIRST - before any routes
app.use(cors({
  origin: "*",
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));

// Private, disabled by default until the registered OAuth client is configured.
app.use(createChatgptPluginRouter());
// Study sync allows up to 1000 small records; video/audio upload is disabled.
// Bound request parsing well below the free instance's memory ceiling.
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '256kb', parameterLimit: 200 }));
// Accept raw text/plain bodies (used by the YouTube cookies upload
// endpoint, where the user POSTs a cookies.txt file directly).
app.use(express.text({ type: 'text/plain', limit: '5mb' }));

// API Routes
app.use("/api/video", videoRouter);
app.use("/api/auth", authRouter);
app.use("/api/usage", usageRouter);
app.use("/api/transcript", transcriptRouter);
app.use("/api/transcribe", transcribeRouter);
app.use("/api/explain", explainRouter);
app.use("/api/vocabulary", vocabularyRouter);
app.use("/api/lessons", lessonsRouter);
app.use("/api/conjugations", conjugationsRouter);
app.use("/api/assessment", assessmentRouter);
app.use("/api/categories", categoriesRouter);
app.use("/api/progress", progressRouter);
app.use("/api/flashcards", flashcardsRouter);
app.use("/api/pronunciation", pronunciationRouter);
app.use("/api/tts", ttsRouter);
app.use("/api/study", studyRouter);
app.use("/api/regenerate-examples", regenerateExamplesRouter);

app.get("/api/health", (req, res) => {
  res.json({ 
    status: "ok",
    version: "1.0.3-whisper",
    timestamp: new Date().toISOString(),
    hasOpenAI: !!process.env.OPENAI_API_KEY,
    environment: "railway"
  });
});

app.listen(Number(PORT), '0.0.0.0', () => {
  // Log only validation flags; never disclose the shared credential or origin.
  const configured = getPronunciationConfig();
  const enabled = process.env.PRONUNCIATION_ENABLED === 'true';
  let originValid = false;
  try { const url = new URL(process.env.PRONUNCIATION_GENERATOR_ORIGIN || ''); originValid = url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash && url.pathname === '/'; } catch { /* not configured */ }
  const key = process.env.PRONUNCIATION_GENERATOR_SECRET || '';
  console.info('Pronunciation worker configuration', { configured: !!configured, enabled, originValid, secretValid: key.length >= 32 && !/\s/.test(key) });
  wakePronunciationWorker();
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`📹 Video analysis: POST /api/video/analyze`);
  console.log(`🔐 Auth: POST /api/auth/apple`);
  console.log(`📊 Usage: GET /api/usage/me`);
});
