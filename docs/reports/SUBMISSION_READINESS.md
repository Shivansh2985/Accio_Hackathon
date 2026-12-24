# Krikbuzz Live submission review

See the [24 December follow-up](LIVE_RELIABILITY.md) for current socket, commentary, container and cloud results.

**22 December 2026 · local verification**

The core match-centre flows work locally. Publishing a match now opens a scorer console with an **Open fan view** link. A manually scored match needs a scorer to start play and record deliveries. The `demo` match advances automatically.

## Published match walkthrough

Two separate Chrome contexts opened a synthetic India–Australia match. Meera picked 0–5 before the over. After the opening four, Ask reported Abhishek Sharma on four from one ball. A guest saw Meera’s chat message. Selecting Australia showed that they had yet to bat. Selecting India restored the innings figures. A last-ball catch by Josh Inglis off Adam Zampa ended the over at 4/1. Meera earned 10 points without a refresh.

[Predict and local AI estimate](../screenshots/hosted/predict.png) · [Ask](../screenshots/hosted/ask.png) · [Guest chat](../screenshots/hosted/chat.png) · [Batting team switch](../screenshots/hosted/team.png) · [Catch and points](../screenshots/hosted/leaderboard.png)

The separate [API test](../../test/published.test.ts) started with a wide to prove first-delivery locking. Editing a boundary from four to six changed the over total from five to seven. The two fans’ scores changed from 10 and 3 to 3 and 10. Undoing the sixth legal delivery cleared both scores until the over finished again. The test also verified draft privacy, per-match isolation, rejected duplicate picks, 422, 429 and replay order.

## Evidence

| Check | Observed result |
|---|---|
| Type checking, formatting and production build | Passed. The Vite build also produced the service worker asset list |
| Embedded database | 20 passed, the multi-node test skipped as designed. Local migration retained 10 teams and 150 active players |
| PostgreSQL and Redis | 21 passed, zero skipped. Includes cross-instance delivery, shared limits and simulator failover |
| 50-client WebSocket test | 10 connections dropped intentionally. Sequences 77–84 yielded 380 live receipts and 20 replays. No losses, duplicate sequences or ordering errors. Measured 16 ms p95 and 17 ms maximum in the final run. Earlier runs peaked at 19 and 23 ms |
| Hosted AI | A burst exposed a slow model response. Changing the local worker to select an approved sentence by index gave 6 model selections for 6 deliveries in the repeat run. The score is already available while inference runs |
| Gemini | One synthetic check used the local fallback. A repeat stored a Gemini-selected delivery at 4/0 with both player names, 1,566 ms provider latency and 239 reported tokens. The initial fallback cause was undetermined. No credentials or private match data were used as test content |
| Local inference | Qwen returned grounded commentary, a top-scorer answer and a summary. Moderation accepted ordinary chat and rejected the tested abuse cases |
| Browser | Chrome at 390 and 1300 px passed the published fan journey. Demo team switching worked offline. Adaptive motion, replay suppression, scroll position, correction and admin flows passed in separate tests |
| Source review | No matches for configured private values, common key/token patterns or secret file paths in the working tree and locally reachable Git history. This check cannot rule out every kind of secret |

[Selected test output](LOCAL_TEST_OUTPUT.txt) · [Previous admin and analytics checks](WORKSPACE_UPGRADE.md) · [All phase reports](README.md) · [Grounding and fallback policy](../AI_COMMENTARY.md)

## Submission checklist

- [Public GitHub repository](https://github.com/Shivansh2985/Accio_Hackathon) was created on 22 December 2026, after the stated cutoff. The new work is committed locally. The public copy needs updating before submission.
- Git history currently covers 21 and 22 December. The five-day checklist is open. No commit dates have been changed.
- [README](../../README.md) includes setup, [environment example](../../.env.example), isolated test logins, feature status and AI usage. [Architecture](../../ARCHITECTURE.md) includes the diagram, storage model, replay, trade-offs and scaling.
- No public deployment or submission was made. HTTPS, incognito access, external 50-client latency and uptime through 31 January need a live deployment. The [deployment guide](../DEPLOYMENT_GUIDE.md) covers the intended setup. Docker runtime validation, physical-device push and voice remain open.
- Review the AI assistance disclosure and the event rules before making any personal authorship or understanding declaration. No declaration was made.

## Three-line project description

Krikbuzz Live streams scores, named ball-by-ball commentary and replay after reconnects on a mobile-first PWA.<br>
Fans predict overs, compete on a live leaderboard, chat with moderation and ask questions grounded in stored scores.<br>
Admins publish and score matches, correct deliveries and track analytics while the always-live demo runs independently.

## Reproduce after setup

```sh
npm run lint
npm run build
npm run review -- --check
npm test
npm run cluster
REQUIRE_LOCAL_AI=1 npm run browser:fans
npm run browser:platform
npm run browser:upgrade
npm run browser:motion
npm run browser
npm run ai:smoke
npm run load:local
```

The optional `npm run gemini:host` requires the private API key and uses provider quota. All load numbers above are loopback observations. They do not establish WAN performance or sustained capacity.
