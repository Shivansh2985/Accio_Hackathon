# Krikbuzz Live architecture

[Product and deployment](README.md) · [API reference](docs/API_DOCUMENTATION.md) · [Scorer guide](docs/SCORING_ENGINE.md)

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

`users` holds normalized email, password hash and global role. The demo stores one current `matches` row and append-only sequenced `balls`. User IDs join to `predictions` and `chat`. Browser push subscriptions are keyed by endpoint. A loop number keeps prediction keys unique after a restart of play.

Hosted `fixtures` freeze their selected players and rules. Authorized members append idempotent `scoring_events`. The saved board, `innings` and `deliveries` are projections. `fixture_chat` belongs to a match and author. `fixture_picks` enforces one row per match, user, loop, innings and over. The over is locked on its first delivery, including an illegal ball. Six legal balls settle picks. Undo and edits replay the board and regrade the current loop inside the scoring transaction. Rankings aggregate settled rows. The storage inventory below covers projections, indexes and recovery.

## Consistency and delivery

- The demo commits its ball, match snapshot and over settlement in one transaction. Its monotonic cursor spans innings, loops and restarts. The server reads a snapshot, calculates a candidate and writes it with one conditional SQL statement. The row update checks both the original state and the due time under the match lock. Only the winning update can insert the delivery or award points. This avoids separate network round trips for each write and commit.
- A socket subscribes before checking the committed sequence. A single hub keeps up to 256 recent deliveries and a short-lived committed snapshot in memory. A page missing any requested sequence comes from PostgreSQL. Redis-backed hubs read the database directly for recovery. During replay the hub queues incoming events, streams missing rows through the watermark in ascending order, sends a snapshot and drains the queue. It ignores duplicates and closes on a gap. Clients reconnect with their last cursor. Slow consumers reconnect from storage.
- A hosted match uses a revision for every change, including corrections. Explicit `since` requests replay active balls in ascending event ID order before the ready snapshot. IDs can skip non-ball changes. Completed sample loops move to `sample_blocks`. Existing `sample_archive` rows remain readable. It sends a full current board on connection so a missed deletion can be reconciled. After connection it sends state changes and the new delivery. Edits and undo send the corrected board. The client discards older revisions and requests a fresh snapshot on gaps. Only the lobby receives compact listing events. Drafts have no public subscription.
- Redis distributes committed events and sliding windows. It is optional for one node. PostgreSQL is authoritative during recovery. There is a short commit-to-publish failure window. A reconnect repairs that gap. A transactional outbox would improve delivery after process failure.
- The PWA caches the shell and last public views. The home screen, recent demo history and individual hosted fixtures use local browser storage. A disconnected scorer can keep a draft. Official scoring is disabled until connected and every write rechecks the expected version.

## AI boundaries and trade-offs

The score transaction never waits for a model. Each delivery already has a readable factual line at commit. A worker chooses from validated variants. Hosted English matches can opt into Gemini. Corrections invalidate pending lines. For Ask, the renderer calculates statistics from the stored board. A model may select an approved intent or answer and cannot supply arbitrary numbers. This sacrifices coverage of unusual questions. Forecasts are separately labeled estimates. Moderation combines local rules, a classifier and a constrained language model. It can miss slang or overblock benign messages.

The single-process default simplifies setup. Embedded storage must have one owner. Multi-instance runs require shared PostgreSQL, Redis and consistent keys. Hosted clients use whole snapshots for correction reliability at the cost of larger reconnect transfers.

## Scaling considerations

At 100,000 fans, a 4 KB state update every 2.5 seconds alone is about 160 MB/s before framing and other messages. The current hub filters a shared channel in each process. Use regional gateways with per-room subscribers, compact deltas, replay caches and independent AI queues. Keep one ordered writer per match. Partition ball history, materialize audience aggregates and paginate large audits. Hosted boards and historical rebuilds grow with innings length. Use periodic checkpoints before long tournaments. Local checks cover 50 clients and a separate two-node test.

## Release profiles

The low-resource cloud profile uses PostgreSQL, one app replica, a 135M parameter model and an in-process queue. The default local profile keeps the larger model and classifier. Both profiles support five extra fixtures. Cloud rotates through the three extra live rooms to bound CPU and database work. Both publish an instant call before any model work and accept later updates for the same ball only. The queue is deliberately non-durable. Losing a pending job retains the instant call. Whole ball history remains durable. The compact profile compresses older blocks and streams range reads.

The browser treats persisted schedule data as a preview. A new server session resets its watermark, so changing databases cannot pin an older high sequence on the home screen. On navigation the demo saves the latest score and matching listing. WebSocket replay resumes by sequence. A timeout, visibility refresh and fallback HTTP requests help recover disconnected clients. The fallback can take several seconds. Only the live WebSocket path is designed for sub-second delivery.

## Storage inventory and recovery

PostgreSQL is authoritative. A single developer instance can use the same SQL schema in PGlite. Wire event times use Unix milliseconds and scheduled dates use ISO strings. The schema is installed by [database initialization](server/db.ts), [fixture migrations](server/hosted.ts) and [fan tables](server/fans.ts).

| Store | Identifiers and purpose |
|---|---|
| `users`, `subscriptions` | Unique normalized email and user UUID, password hash and role. Push endpoints store browser subscription details and last-send time. |
| `matches`, `balls`, `ball_blocks` | Match snapshot and last tick. The primary simulator stores hot rows by `seq` and older contiguous ranges by first and last sequence. |
| `teams`, `players`, `tournaments`, `playing_elevens` | Team and tournament names are unique. Player names are unique within teams. Fixture selections retain side and order. Frozen setup protects historical scoring from later roster edits. |
| `fixtures`, `match_members`, `access_log` | Match ID, JSONB setup and board, version, owner, publication and sample flags. One role per user and fixture, with a separate grant history. |
| `scoring_events` | Unique match and version, unique match and request UUID. Records actor, timestamps, action and payload. Corrections append events. |
| `innings`, `deliveries`, `commentary` | Rebuildable score projections. Deliveries reference the owning innings. Commentary records the original event, revision, text and provider. |
| `predictions`, `fixture_picks` | A nullable score distinguishes pending picks from settled zeroes. Loop, innings and over identify a prediction window. |
| `chat`, `fixture_chat` | Author, body and server time with indexes for recent messages. The latter includes match ID. |
| `sample_archive`, `sample_blocks` | Legacy per-ball sample history and gzip-compressed immutable loops, partitioned logically by match ID. |
| `ai_usage_logs`, `demo_ai_budget` | Requested and final provider, duration, outcome, optional token count and UTC daily demo counters. |
| `visits`, `migrations` | Optional browser session aggregates by page, and named migration markers with timestamps. |

### Reconnection example

```mermaid
sequenceDiagram
  participant F as Fan with seq 42
  participant H as Room hub
  participant D as Committed state
  F->>H: Open demo socket with since=42
  H->>H: Subscribe and buffer arrivals
  H->>D: Pin current sequence and score
  D-->>H: Watermark 45
  H->>D: Read missing range 43 through 45
  Note over H: Ball 46 arrives during replay
  H-->>F: Balls 43, 44, 45
  H-->>F: Snapshot at 45
  H-->>F: Drain ball 46 once
  H-->>F: Continue live stream
```

The primary hub reads at most 256 deliveries per replay iteration. A single-node cache covers the last 256 committed balls. The short-lived snapshot expires after 3.1 seconds. The hub pauses replay above 256,000 queued bytes, disconnects over 1 MiB and checks liveness every 25 seconds. A stalled peer reconnects using its last applied sequence. Redis subscription recovery closes clients so they can recover from durable state.

### Changes, archives and failover

- The compact demo moves the oldest eligible 512 balls into one gzip block at a time. Compression and removal of hot rows commit together. A union query reads both stores in one statement per page. Recent rows remain mutable for late text updates.
- Migration `004_banner_samples` runs under the fixture migration lock. It inserts missing fixture IDs without replacing an existing board. Each sample stores a completed loop and its next board in one transaction. HTTP and WebSocket readers pin the first current delivery, then read earlier archived ranges and the frozen tail. IDs continue from the previous loop.
- To audit a corrected game, load its frozen setup and fold scoring events in version order. Apply record, edit and undo semantics, rebuild via [the scoring projector](server/scoring.ts), then compare player figures, score, wickets and status on an isolated database copy. Generated variants can be replaced by deterministic calls. Never reconstruct a fixture from its current team library.
- Back up the complete database including archive blocks and migration markers. Validate restoration with a cursor crossing an archive boundary and an edited fixture. Never reset a production volume to apply seed changes.
- Commentary work is bounded and non-durable. A crash keeps the committed short call. The worker validates the delivery identity before patching. Gemini receives approved options only on opt-in. Provider failures can select a local fallback. No scoring command accepts model-generated totals.
- Analytics uses random visitor and session identifiers, coarse device and region estimates and visible-page heartbeats. The client supports opt-out and Do Not Track. Startup removes visits inactive for 60 days. Compact mode periodically removes older local demo AI telemetry. Public clients can skew aggregate counts.
- Expose only the HTTPS origin. Retain certificate verification for external PostgreSQL. Limit database, hosting and Git access independently. Explicitly configure trusted proxies before relying on per-IP limits behind additional proxies. Browser storage can expose tokens to scripts on the same origin. A security review and restore drill are still appropriate for a production tournament.

## Publication, retirement and stat queries

Migration `005_match_management` adds a nullable deletion timestamp and indexes draft and publish request IDs by actor. PostgreSQL serializes concurrent saves for the same actor and request key with a transaction-scoped advisory lock. The server compares the saved event, payload and draft revision before reusing the result. Roster writes use one batch per side. The application maps returned player IDs by name before inserting both ordered playing sides in one batch.

Only a global admin can delete a manual fixture. The operation locks the fixture, checks the revision, sets the deletion timestamp and private flag, increments the version and appends an audit event. Reads, scoring and new public subscriptions exclude deleted rows. A post-commit notification clears open fan views. A disconnected device can still show a previously cached copy until it reconnects. The records remain available for audit. Personal-data erasure would require a separate process.

The [stat resolver](server/questions.ts) maps the demo cards and hosted innings into a common view. It aggregates bowling figures by fielding side and player name, using recorded bowling credits. It can restrict a query to an innings or team, reports ties and answers without model-generated numeric values. The existing match-specific handlers handle other supported intents and refusals.
