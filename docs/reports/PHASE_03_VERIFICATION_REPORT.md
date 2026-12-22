# Phase 03 · Backend and data model

**PASSED**

## Implemented

Added hosted schema, migration receipt, per-match roles, transaction locks, version and request identity checks, event replay and deterministic projections.

## Files created

server/hosted.ts, server/scoring.ts, shared/host.ts, docs/DATABASE_SCHEMA.md, docs/SCORING_ENGINE.md

## Files modified

server/app.ts, server/db.ts

## Architecture decision

Lock one match per write. Append an event and update its board and innings in one transaction. Keep the original demo schema compatible.

## Tests and results

Embedded database and PostgreSQL tests passed. Covered wides, no-ball run-out, free hit, sixth-ball wicket, rotation, all out, early chase, tie, super over, interruptions, Test declarations, substitutions, byes, overthrows, penalty runs and retirement.

## Performance

The full PostgreSQL and Redis suite finished in 9.04 seconds with 16 passing tests.

## Screenshots

No separate UI for this phase. See the test commands and results.

## Known limitations

Test cricket has a simplified alternating innings model. DLS targets are manual. Long corrections replay the active event list.

## Security

Duplicate keys with different payloads and concurrent stale writes receive 409. Viewer writes and unauthorized roles are denied.

## Pending

Benchmark full multi-day fixture rebuilds before using long tournaments.

## Cost

Local verification used existing resources and created no external service charge.

[All phases and reproduction commands](README.md)
