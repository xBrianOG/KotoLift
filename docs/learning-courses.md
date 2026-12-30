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

## Expanded English learning curriculum (December 30)
The original guided course remains 20 lessons / 100 phrases, preserving each existing identifier and prerecorded phrase. Work English now includes eight 10-word sets (80 words), covering appointments, customer service, transport, commerce, office communication, employment, finance, and facilities. Each of the 60 added words has independently authored Japanese meaning choices, approximate American-English IPA, and an English/Japanese contextual example, with actual pre-rendered Bella pronunciation.

Reading & Grammar now combines 14 practical passages (including paired messages, notices, job information, billing and supply orders) with eight grammar sets: tense, word forms, time prepositions, linking language, passive voice, quantities/comparison, and two longer text-completion exercises. All 74 questions are original, with four distinct answers and bilingual feedback; progress, targeted retry and daily-goal tracking remain compatible with existing reading IDs. These lessons are text exercises; they do not simulate listening or substitute robotic speech. They span simple and somewhat more complex everyday/workplace texts; labels are approximate, not an official validated CEFR score.

Curriculum reference: ETS, [About the TOEIC Listening and Reading Test](https://www.ets.org/toeic/about/listening-reading.html), consulted 30 December 2026 for high-level reading skill categories (sentence completion, text completion, comprehension); [TOEIC L&R FAQ](https://www.ets.org/toeic/about/faq/product-specific-faq/toeic-listening-reading.html) for the broad workplace communication objectives. No ETS questions, proprietary textbook content, test logo or endorsement are reproduced or implied. This is supplementary original practice, not an official test simulation or score predictor.

The 60 expanded word clips are distributed as two reproducible ZIPs, not 60 separately uploaded files. Their manifest binds every filename to a SHA-256 digest. `node scripts/extract-course-pronunciation.cjs` validates the complete packs and writes the direct MP3 paths before Vite development/build, without changing the existing 20 clips. The browser requests the direct audio only.
