# Architecture

Krikbuzz is a modular Node 24 application. A single Fastify process serves the built React PWA, REST endpoints and WebSocket upgrades. The process launches an optional local model worker. The browser never calculates an official result or sends a provider credential.

```mermaid
flowchart LR
  A[Scorer] -->|Bearer + revision + request ID| B[Fastify]
  B --> C[Rules and event log]
  C -->|transaction| D[(PostgreSQL or PGlite)]
  T[Demo timer] --> D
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
| server/hub.ts | Public rooms, buffered replay, heartbeat, backpressure, shared rate limits |
| server/ai.ts, worker.ts, writer.ts, moderation.ts | Grounding, local inference, Gemini selection and abuse checks |
| server/metrics.ts, web/usage.ts | Optional anonymous visits and aggregate admin metrics |
| web/main.tsx, discovery.tsx | Home, theme, sessions, install and lazy route boundaries |
| web/match.tsx, data.tsx, social.tsx | Original demo, history, predictions, Ask and chat |
| web/admin.tsx, hosted.tsx, insights.tsx, dashboard.tsx | Workspace, scoring, spectator view, match and platform statistics |

## Consistency and delivery

- The demo commits its ball, match snapshot and over settlement in one transaction. Its monotonic cursor spans innings, loops and restarts. Two timers sharing PostgreSQL compete on a locked due row.
- A socket subscribes before reading the database watermark. During replay the hub queues incoming events, streams missing rows through the watermark in ascending order, sends a snapshot and drains the queue. It ignores duplicates and closes on a gap. Clients reconnect with their last cursor. Slow consumers reconnect from storage.
- A hosted match uses a revision for every change, including corrections. It sends a full current board on connection so a missed deletion can be reconciled. After connection it sends state changes and the new delivery. Edits and undo send the corrected board. The client discards older revisions and requests a fresh snapshot on gaps. Only the lobby receives compact listing events. Drafts have no public subscription.
- Redis distributes committed events and sliding windows. It is optional for one node. PostgreSQL is authoritative during recovery. There is a short commit-to-publish failure window. A reconnect repairs that gap. A transactional outbox would improve delivery after process failure.
- The PWA caches the shell and last public views. The home screen, recent demo history and individual hosted fixtures use local browser storage. A disconnected scorer can keep a draft. Official scoring is disabled until connected and every write rechecks the expected version.

## Scaling considerations

At 100,000 fans, a 4 KB state update every 2.5 seconds alone is about 160 MB/s before framing and other messages. The current hub filters a shared channel in each process. Use regional gateways with per-room subscribers, compact deltas, replay caches and independent AI queues. Keep one ordered writer per match. Partition ball history, materialize audience aggregates and paginate large audits. Hosted boards and historical rebuilds grow with innings length. Use periodic checkpoints before long tournaments. Local checks cover 50 clients and a separate two-node test.
