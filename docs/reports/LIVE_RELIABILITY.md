# Krikbuzz Live verification · 24 December 2026

**Local release checks passed. Public deployment remains open.** Node 24.1 on macOS arm64, Chrome with Playwright and Linux containers on Docker Desktop. The [test excerpts](RELIABILITY_TESTS.txt) cover synthetic users, deliveries and matches. The [cloud guide](../NO_CARD_CLOUD.md) describes the no-card setup, private settings, updates and rollback.

## Match cards and live scores

The regression test injected a stale cached score of 999/9 and a sequence 9,000 ahead of the server. The home screen previously trusted that sequence and could reject every subsequent update. Data Saver also hid the entire stadium background and the lobby stopped refreshing when sockets were blocked. Five of six checks failed before the repair. All six passed afterwards.

Home and the match centre now use the same fixture projection. The lobby establishes its comparison point from the server after each connection. Returning home saves the latest demo state. A heartbeat detects silent connections, and visible screens refresh over HTTP when disconnected. Offline mode retains saved scores. Polling is a degraded mode at 2.5-second intervals and cannot offer the WebSocket latency target. Small stadium previews remain available with Data Saver. Larger images and effects wait for suitable conditions.

[3G home screen](../screenshots/reliability/sync-home.png) · [Match with sockets intentionally blocked](../screenshots/reliability/sync-match.png) · [Reproduce the regression](../../test/sync.ts)

## Realtime measurements

Each run opened 50 loopback WebSockets and deliberately disconnected 10 for 5.7 seconds. Live delay is measured from the ball timestamp with clock-offset correction. Replayed messages are counted separately. Each run covered eight new balls. All 400 expected deliveries reached the clients once and in order.

| Local test | Live / replay | p95 | Max | Largest ball interval |
|---|---:|---:|---:|---:|
| Full app and local model | 331 / 69 | 11.5 ms | 12.5 ms | 2,572 ms |
| Docker with preloaded model | 380 / 20 | 103.5 ms | 104.5 ms | Unmeasured |
| Docker with automatic model download | 380 / 20 | 28.5 ms | 30.5 ms | 2,628 ms |

Both Docker runs capped the app at 0.3 vCPU and 512 MiB RAM. The database ran in a separate temporary PostgreSQL 17 container. Memory samples were 271.2 and 285.6 MiB respectively. Restart retained the score on the same database in each run. The clean build downloaded the pinned model and verified its digest. Both images served revision `72f434c26905d46db063`. These short runs measure local server behavior. They exclude public network, cloud proxy and remote database latency.

The hub subscribes before reading the database cursor. It sends stored deliveries through that cursor, then the snapshot and buffered events. Sequence checks suppress duplicates and force recovery on a gap. A separate 1,100-delivery test verified full HTTP history, partial reads and ordered WebSocket replay across compressed and recent records. A 512-delivery sample occupied about 31 KB compressed. Actual storage also includes indexes, users, analytics and database overhead.

## Fan and scorer checks

- Type checking, formatting and production build passed. The default test suite passed 22 tests and skipped the external cluster test. With PostgreSQL and Redis available, all 23 passed including failover and prediction settlement.
- Published match checks covered login, fan permissions, a locked pick, forecast, grounded Ask, two-browser chat, team switching and a named catch worth 10 prediction points. The admin checks covered creation defaults, six formats, 10 editable squads and 150 role assignments, banners, scoring, undo, corrections, fielder selection, bowling order, provider filters and dashboard export.
- Chrome verified the sticky score and latest commentary across seven viewports from 320 to 1,400 pixels wide. Four, six, wicket, fifty, hundred, hat-trick, innings change and victory effects ran. 3G, reduced motion and replay suppressed effects. Offline scorecard reload, reading position and recovery passed. Browser tests simulate network conditions and phone dimensions.
- [Finished over and points](../screenshots/reliability/leaderboard.png) · [Admin provider log](../screenshots/reliability/providers.png)

## Commentary and Gemini

An actual Gemini request for a synthetic published match returned **HTTP 200** in **2,851 ms**, with **100 tokens** reported. The server saved the expanded commentary and retrieved the [sanitized record](GEMINI_LOG.json) through admin analytics. The two lines were

> Four! Ann takes 4 runs off Em. NOR 4/0.
>
> Over 1 so far · 4 runs from 1 legal ball.

The first line ships with the score. A bounded in-memory queue adds an explanation to the same delivery. Gemini or the local model selects among facts calculated by the scorer. This limits invented stats and avoids inferring unrecorded shot direction or field placement. The normal local model selected six of six lines during the browser run. The compact worker initially timed out with longer prompts. Short choices passed both constrained runs. Its chat classifier has less capacity than the full local profile. It can still misclassify messages.

Use **Admin → Analytics → Commentary logs → Gemini requests** to inspect the latest jobs. The admin endpoint reports the requested and actual provider, latency, tokens if available, outcome and status. A timeout, quota response or missing key can fall back to local selection or a factual template. A restart or full queue can leave only the initial call. Hindi templates and explicit scorer notes skip this step. Demo Gemini is opt-in and capped separately from manual games. See [AI behavior](../AI_COMMENTARY.md).

## Release decision

The [workflow](../../.github/workflows/checks.yml) has local test coverage and its YAML parsed locally. GitHub-hosted execution, branch promotion and the host integration remain untested. There is no public deployment from this review. The compact profile starts only the required automatic demo and supports manually published games. Review free-plan build and storage limits before relying on it. Docker reported 754,424,670 bytes for the first image, so verify how the host accounts for container layers separately from its disk allocation.

Before submission, verify the public HTTPS origin in incognito, WSS upgrade and replay, the 50-client timing test from India, persistent data over a redeploy, the database TLS connection, device installation, push and voice on a physical phone. Monitor uptime and storage through 31 January. No long-duration availability or 100,000-client result is claimed.
