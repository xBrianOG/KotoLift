# Supplemental English course pronunciation bank

Public original authored course vocabulary and guided practice utterances only.
No learner account text, external inference, paid API, browser speech synthesis
or robotic fallback. Existing Japanese 251-clip v2 pack and earlier English
banks remain untouched.

Input JSON `{"en":["Exact word","Exact sentence?"]}` uses NFC + trim only:
capitalization and sentence punctuation are significant. The headword or
listening-facing utterance must match the source content exactly. Optional
`phonemeOverrides` maps an exact headword to explicitly reviewed Kokoro/eSpeak
phonemes when context-free tokenization produces a wrong stress or ambiguous
reading. These are validated against the approved model vocabulary; they
change only the spoken pronunciation, never its displayed key. In this release,
`fresh produce` uses noun stress, `recall` uses the intended verb stress,
and `nauseous` uses the common American /ˈnɔːʃəs/ pronunciation. Do not feed
translations or personal notes unless they are independently authored public
English lesson speech.

Run in an isolated cloud folder with verified offline full-precision Kokoro
v1.0 ONNX, af_bella speed .90, and the same FFmpeg loudnorm/64kbps mono 24kHz
encoder used by the earlier static bank. SHA-256 verifies both model and voice
assets. Dependencies are the pinned Kokoro/ONNX stack.

```sh
ROOT=/path/to/previous/existing/checkout
export PYTHONPATH=/tmp/sumi-voice-compute/prod-deps
export NODE_PATH="$ROOT/node_modules"
export OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=2
python scripts/generate-english-extra-pronunciation.py \
  --input english-extra-utterances.json --base "$ROOT" \
  --v3-base /tmp/sumi-voice-compute \
  --work /tmp/english-extra-working --release /tmp/english-extra-release \
  --threads 2 --jobs 2
```

`--base` is read-only. Reuse an existing recording only after matching the
exact original utterance, not an ambiguous normalized alias. Prior v3 source
snapshot must match the current index and ZIP hashes; original course-v1 IDs
match authored source, and prior expansion/Wave2 archives verify expected clip
SHA-256 before copying. A reused clip is decoded again. These options reduce
new synthesis, while keeping all supplemental asset URLs independently
resolvable. `--v3-base` may be omitted if the base still has the original v3
source. `--kokoro-model` and `--kokoro-voices` override local asset paths,
not hashes.

The tool serializes eSpeak phonemization, uses bounded parallel local ONNX
inference (two workers), splits long phrases only on word/punctuation
boundaries, checks finite PCM and voiced energy, then decodes and hashes every
MP3. Resumable provenance is persisted after each clip in
`--work/checked-clips.json`; rerun on a merged manifest with the same work
folder to regenerate only missing or changed clips. Failures are explicit;
no partial release manifest and no substitute voice.

Release artifacts:
- `src/content/englishCoursePronunciationExtraIndex.json`: `{en:{text:"20hex.mp3"}}`
- `public/assets/course-pronunciation-v3-extra-en-NNN.zip`: deterministic
  ZIP_STORED parts, each <= 750 KiB.
- `public/assets/course-pronunciation-v3-extra-packs.json`: version 3 manifest,
  exact pack hashes, byte lengths and clip filenames.
- `public/assets/course-pronunciation-v3-extra-credits.txt`: public voice credits.

Copy those artifacts and supplemental scripts into the release candidate;
append `&& node scripts/extract-english-extra-pronunciation.cjs` to predev and
prebuild without changing previous extraction steps. Ignore only the generated
`public/assets/course-pronunciation-v3-extra/` direct output folder in Git.
The extractor checks exact hash-derived keys, archive SHA/CRC, unique clip
coverage and header/size, then replaces only its dedicated generated output
directory. Run `python scripts/verify-english-extra-pronunciation.py --root .`
after build to independently verify every direct clip equals its ZIP member
and fully decodes to valid 24kHz mono MP3 with a non-silent waveform.

Lookup: `index.en[text.normalize('NFC').trim()]`; URL
`/assets/course-pronunciation-v3-extra/en/<clip>`. Missing audio explicitly
unavailable, never fall back to device voice. Audio credits link:
`/assets/course-pronunciation-v3-extra-credits.txt`.
