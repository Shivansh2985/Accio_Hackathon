# Architecture

Krikbuzz is a modular Node 24 application. A single Fastify process serves the built React PWA, REST endpoints and WebSocket upgrades. The process launches an optional local model worker. The browser never calculates an official result or sends a provider credential.

```mermaid
flowchart LR
  A[Scorer] -->|Bearer + revision + request ID| B[Fastify]
  B --> C[Rules and event log]
  C -->|transaction| D[(PostgreSQL or PGlite)]
  T[Demo timer] --> D
  F -->|REST picks, chat, Ask| B
  B --> H[Moderation and grounded answers]
  H --> D
  D -->|after commit| E[WebSocket hub]
  E <--> R[Optional Redis]
  E --> F[Fans and lobby]
  D --> G[Async commentary]
  G -->|check delivery and revision| D
  G -->|accepted line| E
```

## Where to look

| Component | Responsibility |
|---|---|
| server/main.ts, app.ts | Runtime config, API, demo lock, auth and graceful shutdown |
| shared/game.ts, server/db.ts | Autonomous T20 simulator, seed, legal balls and snapshot |
| shared/host.ts, server/scoring.ts, hosted.ts | Typed fixtures, registration, access, scoring, projections and samples |
| server/fans.ts | Published match picks, correction settlement, leaderboard, chat, forecasts and grounded answers |
| server/hub.ts | Public rooms, buffered replay, heartbeat, backpressure, shared rate limits |
| server/ai.ts, worker.ts, writer.ts, moderation.ts | Grounding, local inference, Gemini selection and abuse checks |
| server/metrics.ts, web/usage.ts | Optional anonymous visits and aggregate admin metrics |
| web/main.tsx, discovery.tsx | Home, theme, sessions, install and lazy route boundaries |
| web/match.tsx, data.tsx, social.tsx | Original demo, history, predictions, Ask and chat |
| web/admin.tsx, hosted.tsx, insights.tsx, dashboard.tsx | Workspace, scoring, spectator view, match and platform statistics |

## Data model

`users` holds normalized email, password hash and global role. The demo stores one current `matches` row and append-only sequenced `balls`. User IDs join to `predictions`, `chat` and optional push subscriptions. A loop number keeps prediction keys unique after a restart of play.

Hosted `fixtures` freeze their selected players and rules. Authorized members append idempotent `scoring_events`. The saved board, `innings` and `deliveries` are projections. `fixture_chat` belongs to a match and author. `fixture_picks` enforces one row per match, user, loop, innings and over. The over is locked on its first delivery, including an illegal ball. Six legal balls settle picks. Undo and edits replay the board and regrade the current loop inside the scoring transaction. Rankings aggregate settled rows. The [schema inventory](docs/DATABASE_SCHEMA.md) describes indexes and recovery.

## Consistency and delivery

- The demo commits its ball, match snapshot and over settlement in one transaction. Its monotonic cursor spans innings, loops and restarts. The server reads a snapshot, calculates a candidate and writes it with one conditional SQL statement. The row update checks both the original state and the due time under the match lock. Only the winning update can insert the delivery or award points. This avoids separate network round trips for each write and commit.
- A socket subscribes before checking the committed sequence. A single hub keeps up to 256 recent deliveries and a short-lived committed snapshot in memory. A page missing any requested sequence comes from PostgreSQL. Redis-backed hubs read the database directly for recovery. During replay the hub queues incoming events, streams missing rows through the watermark in ascending order, sends a snapshot and drains the queue. It ignores duplicates and closes on a gap. Clients reconnect with their last cursor. Slow consumers reconnect from storage.
- A hosted match uses a revision for every change, including corrections. Explicit `since` requests replay active balls in ascending event ID order before the ready snapshot. IDs can skip non-ball changes. Completed sample loops move to `sample_archive`. It sends a full current board on connection so a missed deletion can be reconciled. After connection it sends state changes and the new delivery. Edits and undo send the corrected board. The client discards older revisions and requests a fresh snapshot on gaps. Only the lobby receives compact listing events. Drafts have no public subscription.
- Redis distributes committed events and sliding windows. It is optional for one node. PostgreSQL is authoritative during recovery. There is a short commit-to-publish failure window. A reconnect repairs that gap. A transactional outbox would improve delivery after process failure.
- The PWA caches the shell and last public views. The home screen, recent demo history and individual hosted fixtures use local browser storage. A disconnected scorer can keep a draft. Official scoring is disabled until connected and every write rechecks the expected version.

## AI boundaries and trade-offs

The score transaction never waits for a model. Each delivery already has a readable factual line at commit. A worker chooses from validated variants. Hosted English matches can opt into Gemini. Corrections invalidate pending lines. For Ask, the renderer calculates statistics from the stored board. A model may select an approved intent or answer and cannot supply arbitrary numbers. This sacrifices coverage of unusual questions. Forecasts are separately labeled estimates. Moderation combines local rules, a classifier and a constrained language model. It can miss slang or overblock benign messages.

The single-process default simplifies setup. Embedded storage must have one owner. Multi-instance runs require shared PostgreSQL, Redis and consistent keys. Hosted clients use whole snapshots for correction reliability at the cost of larger reconnect transfers.

## Scaling considerations

At 100,000 fans, a 4 KB state update every 2.5 seconds alone is about 160 MB/s before framing and other messages. The current hub filters a shared channel in each process. Use regional gateways with per-room subscribers, compact deltas, replay caches and independent AI queues. Keep one ordered writer per match. Partition ball history, materialize audience aggregates and paginate large audits. Hosted boards and historical rebuilds grow with innings length. Use periodic checkpoints before long tournaments. Local checks cover 50 clients and a separate two-node test.

## Release profiles

The low-resource cloud profile uses PostgreSQL, one app replica, a 135M parameter model and an in-process queue. The default local profile keeps the larger model, classifier and extra synthetic fixtures. Both publish an instant call before any model work and accept later updates for the same ball only. The queue is deliberately non-durable. Losing a pending job retains the instant call. Whole ball history remains durable. The compact profile compresses older blocks and streams range reads.

The browser treats persisted schedule data as a preview. A new server session resets its watermark, so changing databases cannot pin an older high sequence on the home screen. On navigation the demo saves the latest score and matching listing. WebSocket replay resumes by sequence. A timeout, visibility refresh and fallback HTTP requests help recover disconnected clients. The fallback can take several seconds. Only the live WebSocket path is designed for sub-second delivery.
