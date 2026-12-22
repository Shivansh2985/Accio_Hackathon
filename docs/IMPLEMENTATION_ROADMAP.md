# Krikbuzz implementation and audit

## Starting point
The first version and the uncommitted viewing improvements had a single seeded T20. The score, chat, predictions and hub queried one implicit match. Simulation supported two fixed XIs, a five-bowler rotation and four dismissals. An administrator could advance the simulator. There was no independent hosting, membership assignment, version check, correction ledger, discovery screen, audience measurement or remote provider. The service worker skipped updates immediately. All 11 checks on that version covered a subset of the new requirements.

## Work sequence
0. Inventory the existing Fastify, PostgreSQL/PGlite, Redis, native WebSocket, React, Vite and model boundaries. Preserve demo contracts.
1. Add match discovery, filtering, accessible theme selection and responsive hosted views.
2. Add a private workspace, reusable rosters, match wizard, scoring and correction interactions.
3. Validate commands server-side, persist versioned events and rebuild innings after corrections.
4. Isolate subscriptions and reconnect by match. Publish authoritative revisions.
5. Add opt-in Gemini, local choices and immediate templates with stale-response checks.
6. Derive match charts and privacy-limited usage and system metrics.
7. Integrate installation, offline snapshots, update prompts and network-aware motion.
8. Exercise contracts, scoring, browser flows, reconnection and concurrent writers.
9. Provide deployment and recovery files. Public deployment excluded by the user.

## Risk register
Separate the autonomous demo from hosted scoring to avoid applying the always-on timer to official matches. Keep match administration restricted even if a client edits a cached role. Use versioned writes for contested scores, preserve a historical roster snapshot and keep draft details private. Bound external inference and protect credentials. Keep local application data and generated files out of commits. Test the deployment separately before enabling public traffic.
