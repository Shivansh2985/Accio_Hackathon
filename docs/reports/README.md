# Krikbuzz Live verification

Local verification on macOS arm64 using Node 24.1, Chrome, PGlite, PostgreSQL and Redis. These reports consolidate the phase checks after integration. The release scope ends at local verification and deployment files.

| Phase | Status |
|---|---|
| [00 · Existing codebase audit](PHASE_00_VERIFICATION_REPORT.md) | PASSED |
| [01 · Match discovery and spectator UI](PHASE_01_VERIFICATION_REPORT.md) | PASSED |
| [02 · Admin panel and scoring workflow](PHASE_02_VERIFICATION_REPORT.md) | PASSED |
| [03 · Backend and data model](PHASE_03_VERIFICATION_REPORT.md) | PASSED |
| [04 · Realtime integration](PHASE_04_VERIFICATION_REPORT.md) | PASSED |
| [05 · AI commentary](PHASE_05_VERIFICATION_REPORT.md) | PASSED |
| [06 · Match and platform analytics](PHASE_06_VERIFICATION_REPORT.md) | PASSED |
| [07 · PWA and optimization](PHASE_07_VERIFICATION_REPORT.md) | PARTIALLY PASSED |
| [08 · Testing and security](PHASE_08_VERIFICATION_REPORT.md) | PASSED |
| [09 · Local release package](PHASE_09_VERIFICATION_REPORT.md) | PARTIALLY PASSED |

See the [submission checklist and published fan tests](SUBMISSION_READINESS.md) and [workspace upgrades, screenshots and live Gemini result](WORKSPACE_UPGRADE.md).

[Latest reliability, provider and container tests](LIVE_RELIABILITY.md) · [Cloud release guide](../NO_CARD_CLOUD.md)

## Reproduce locally

After setup, run the following from the repository root. The cluster script requires local PostgreSQL and Redis executables. The browser tests require Google Chrome. Lighthouse uses a pinned CLI via npx.

```sh
npm run lint
npm run build
npm test
npm run cluster
npm run browser:platform
npm run browser:motion
npm run browser
npm run load:local
npm run ai:smoke
npm run lighthouse
docker compose config --quiet
npm audit --omit=dev
```

The live Gemini check is separate. See [provider setup](../AI_COMMENTARY.md).

[Home](../screenshots/home.png) · [Sticky live centre](../screenshots/live-390.png) · [Admin scoring](../screenshots/scoring.png) · [Fan view](../screenshots/spectator.png) · [Dashboard](../screenshots/analytics.png)
