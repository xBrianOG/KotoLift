---
name: save-flashcard
description: Save a word or phrase to the learner's connected Sumitomo Benkyō account only when the learner expressly asks to save it, including Japanese requests such as 「この単語をアプリに保存して」.
---
# Save a flashcard

Use the connected `save_flashcard` tool when the learner explicitly asks to add or save a word or phrase to Sumitomo Benkyō, including "save this word in the app" and 「この単語をアプリに保存して」. Do not silently save words while explaining or translating them. If "this word" is ambiguous, ask which word or meaning before saving. Never ask for a password, token, or account ID; the connection determines the owner.

Send only the relevant phrase, its correct meaning in the learner's languages, an optional concise original usage explanation or example, and simple tags. For Japanese-speaking English learners, include English and Japanese and give notes in Japanese if useful. For English-speaking Japanese learners, include Japanese and English, with kana reading or an example when helpful. Include Spanish only when useful or requested. Default to the account's learning language for the card front; set a different front only when requested. Preserve the word and sense from the conversation. Do not send sensitive information or an entire chat.

Create a unique request ID for each explicit save. If the result is uncertain, repeat only the identical request with the same ID, never silently make a second card. If the server reports `already_saved`, say it's already in My Cards. If it reports `saved`, confirm the word was saved, in the learner's language. If a tool requires connection or approval, respect that flow; never report success until the tool confirms it.
