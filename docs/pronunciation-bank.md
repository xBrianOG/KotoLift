# Public pronunciation clips

The English/Japanese pronunciation bank contains original public lesson phrases and common diagnostic Japanese words only. It never uses account data or personal flashcards. Matched cards play the encoded MP3; unknown cards still use device speech and the explicit browser-voice fallback. Audio packs are lazy-loaded, same-origin and cached by the PWA.

Generation (no paid TTS API):
- Python: install `pyopenjtalk==0.4.1`, `piper-tts==1.3.0`, and their dependencies in an isolated local environment; FFmpeg and Node/npm are required.
- Download the [Piper LJSpeech model and adjacent config](https://huggingface.co/rhasspy/piper-voices/tree/v1.0.0/en/en_US/ljspeech/medium) under the published license. The Japanese voice is the bundled Open JTalk HTS Mei voice (CC BY 3.0). See `public/assets/pronunciation-credits.txt`.
- Run `python scripts/generate-pronunciation-bank.py --english-model /path/to/en_US-ljspeech-medium.onnx` from the repository. The public catalog is pulled from the checked-in curriculum, not the database.
- For any replacement of published audio, bump `v1` in the asset filenames and lookup URLs so installed PWAs cannot reuse stale cached media.
- Run the bank/unit tests and real media browser smoke test. Do not silently substitute synthesized clips for recorded native speaker pronunciation; these clips are synthetic reference speech, not accent grades.
