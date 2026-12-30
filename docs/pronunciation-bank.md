# Public pronunciation clips

The English/Japanese pronunciation bank contains original public lesson phrases and common diagnostic Japanese words only. It never uses account data or personal flashcards. Matched cards play the encoded MP3; unknown cards still use device speech and the explicit browser-voice fallback. Versioned same-origin MP3s are served directly; the PWA handles byte-range requests.

Generation (no paid TTS API):
- Python: install `pyopenjtalk==0.4.1`, `piper-tts==1.3.0`, and their dependencies in an isolated local environment; FFmpeg and Node/npm are required.
- Download the [Piper LJSpeech model and adjacent config](https://huggingface.co/rhasspy/piper-voices/tree/v1.0.0/en/en_US/ljspeech/medium) under the published license. The Japanese voice is the bundled Open JTalk HTS Mei voice (CC BY 3.0). See `public/assets/pronunciation-credits.txt`.
- Run `python scripts/generate-pronunciation-bank.py --english-model /path/to/en_US-ljspeech-medium.onnx` from the repository. The public catalog is pulled from the checked-in curriculum, not the database.
- For any replacement of published audio, bump `v1` in the asset filenames and lookup URLs so installed PWAs cannot reuse stale cached media.
- Run the bank/unit tests and real media browser smoke test. Do not silently substitute synthesized clips for recorded native speaker pronunciation; these clips are synthetic reference speech, not accent grades.

## Version 2: neural speech
The v2 English/Japanese bank used Kokoro v1.0, with `af_heart` and `jf_alpha`, at intentionally slower speeds (0.85 and 0.83). Audio is rendered once locally, not through an online inference service. The app adds an optional pitch-preserving 0.8× Slow control. The v1 pack is retained for already-open/cached clients.

Use Python 3.12 with `kokoro-onnx==0.4.9`, `misaki[ja]==0.9.4`, `unidic-lite==1.0.8`, ONNX Runtime, NumPy, FFmpeg and Node. Download the full-precision `kokoro-v1.0.onnx` and `voices-v1.0.bin` from the [pinned ONNX model release](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.1). Then run:
`python scripts/generate-pronunciation-bank-v2.py --model path/to/kokoro-v1.0.onnx --voices path/to/voices-v1.0.bin`.
The generator checks the input type for fractional speed, verifies each waveform, and requires exact catalogue coverage. Do not incrementally replace assets at existing versioned URLs: bump the filenames and lookup URLs for future releases.

## Version 3: listener-selected voices
Japanese uses VOICEVOX Nemo 0.26.0, male voice 1 (style ID 10001, speed 0.82), with the required credit displayed by the player and in the active credits file. See [VOICEVOX Nemo terms](https://voicevox.hiroshiba.jp/nemo/term/). English uses Kokoro Bella (`af_bella`, US English, speed 0.90). Both were selected after auditioning samples. The static clips are rendered locally, not from user accounts or an online TTS API.

Start the [CPU VOICEVOX Nemo engine](https://github.com/VOICEVOX/voicevox_nemo_engine/releases/tag/0.26.0) locally on port 51232, using the official engine release. Install the Kokoro dependencies from v2 (Japanese G2P no longer needed) and run:
`python scripts/generate-pronunciation-bank-v3.py --model path/to/kokoro-v1.0.onnx --voices path/to/voices-v1.0.bin --nemo http://127.0.0.1:51232`.
Keep the previously published packs and credits; the v3 URLs intentionally avoid the old service-worker cache.

## Direct playback
`npm run build` (and `npm run dev`) expands the checked-in v3 archives to individual same-origin MP3s via `scripts/extract-pronunciation-bank.cjs`. The generated folder is ignored by Git and validated against the manifest. Known phrases always retry their selected voice; device fallback requires a separate action after selected audio fails. Uncatalogued phrases are clearly labelled as device voice. The service worker passes uncached byte-range requests through and serves correctly bounded ranges from complete cached assets, rather than trying to cache HTTP 206 responses.
