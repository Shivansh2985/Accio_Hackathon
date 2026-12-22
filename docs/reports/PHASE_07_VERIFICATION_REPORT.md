# Phase 07 · PWA and optimization

**PARTIALLY PASSED**

## Implemented

Added update prompts, offline score snapshots, install controls, stale indicators, adaptive motion, lazy route chunks, gzip and an accessible home link and crest colors.

## Files created

test/lighthouse.ts, web/network.ts

## Files modified

web/cache.mjs, web/public/sw.js, web/main.tsx, web/style.css, server/app.ts

## Architecture decision

Precache application assets and skip the optional stadium photo. Keep write operations online. Restore the last saved public board on reload.

## Tests and results

Chrome offline reload for demo and hosted match, reconnection, reduced motion, Data Saver and viewport assertions passed. Final Lighthouse mobile home audit passed its automated checks.

## Performance

Lighthouse 12.8.2 mobile localhost performance 98/100, accessibility 100/100, LCP 2.2 s, CLS 0.046 and blocking time 20 ms. Initial performance was 87. These are single lab runs.

## Screenshots

[live-390](../screenshots/live-390.png) · [dark](../screenshots/dark.png)

## Known limitations

No real-user p75 INP or LCP sample. OS installation, microphone recognition and push delivery remain unverified.

## Security

Service worker bypasses APIs. Local snapshots and drafts still require care on shared devices.

## Pending

Verify install, push and voice on target devices and collect real-user performance with consent.

## Cost

Local verification used existing resources and created no external service charge.

[All phases and reproduction commands](README.md)
