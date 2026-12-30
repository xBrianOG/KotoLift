# Sumitomo learning courses
The responsive Home and Study library follow the approved orange/photographic course-cover visual direction. The course catalog reads the account's existing native and target language settings; the extra English pilots are shown only for Japanese-native English learners. All other supported pairs retain their existing Daily practice.

## Authored content
- Everyday English: existing 20 A1–A2 guided lessons (100 bilingual phrases), using the existing path progress store.
- Work English / TOEIC-style vocabulary: two original 10-word sets (20 total), with phonetic transcriptions, meaning choices, contextual bilingual examples, and approved Bella audio.
- English reading: four original short practical passages, with 12 comprehension questions and bilingual answer explanations. The course levels are guidance only; neither course is official test material or affiliated with an exam provider.
- The photographic course-cover backgrounds are original generated concept artwork approved by the app owner; the text labels and cover treatment are implemented in HTML/CSS. Three optimized WebP assets total about 42 KiB.

## Progress and review
- The daily goal is ten distinct answered curriculum prompts in a local calendar day. Duplicate retries do not inflate it. Account and language-pair scoped. Existing guided and phrase progress are untouched.
- Course evidence stores the latest correctness, attempts, last-study time and different-day streak for each authored item by account. Vocabulary enters a separate on-device review schedule: immediate for missed words and 1, 3, 7, 14 or 30 days after successive correct study days.
- Reading progress counts only a passage with all its questions marked correct on latest attempts. Missed questions may be retried. The existing canonical SRS is unchanged. The optional Save to My Cards button uses existing dedupe and account-scoped card creation; no card is silently created on course completion.
- Course and daily goal data are stored on this device for the current account and do not claim server sync. Home's card-review prompt count is explicitly a local snapshot for the current selected SRS direction; it is unavailable before the library and state sync are ready.

## Vocab audio
The 20 individual MP3s under `public/assets/course-pronunciation-v1` are generated offline from the public curriculum using the approved Kokoro v1.0 American Bella (`af_bella`) full precision, 0.90 speed. The script `scripts/generate-course-vocabulary-audio.py MODEL_PATH VOICES_PATH` reproduces them with the same encoder recipe used by the static pronunciation bank. The files are actual prerecorded audio and contain no user text; no payments, model downloads, native device voice fallback or API calls are made while playing them. Credits are linked to the existing public voice credits file.

## Verification
`npm test -- --threads false` includes the authored material, daily goal/account isolation, due-word logic, latest-answer progress and due-review snapshot tests. `test/course-learning-browser.local.cjs` exercises the real built app with synthetic accounts and intercepted APIs, checks the actual MP3 playback and correct/incorrect/retry/reading workflows, and writes screenshots at 393×844, 320×568 and 1440×900. Real iPhone playback and safe-area behavior still need physical-device review.
