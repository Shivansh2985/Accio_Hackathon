# Phase 04 · Realtime integration

**PASSED**

## Implemented

Added lobby and fixture rooms, live revisions, corrected snapshots, commentary replacements and reconnect handling. Retained ordered demo replay and optional Redis distribution.

## Files created

test/load-local.ts, docs/ARCHITECTURE.md

## Files modified

server/hub.ts, server/app.ts, web/data.tsx, web/hosted.tsx

## Architecture decision

Subscribe before replay. Reconcile hosted boards by revision to reflect removed deliveries. Redis transports events and PostgreSQL retains history.

## Tests and results

Two-node Redis and PostgreSQL failover, room isolation, ten disconnects and 50-client replay passed. Final run covered seq 77–84 with 380 live and 20 replay receipts. Zero missing, duplicate or out-of-order receipts.

## Performance

Final live p95 17.5 ms and max 18.5 ms including estimated clock offset of 0.5 ms. Earlier run p95 12 ms and max 13 ms. Both were local.

## Screenshots

[spectator](../screenshots/spectator.png)

## Known limitations

The load test targets demo. A hosted board reconnect sends current history. Public network and sustained scale are unmeasured.

## Security

Validate room identifiers, prevent draft subscriptions and disconnect slow consumers.

## Pending

For larger deployments test WAN, long-lived traffic and the commit-to-publish recovery window.

## Cost

Local verification used existing resources and created no external service charge.

[All phases and reproduction commands](README.md)
