# Offline, exact-text, public-course pronunciation batch

This tool processes independently authored public lesson utterances only. Never
feed account cards or microphone recordings into it. No network endpoints other
than the verified local VOICEVOX Nemo engine on loopback; model files must already
exist on the cloud computer. No paid inference or device voices.

Input JSON example:
```json
{
  "en": ["Good morning."],
  "ja": ["窓が開きました。", "開く", "あ", "ぬ"],
  "readings": {
    "窓が開きました。": "まどがあきました。",
    "開く": "あく",
    "あ": "あ",
    "ぬ": "ぬ"
  },
  "spokenOverrides": {
    "窓が開きました。": "窓があきました。"
  }
}
```

NFC + trim is the exact displayed-text key; case and punctuation remain
significant. Standalone Japanese lexemes with authored kana are verified against
engine mora readings. A phonologically ambiguous kanji reading is rendered using
the authored kana, not guessed. The exact original prompt remains the manifest
key. Full sentences use the written original so particles are pronounced in
context. A manually audited, pedagogically necessary correction
(`spokenOverrides`) replaces only the intended spoken text, not the UI key.
Ordinary modern づ/ず and ぢ/じ equivalences, long-vowel spellings and を/お
are accounted for when comparing kana. Readings are orthographic, not automatic
phonetic or pitch-accent certification.

Run locally in an isolated cloud folder (Python 3.12 and ffmpeg/ffprobe; Kokoro
requires the already installed pinned kokoro-onnx/Numpy/ONNX Runtime packages):
```sh
PYTHONPATH=/tmp/sumi-voice-compute/prod-deps OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=2 \
  python scripts/generate-course-pronunciation-batch.py \
    --input original-course-utterances.json \
    --base /path/to/unchanged/prior/checkout \
    --work /tmp/course-audio-working \
    --release /tmp/course-audio-release \
    --threads 2 --jobs 2
```

Model overrides: `--nemo-dir`, `--nemo-archive`, `--kokoro-model`,
`--kokoro-voices`. The built-in defaults point at the previously verified
cloud-local assets. The release archive and English binary model/voices are
verified by pinned SHA-256; existing extracted VOICEVOX files must exactly match
the archive (including relative bundled library symlink targets). The approved
local full-precision voices use VOICEVOX Nemo Male 1 style 10001 speed .82 and
Kokoro Bella af_bella speed .90. Same offline FFmpeg loudnorm, mono 24kHz,
64kbps MP3 recipe as the v3 static bank.

Optional base checkout is read-only. Reuse an existing v3 clip only when the
first source representative is the **same exact utterance**; do not confuse
normalized aliases, differing punctuation, or a specific authored reading
target. Existing course-v1 public vocabulary files are eligible by matching
stable source ID/text. Each reused/generated file is decoded fully by FFmpeg,
verified sample rate/channel/duration and voiced energy, then hashed. The tool
saves per-text resumable provenance, spoken text, kana, duration and SHA-256 to
`--work/checked-clips.json`. Repeat the command with the same work folder
to resume; existing valid clips with identical recipe/reading are not synthesized
again. A failure is explicit; no partial manifest is emitted and no device
voice is substituted.

Release artifacts:
- `src/content/coursePronunciationIndex.json`: `{en:{text:"20hex.mp3"},ja:{...}}`
- `public/assets/course-pronunciation-v2-{en|ja}-NNN.zip`: exact deterministic
  ZIP_STORED parts no larger than 750 KiB each.
- `public/assets/course-pronunciation-v2-packs.json`: pack checksums, byte
  counts, exact clip lists and language.
- `public/assets/course-pronunciation-credits-v2.txt`: public voice attribution.

Copy those artifacts and the two scripts into the release candidate only,
then append `&& node scripts/extract-course-pronunciation-bank.cjs` to the
existing predev/prebuild scripts. Ignore the generated direct output directory
`public/assets/course-pronunciation-v2/` in Git. The extractor verifies the
ZIP digest/CRC, exact hashed filename, unique language/clip coverage, and audio
header/size before replacing its dedicated generated output folder. Do not edit
existing v3 static packs or extraction.

A frontend exact lookup by `text.normalize('NFC').trim()` plus language
resolves `/assets/course-pronunciation-v2/{lang}/{clip}`. Credit link:
`/assets/course-pronunciation-credits-v2.txt`. Existing course or v3
audio fallbacks may resolve only verified matching natural audio. If no approved
audio exists, show an unavailable control rather than speechSynthesis/device voice.

New course enrollment has no runtime model inference quota cost. Actual iPhone
playback and learner review should still be verified.
