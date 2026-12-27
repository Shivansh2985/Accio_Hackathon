# API guide

Use JSON and an Authorization header containing `Bearer <token>` for protected routes. [The contract table](../README.md#contract) covers health, signup, login, demo balls, picks, chat, Ask, notifications, rankings and simulation. `GET /api/time` returns server milliseconds. `GET /api/matches` lists public matches. The following endpoints extend that contract.

| Route | Caller and payload |
|---|---|
| GET /api/schedule | Public list of discovery cards including demos |
| GET /api/matches/:id | Public hosted fixture with setup, board, version and updated time |
| GET /api/matches/:id/balls?since=0 | Delivery events above the exclusive cursor and the current version. Sample rooms include completed loops from the archive. Re-fetch the board to see deletions |
| GET, POST /api/matches/:id/predictions | Signed-in history and `{innings,over,bucket}` pick. Use the snapshot's nextOver. Optional loop guards against rollover |
| GET /api/matches/:id/leaderboard | Public top 20 for this match |
| GET, POST /api/matches/:id/chat | Public latest 60 messages. Signed-in writes send `{text}` |
| POST /api/matches/:id/ask | Public `{question}` returns `{answer}` from the match board |
| GET /api/matches/:id/forecast | Hosted estimate and source. No bucket before data or without an open over |
| POST /api/matches/:id/simulate | Only demo admins can advance the simulator. Other match IDs reject fans and return 409 for admins |
| GET /api/matches/:id/head-to-head | Up to ten other completed manual matches with the same team names, excluding drafts |
| GET /api/admin | Signed-in user's permitted matches. Global admin also sees the library and health |
| POST /api/admin/teams | Global admin sends name, uppercase code and ordered players array |
| POST /api/admin/tournaments | Global admin sends name |
| POST /api/admin/matches | Global admin sends setup and publish boolean. Include id and expected for an existing draft. Supply a UUID `key` and reuse it on identical retries |
| DELETE /api/admin/matches/:id?expected=3 | Global admin only. Use the latest fixture version. Returns `{id,deleted:true}`. A stale version returns 409, protected demos return 403 and removed matches return 404 |
| GET /api/admin/matches/:id | Authorized staff receive board, role, active entries and audit |
| POST /api/admin/matches/:id/members | Authorized grantor sends email and role of manager, scorer or viewer |
| POST /api/admin/matches/:id/events | Authorized staff send expected, key, action, cmd and optional target |
| POST /api/visit | Optional public analytics heartbeat. See web/usage.ts for accepted data |
| GET /api/admin/analytics?days=7&match=demo | Global admin only. Range 1–30 days. Omit match for all pages |

The [shared types](../shared/host.ts) define Setup, Command, Delivery and Board. The [server validators](../server/scoring.ts) enforce limits. Use the version returned from publishing or the latest private GET. Send a fresh UUID for each operation. Reuse the same UUID and payload on a transport retry.

```json
{"expected":1,"key":"cfb68507-1f4e-43ec-8d4a-880070e88873","action":"record","cmd":{"kind":"start"}}
```
```json
{"expected":2,"key":"ce354573-ffd5-43cb-8e27-0f121cf745a7","action":"record","cmd":{"kind":"ball","bat":4}}
```
```json
{"expected":3,"key":"b153721f-5fea-4118-a512-716548eb255e","action":"edit","target":3,"cmd":{"kind":"ball","bat":2}}
```
```json
{"expected":4,"key":"171cc1d8-e37a-48af-8b71-c1e0c5521f7e","action":"undo","target":1}
```

An edit target is the original record ID. An undo target counts active operations, including player selections. On 409 read current state and reconcile before resubmitting. Invalid rules return 400. Authentication and role errors return 401 or 403. Public requests for drafts return 404. Moderation and rate limits return 422 and 429.

## Socket protocol

Connect to `/ws?matchId=demo&since=123` for ordered ball messages followed by a snapshot and live events. Demo scores use seq. Chat, leaderboard, commentary and summary have separate types. MatchId lobby receives ready and listing messages. A hosted ID receives ready with a full fixture, then revision and optional line messages. Use version to ignore duplicates and refetch on gaps. Consumers must replace the full board on a correction. Hosted revisions include non-ball operations. For a hosted ID, pass `since` to replay missed `ball` messages before `ready`. Their increasing seq equals the original delivery event ID, with gaps for other commands. New deliveries have a ball followed by a revision. Apply the revision once to update the board. Use ready and full correction snapshots to remove undone entries. Chat and leaderboard events carry the match ID.

A published deletion emits a `removed` message with `id` and `version` to the match and lobby. Clear the cached fixture and schedule card. The match socket closes with 1008. Draft removal stays private. The operation is a soft delete and preserves historical records.
