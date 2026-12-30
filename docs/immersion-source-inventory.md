# Immersion catalogue expansion

The feed should feel like a short-video learning surface, not a collection of long embeds. A clip must be independently useful, have verified timing and a source credit, and be safe to play in the app. A source may yield multiple complete, non-overlapping short excerpts, but the count of excerpts must not be presented as the count of distinct recordings.

## Source intake workflow

1. Confirm the original uploader, licence, rights to captions and speaker imagery. Verify that music is absent from the selected range. Exclude sources containing unverified music or third-party assets; where the creator publishes separate speech-only and visual-only material, use only those authorized assets.
2. Select a complete thought or natural exchange, preferably 5–25 seconds. Use published subtitle boundaries or genuine word timestamps; do not make up word-level timing. Preserve original language, punctuation cleaned only for reading, and author a translation.
3. For authorized direct media, cut only the selected source range; prefer H.264/AAC MP4, a lightweight poster, and a short physical duration. Do not fetch or rehost YouTube videos; use the official embed with bounded controls for suitable sources.
4. For trimmed native media, set `sourceOffsetMs` to the original source start; keep caption and replay timestamps absolute. Record the original source, caption source, licence, and any crop/transcode changes. Restrict local MP4 assets to at most 8 MiB each; prefer well under 1 MiB.
5. Check full decode, actual duration, caption/translation alignment, unique IDs, no overlap from a single recording, and player behavior at both ends of the clip. Verify the app on compact mobile sizes before updating the branch preview.
6. Keep the existing production domain untouched until Brian approves release. No paid processing or hosting changes for catalogue expansion.

## Screened sources and next leads

- Wikitongues / John Kazaklis, NASA official Q&A interviews, USGS staff Q&A, Charles Severance's open course, and Wikimedia Japanese meeting recordings: established, attributed sources in the current development catalogue. NASA original SRT is verified against the Commons captions, but three official source videos include different leading broadcast slates. Five of 22 affected records were individually corrected with validated source offsets and speech matching, using versioned new native files; the remaining 17 are quarantined (not playable or recommended).
- Portland Community College Green Tea Intermediate English Communication: eight teacher recordings with original SRT captions are under CC BY 4.0, excluding separately linked outside videos. 36 completed speaker-only, locally cut MP4 clips exclude uncertain slide imagery. All speech matches the original source captions with at least 0.927 automatic word matching, and high-confidence matched words have estimated timing. Use local native clips, not Google Drive as a playback CDN.
- KOSYS! こうしす！: official open-process Japanese anime. Episode 3.2 published storyboard S04_C02 explicitly specifies BGM none; bounded 298950–311040 ms dialogue candidate with exact source captions. Final soundtrack check remains a manual release gate. Original source: https://kosys.opap.jp/story/ ; credits https://opap.jp/contributors/kosys_ep03 ; storyboard https://kosys.gitlab.io/kosys-ep03/docs/storyboard/S04/.
- ICU Library Channel's original CC BY 3.0 spring 2021 tour: 15 candidate excerpts covering cafés, borrowing books, student ID, directions, and asking staff. Captions sourced from Commons. Hold until the actual soundtrack and source rights are cleared. https://www.youtube.com/watch?v=IHDEjqzrCwI
- Japanese-themed dialogues from IngCrowd: real native-speaker audio, not authentic video, CC BY-NC 4.0. Not included in video feed. https://www.ingcrowd.jp/datasets/dialogue/
- Japanese Foundation/NHK educational skits, Tsukuba and NINJAL datasets, Australian school videos: source restrictions or consent prevent republishing without additional permission. A link/official embed alone does not grant subtitle republication rights.

Catalogue scope is not yet hundreds of release-ready excerpts. Expand quality-first, with varied topics, learner levels and distinct speakers; avoid padding the feed with uncertain media.
