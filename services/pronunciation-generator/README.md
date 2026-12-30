# Sumitomo Benkyō pronunciation worker

**Isolated optional service. Do not change the main Vite/Vercel project, Render
backend, Supabase database or Tanne hosting just to deploy it.** This implementation
is a candidate for a separate, personal/noncommercial Vercel Hobby project with
two per-file Python Functions. It generates actual speech locally inside the
function, using the exact models and pace selected for the v3 static bank.

- Japanese: VOICEVOX Nemo Male 1 / 男声1, style 10001, engine release 0.26.0
  contains the native 0.17.0 core; speed .82. The direct core uses the release's
  dictionary/model. It isn't the HTTP engine wrapper, so sample-level timing
  and wave bytes needn't be identical. Credit: **VOICEVOX Nemo**.
  Terms: https://voicevox.hiroshiba.jp/nemo/term/
- English: full-precision Kokoro v1.0 ONNX, American English af_bella speed .90.
  Apache 2.0 weights; https://huggingface.co/hexgrad/Kokoro-82M .
  ONNX export/package: https://github.com/thewh1teagle/kokoro-onnx
- Model binaries are never committed. Official GitHub release artifacts have
  fixed URL, byte length, digest, redirect host restrictions, timeout and
  bounded extraction. Deck/card text never goes to the artifact server.
- Encodes 24 kHz mono 64 kb/s MP3 with LAME, gated voiced RMS targeting
  -18dBFS and a -2dBFS peak cap. The exact model and voice/speed remain
  unchanged; the encoder/normalization differ from the static bank to reduce
  runtime scratch usage. The output is synthetic reference speech, not
  pronunciation certification.
- No Supabase credentials or user identifiers belong in this worker.
- No public browser caller, no anonymous synthesis, no paid inference API.
  Vercel Other output is restricted to public/index.html; never expose Python
  source files, manifest, tests, or other internal deployment artifacts.
  The backend must enforce authorization, private storage, per-account limits,
  an atomic global monthly attempt budget, retry backoff and cache deduplication
  *before* invoking the worker. A secret alone is insufficient to govern quota.

## HTTP contract

`POST /api/pronunciation-generate-ja` or `POST /api/pronunciation-generate-en`

`Authorization: Bearer <PRONUNCIATION_GENERATOR_SECRET>` with a server-only,
cryptographically random, at least 32-character secret.

`Content-Type: application/json`

```json
{"text":"日本語を毎日勉強しています。","language":"ja"}
```

Successful response: HTTP 200, `audio/mpeg`, `Cache-Control: private, no-store`;
`X-Pronunciation-Voice` will equal `voicevox-nemo-male1-v3` or
`kokoro-bella-v3`. Caller must verify expected voice metadata before saving.

Fixed language per route, NFC text, 240 characters maximum, 4 KB request body.
English long sentences split at punctuation/word boundaries to cap peak ONNX
memory. Japanese is bounded to 160 moras for one recording; audio duration
must be 0.2–40 seconds. Text that cannot be safely pronounced/encoded returns
a clear non-success, not the device voice.

Errors are a small JSON object with `error` only. Invalid request 400/411/413/415,
unsupported text or duration 422, invalid secret 401, unconfigured/unavailable
or another active invocation 503 (retry after 10 seconds where appropriate).
No card text appears in responses/logs. The caller should keep the existing
card usable and show explicit ready/pending/failure states with a retry.

## Isolated preview deployment (not automatic)

1. Create/link a separate Hobby Vercel project from this directory only, with
   framework **Other** (no Python web framework preset and no frontend build),
   Python 3.12, Fluid Compute enabled. The project root is this directory;
   don't attach it to the existing main Vite deploy. A separate CLI deployment
   from this directory does not require pushing model binaries or triggering CI.
   Alternatively set Git project root to `services/pronunciation-generator`
   on a candidate branch only. The worker's code/dependencies are enough.
2. Configure a **Preview** environment secret:
   `PRONUNCIATION_GENERATOR_SECRET`. Use the Vercel secret input/API; don't
   commit it, put it in JavaScript, or print it. If Preview deployment
   protection applies, use its supported server-side bypass only for authorized
   testing; keep both credentials server-side. Do not disable protection on
   other projects.
3. Deploy a Preview, not production. e.g. from this directory use
   `vercel link` and `vercel deploy` (omit `--prod`). Ensure the new project
   remains free. Verify the built deployment has **two separate Python functions**
   and actual bundle sizes below 500 MB each. The two processes must not share
   one 500 MB scratch cache: one uses Nemo, one Kokoro. Hosted Python runtime
   may install dependencies in /tmp; the Nemo archive is verified in RAM before
   extracting only 208.8MB of working files. English's ONNX model and voicepack
   are verified in RAM and feed an in-memory ORT session; no disk model copy.
   Check actual observed peak memory and remaining scratch during Preview.
4. Send no-auth and bad-auth synthetic requests first (must be rejected without
   model startup). Then send one authorized public/synthetic example per
   route, record cold time and check headers/audio with ffprobe. Repeat with
   short/long examples for warm time and review actual CPU/memory usage.
   Before enabling real backend, ensure remote client timeout allows a cold
   request (~150 seconds) and budget reservations cap attempts atomically.
   Credentials must be configured only in the authenticated backend/worker.
5. Keep the existing UI/static bank working if worker fails. No live model
   rollout or migration until preview is verified and budget/ownership/storage
   controls are in place. Do not use frequent fake keepalive requests.

## Local verification

```sh
python -m pip install -r requirements.txt
python -m unittest discover -s tests -p 'test_*.py' -v
PYTHONPATH="$PWD" python tests/benchmark_http.py ja --out /tmp/ja-voice-test
PYTHONPATH="$PWD" python tests/benchmark_http.py en --out /tmp/en-voice-test
```

Run the languages as separate processes/ephemeral scratch environments (the hosted
functions are separate). The smoke benchmark exercises the actual WSGI HTTP
entrypoint with public test phrases and verifies media via installed ffprobe;
tests need no production account. Local-only optional test paths point at
verified assets sourced earlier: `PRONUNCIATION_TEST_NEMO_DIR`,
`PRONUNCIATION_TEST_KOKORO_MODEL`, `PRONUNCIATION_TEST_KOKORO_VOICES`.
These overrides are ignored in hosted Vercel (VERCEL=1).

## Measured in Linux cloud, 1 model CPU thread

The first scratch-disk candidate failed on hosted Vercel: official GitHub
artifact opening succeeded, but copying an English model to /tmp failed at
zero available bytes. Hosted runtime installed Python packages into /tmp,
leaving 242,634,752 bytes before model downloads. The scratch-safe candidate
removes imageio-FFmpeg (~79.91MB), leaving only a ~0.51MB LAME package.
Fresh Japanese cold benchmark downloaded/verified the entire public archive
in RAM, extracted 208.8MB only, and encoded real speech: 15.60s cold,
0.86s warm medium, 3.33s warm longer, 511.2 MiB peak RSS. All decoded 24kHz
mono MP3 with VOICEVOX Nemo credit.

Fresh English benchmark verified/downloaded both full precision assets into RAM,
initialized ORT from model bytes, and decoded three real MP3 outputs:
24.75s cold, 1.77s warm medium, 6.07s warm longer, 1071.8 MiB peak RSS;
scratch unchanged through model downloads and session init. A single-function
2 GiB allocation has headroom, but 1 GiB would be insufficient; verify actual
hosted memory limit. Eight local endpoint/security tests pass. Actual hosted
scratch/peak timing needs verification before enabling this service. Redacted phase-only logs show
scratch free bytes, peak RSS, exception class (if any), never card/vendor text.

**Budget warning:** current Vercel Hobby plan includes only 4 Active CPU-hours
per month shared across team projects (14,400 CPU seconds), 360 GB-hours
provisioned memory and transfer quotas. Exceeding quotas may interrupt other
projects. Start with a conservative global cap (e.g. 100 generation attempts
per month, including retries, and small per-account/day caps), verify remaining
team usage first, and adjust only after observing actual hosted CPU/network.
The cold times above include download wait time and aren't direct CPU costs.
Do not promise unlimited free generation. Render 512 MB cannot safely host
these models in the existing backend process. Supabase cache avoids repeat TTS.

Official references:
- https://vercel.com/docs/functions/runtimes/python/api-directory
- https://vercel.com/docs/functions/runtimes/python
- https://vercel.com/docs/functions/limitations
- https://vercel.com/docs/plans/hobby
- https://vercel.com/docs/functions/usage-and-pricing

Only execute authorized deployment/configuration and storage integration.
