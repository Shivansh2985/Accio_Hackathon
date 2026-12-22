# Phase 08 · Testing and security

**PASSED**

## Implemented

Added rules, networking, role, rollback, provider failure, mobile browser, concurrency, offline and load regression checks.

## Files created

test/host.test.ts, test/effects.test.ts, test/platform.ts, test/motion.ts, test/load-local.ts, docs/SECURITY.md

## Files modified

test/browser.mjs, package.json

## Architecture decision

Use temporary servers and isolated databases for repeatability. Test real inference separately from deterministic provider doubles.

## Tests and results

Lint and production build passed. Embedded suite 15 passed and one cluster-only skip. PostgreSQL and Redis suite 16 passed with no skips. Three browser suites and local AI smoke passed. npm audit --omit=dev reported zero known vulnerabilities.

## Performance

Embedded suite 6.30 s. Cluster suite 9.04 s. 50 live clients stayed under the 1 s local target.

## Screenshots

[scoring](../screenshots/scoring.png)

## Known limitations

Local automated coverage does not establish security under public traffic or certify all umpiring edge cases.

## Security

Tested fan and scorer restrictions, privacy of drafts, validation, rate limits, key reuse, stale revisions and moderation. Private environment and keys are ignored.

## Pending

Perform a separate security review and extended load test before public use.

## Cost

Local verification used existing resources and created no external service charge.

[All phases and reproduction commands](README.md)
