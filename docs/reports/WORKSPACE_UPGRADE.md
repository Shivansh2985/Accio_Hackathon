# Workspace upgrade verification

Local tests used synthetic matches and isolated browser sessions. Dashboard screenshots include test traffic for chart readability.

| Check | Evidence |
|---|---|
| Desktop navigation and PWA | Removed the page-wide pseudo-element and stopped cancelling the native installation event. Chrome test verified both. [Desktop](../screenshots/upgrade/matches.png) |
| Match creation | Reproduced HTTP 400 with invalid short codes. Added aligned checks, specific errors and editable defaults. Browser prevented a one-character code, accepted the corrected form and published with no API errors. The original request body was unavailable. [Wizard](../screenshots/upgrade/create.png) |
| Banner library | Four saved choices with small previews. Verified four distinct card backgrounds on a simulated fast connection. [Artwork and prompts](../BANNERS.md) |
| Players | Verified 10 teams with 15 assigned roles each, six match formats, name search, role filters, XI swaps and opposition checks. [Players](../screenshots/upgrade/players.png) |
| Scoring | Checked the next bowler order, a catch credited to Josh Inglis, a run-out credited to Travis Head and undo. [Fielder](../screenshots/upgrade/fielder.png) and [fan view](../screenshots/upgrade/catch.png) |
| Motion | Full-screen gradient and particle effects use the live delivery gate. [Six on mobile](../screenshots/upgrade/six.png) |
| Analytics | Verified selectable data points, 30-day filter, match filter, JSON export and page widths. [Desktop](../screenshots/upgrade/analytics.png) and [mobile](../screenshots/upgrade/analytics-mobile.png) |
| Gemini | A live synthetic provider check returned a valid choice. A separate hosted delivery persisted a Gemini line with 4/0, 227 reported tokens and 627 ms latency in one run. No credentials in the report. |

Reproduce with npm run build, npm run browser:upgrade, npm run browser:platform and npm test. The additional npm run gemini:host check requires a private key and consumes provider quota. Real-device installation and push delivery remain unverified.

The integrated rerun passed 19/19 tests on PostgreSQL and Redis. The 50-client local test measured 16 ms p95 and 17 ms maximum with 380 live and 20 replay receipts, zero gaps, duplicates or ordering errors. The homepage Lighthouse run measured performance 98, accessibility 100, LCP 2.1 seconds and CLS 0.046.
