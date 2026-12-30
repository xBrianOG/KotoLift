# Selected-voice personal pronunciation (candidate; no production change)
Coordinator: existing Render API, Supabase PostgreSQL and private object storage. Model functions: isolated Vercel HTTPS origin, POST `/api/pronunciation-generate-ja` and `/api/pronunciation-generate-en` with `{text,language}` and server-only Bearer secret. Model output must be MP3 and carry the exact selected X-Pronunciation-Voice header (voicevox-nemo-male1-v3 or kokoro-bella-v3); missing or wrong voice metadata fails closed. The generator is never invoked directly by the browser. The existing session and plugin authorizations are unchanged.

## Flow
- The add-only `server/migrations/007_pronunciation_cache.sql` creates three service-role-only tables and a private `card-pronunciation-v1` bucket. A flashcard trigger queues each exact English/Japanese text up to 240 Unicode characters (includes previously created cards, ordinary API saves, edits, imports and plugin saves). Spanish and longer phrases remain usable but explicitly have no natural audio. Notes, account IDs, and unrelated personal data never go to the model endpoint.
- Queue priority: an actively opened card > newly saved or explicitly retried card > historical backfill. Metadata-only edits do not replace jobs; only a changed/deleted side loses its attachment. Claims are atomic, leased, globally single-flight, and use unique object paths. A stale completion cannot attach to an edited/deleted card. Matching recordings can be reused only within the same account, same exact text, language and voice version.
- Existing static authored clips remain immediate, even offline when cached. Generated MP3s are uploaded to Supabase Storage with cache control zero and linked to the job for the specific card and language. Built-in known recordings can be reused without compute (matching catalogue key exactly). The copied backend manifest must match `src/content/pronunciationBankIndex.json`.
- On card reveal the app fetches both available sides' status and signed URLs concurrently. Pending status displays a genuinely spinning progress indicator; Listen is disabled until available. Long waits and quota limits show a queued status, and transient/server errors have explicit retry. The no-cost model is the only private-card voice path; no browser/device/legacy paid TTS fallback. Private signed URLs are retained in component state only, renewed when open; the service worker only handles public static assets. Access is account-scoped by server session verification, signed URLs expire after 15 minutes.
- Editing/deleting queues unused old object paths for deletion after 20 minutes (greater than signed URL TTL); no current reference may exist. Failed uploads/old leases cannot overwrite current recordings. A successful object deletion removes its cleanup entry. Cleanup occurs on genuine app activity or API start. Ensure the account-deletion operations also remove that account's cards/recordings, drain retirement cleanup, remove attempt-ledger records as applicable, and verify deleted objects; there is no self-service account deletion path today.
- No perpetual backend polling. Startup, successful save/edit/delete (including the plugin save), and authenticated visible-card status calls wake a bounded drain (max 20 leases, ~3-minute target, 4-minute lease). A transient error schedules a delayed wake, max 3 attempts per job; abandoned leases are recovered. Pending jobs persist across Render sleeps, and existing cards are still usable even without audio. Any backlog resumes on genuine app use/server restart.

## Configuration (backend environment variables only)
Default disabled until generator deployment and migration have passed isolated QA.

| Key | Value |
|---|---|
| PRONUNCIATION_ENABLED | `true` only after verified model/staging; otherwise no worker |
| PRONUNCIATION_GENERATOR_ORIGIN | exact trusted HTTPS Vercel origin (no path/query/credentials) |
| PRONUNCIATION_GENERATOR_SECRET | securely configured shared secret, at least 32 characters, never frontend/VITE_ |
| PRONUNCIATION_TIMEOUT_MS | default 150000, allowed 5000–180000 |
| PRONUNCIATION_DAILY_LIMIT | default 40, hard max 100 global attempts/day |
| PRONUNCIATION_MONTHLY_LIMIT | initial 100, hard max 600 global attempts/rolling 30 days |
| PRONUNCIATION_OWNER_DAILY_LIMIT | default 20, hard max 60/account/day |

Atomic persistent quotas count generation attempts, including failed attempts. Static catalogue resolution releases its reservation without consuming model budget. Existing cached files remain playable at any quota. A queued status is explicit; daily quota resets at midnight UTC; the monthly-named setting is a rolling 30-day/720-hour quota, not a calendar-month reset. Increase only after checking actual Vercel Hobby compute usage and cold-start timings (no paid upgrade). Restrict preview and production model access via independent secrets. The existing Supabase Pro spend cap remains unchanged.

## Release gates
1. Verify generator routes using public synthetic phrases and measure cold/warm latency, max payload, memory and provider quota. Confirm approved JA Nemo Male1 .82 and EN Bella .90 voices, no paid calls.
2. Before applying 007 to the **Sumi project only**, verify its current schema, existing storage policies, account/card counts and a backup. Apply migration (metadata-only backfill) and verify three RLS tables + restrictive bucket access, no changes to existing rows. Do not touch Tanne. Keep generation disabled until model config is ready. Test API ownership and a disposable synthetic account with two languages (save, pending, ready, play both, switch language, edit one side, deny alternate account, clean test data).
3. Review app privacy notice (automatic generation disclosure), preserve plugin tool contracts and review status. Release matching server + frontend only after preview works end-to-end.
4. Production smoke test disposable card then remove using normal card deletion. Confirm cleanup and cost limits. Rollback feature by setting PRONUNCIATION_ENABLED=false; queue metadata/ready recordings remain, no card data deleted. To remove implementation entirely, first roll back server/frontend, then remove trigger and decide data retention separately; do not casually drop existing user tables or objects.

## Local verification
- Real PGlite migration, two-owner SQL/Express adapter tests for isolation, lease race, exact-side regeneration, same-owner dedupe, retry, quota, private bucket policy, cleanup references, provider contract.
- Mobile browser test `test/private-card-pronunciation-browser.local.cjs` uses fictional data and real selected MP3 bytes for actual decoding; neither hosted API nor real learner data is accessed. Run with local Vite preview and available Chromium/Playwright.
- Physical iPhone/Safari, hosted Supabase bucket signing and hosted inference remain release checks; local tests alone cannot establish their behavior.
