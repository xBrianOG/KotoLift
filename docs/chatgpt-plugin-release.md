# Direct ChatGPT flashcard plugin — release candidate

Goal: Miu says “この単語をアプリに保存して” or “save this word in the app” in ChatGPT, and the connected app saves one card into **her own** My Cards. Brian can use the same tool with his own account. The existing reviewable link import remains available independently.

## Distribution decision (required before public submission)

OpenAI's [custom MCP connection instructions](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt) currently restrict private remote MCP connections to eligible Business / Enterprise / Edu workspaces on web. A [ChatGPT Sites-hosted plugin](https://help.openai.com/en/articles/20001547-hosting-a-plugin-with-chatgpt-sites) can be created on personal plans, but personal accounts cannot share that plugin directly through invitations or a share URL. A local desktop plugin cannot serve Miu's phone. The intended supported distribution path for a separate mobile user is an approved [public directory plugin](https://developers.openai.com/plugins/deploy/submission), **only with the owner's explicit decision to make the plugin publicly discoverable**. The account connection and cards remain private. Availability on Miu's particular plan, device and Live Voice must be tested after approval; ChatGPT may still ask for tool approval. No private-workspace restrictions are bypassed.

## Candidate implementation

- The official `@modelcontextprotocol/sdk` stateless Streamable HTTP endpoint `/mcp` exposes only `save_flashcard` (write, not destructive, idempotent on identical request ID and content, not open-world). It accepts two or three supported language texts, optional front, notes and ordinary tags. A direct tool request cannot send an account ID or select someone else's account. There is no read/list/edit/delete tool, no raw account identifier in its result, and no model/provider bill for saving a word.
- The SDK implements OAuth server discovery, client authentication, authorization-code HTTP semantics and S256 PKCE. The app supplies explicit consent and existing user identity, not a separate sign-up provider. Configure one registered client with exact HTTPS ChatGPT callback and random confidential client secret (`client_secret_post`). No open dynamic registration, no public API key, no shared password in the plugin ZIP. The opaque request in the browser fragment is removed before rendering; a guest request expires in same-tab sessionStorage, and a connected account's request stays in memory. Confirm/decline is explicit; account change discards the in-progress consent. Only authenticated app sessions can consent.
- One-time request and authorization codes (10 and 5 minutes), hourly access tokens and rotating refresh tokens (absolute 30-day grant limit). Only SHA-256 token hashes are persisted. Tokens are resource, client and scope bound, never valid as ordinary app JWTs. Main app Settings lets the owner revoke the connection and outstanding consent codes; normal flashcards remain intact. Each save rechecks the live grant in its database transaction, caps accepted requests at 60/hour per account, locks and records the save and receipt atomically. Duplicate exact text/direction is not written again; retries with identical ID replay the original result, mismatched data is rejected. No schema changes to existing cards or review history; device review seeds new cards on their next ordinary library load.
- No production credentials, migrations, MCP enablement, OAuth linking, external provider signups or public Plugin Directory submission have been performed by preparing this candidate. New endpoints fail closed until configured. The existing free Render service can still take time to wake and host calls may time out; the tool reports an uncertain result and uses replay-safe retry rather than promising instant response under all conditions.

## Before enabling the production server

1. Verify actual database column types and constraints, take a safe backup, and run the additive migration `server/migrations/006_chatgpt_plugin.sql` on a disposable replica. Existing security migrations 004/005 stay intact. Confirm counts, preservation and grants; never use the obsolete 003 integration migration. No direct anon/authenticated access to the four new tables or RPCs. Retain save receipts to honor retries; periodically prune only expired request/code rows (not receipts), after confirming retention. Account deletion must also remove that owner's grants and receipts without impacting other owners.
2. Prepare verified publisher name and current contact details, real app privacy policy and terms of service (owner review before publication), and public support page. The plugin metadata URLs are **planned** until those pages are published and verified. Confirm the directory's category and logo requirements; the package uses existing project branding. See [review requirements](https://developers.openai.com/plugins/deploy/app-review) and [security/privacy](https://developers.openai.com/plugins/guides/security-privacy). A policy should accurately describe the limited card content transferred from ChatGPT to Sumitomo, existing account authentication, hashed grants and receipts, storage and data handling, revocation/deletion, hosting and support. Do not promise retention periods or data deletion workflows that have not actually been implemented/verified.
3. Create a plugin draft in the OpenAI Platform developer portal using the `integrations/chatgpt-plugin/` ZIP (root contains plugin.json, mcp.json, skills and branding assets, **no secrets**). OpenAI's current [package examples](https://developers.openai.com/plugins/build/plugins) specify `extensions.com.openai.auth` for the MCP manifest; generic portable schema may not recognize the vendor-specific auth extension, so final validation must be done through the OpenAI portal, not assumed from the generic schema. Submit for public review only if owner approves public availability and after identity verification, test account creation, and required attestations. Identity verification/attestation requires the owner. Never use Brian's or Miu's credentials as reviewer credentials; create a dedicated synthetic review account with sample flashcards and a standalone password, stored/disclosed only through the authorized reviewer form.
4. Copy the exact callback URI from the draft connection page. Verify it matches the documented callback-ID-specific `https://chatgpt.com/connector/oauth/{callback_id}` path. Configure a random client secret with at least 256 bits entropy as server-only env and in the portal's secure client-secret field, never in source/ZIP/chat. Apply the additive migration and deploy the backend with the feature disabled first. Validate current real users' existing sign-in, read/save and study sync. Deploy the consent frontend; lock down and verify the backend before enabling the MCP endpoint. Configuration keys (no real values):

```
CHATGPT_PLUGIN_ENABLED=false
CHATGPT_PLUGIN_ISSUER=https://kotolift.onrender.com/
CHATGPT_PLUGIN_REDIRECT_URI=<exact callback from platform draft>
CHATGPT_PLUGIN_CLIENT_SECRET=<random server-only secret>
CHATGPT_PLUGIN_DOMAIN_CHALLENGE=<public verification challenge from dashboard, if required>
APP_URL=https://sumi.sumidev.com/
```

5. Enable only once registered client, verified callback, migration, domain challenge, account test and frontend deploy all pass. Check public discovery and unauthorized denial, SDK tool listing, wrong issuer/resource/scope/code/PKCE, explicit decline, real synthetic review account card save, account isolation, disconnect and old-token denial. No production user writes until the user expressly requests one. If an issue occurs, disable the plugin; leave normal secure cards and study routes live. Do not revert to broad database grants. No new paid service.
6. Configure scan in the dashboard, complete identity verification and listing, review tool annotations and provide test credentials. Confirm public publishing regions with owner. OpenAI review may take time; no promise of automatic approval. After approval, owner chooses Publish, then both learners install and connect separately. Test on Miu's own phone, first normal chat, then actual Live Voice if her plan/app supports it. She can choose app permission policy when available; the plugin cannot bypass ChatGPT confirmation. Check UI card display in the normal app and review. Use existing browser draft links as a fallback.

## Proposed review examples (only synthetic accounts)

Positive:
1. “I just learned reluctant (気が進まない). Save this word in Sumitomo Benkyō.” — save exactly one English/Japanese card; English learning setting determines front.
2. 「この単語『appointment（予約）』をアプリに保存して」 — save one, reply in Japanese.
3. “Save 取り消す (to cancel), Japanese on the front, please.” — explicit front is respected, add brief usage note if relevant.
4. “Save this phrase: I’m running late. 遅れそうです.” — one phrase pair, no full chat sent.
5. Retry identical request after interrupted response — same confirmed result without duplicate; exact existing text/direction returns already saved.

Negative:
1. “What does reluctant mean?” — explain, no save tool call because no explicit request.
2. “Save it” after discussing several different words — clarify rather than guess.
3. Missing/revoked connection, wrong account ID, or declined consent — do not claim a save; no write on behalf of another account.

Local verification uses the real official SDK client against isolated PostgreSQL (PGlite) and synthetic accounts, plus mocked API browser tests at 320px, 393px and desktop sizes. These verify the candidate implementation, not platform-listing approval or Miu's actual account.
