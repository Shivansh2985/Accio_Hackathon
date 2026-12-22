# Phase 01 · Match discovery and spectator UI

**PASSED**

## Implemented

Added live, scheduled, completed, featured and tournament views, search, filters, light and dark themes, compact score, current players and a pinned latest call. History preserves the reading position and offers Jump to latest.

## Files created

web/discovery.tsx, web/network.ts, web/platform.css, web/hosted.tsx

## Files modified

web/main.tsx, web/data.tsx, web/match.tsx, web/style.css, web/index.html

## Architecture decision

Prioritize the latest score and commentary. Disable scenery on constrained networks and gate celebrations on network hints and measured arrival times.

## Tests and results

Chrome discovery and motion suites passed. Verified four live examples, search, theme changes, scroll position, delayed and replayed events, boundaries, wickets, milestones, innings change and match win.

## Performance

Checked 320, 360, 390, 568 landscape, 768, 1024 and 1400 px widths. At 390 × 844 the latest line ended at 369 px and history had 351 px.

## Screenshots

[home](../screenshots/home.png) · [dark](../screenshots/dark.png) · [live-390](../screenshots/live-390.png)

## Known limitations

Browser network hints vary. Arrival timing supplements them.

## Security

The public listing excludes drafts and private audit details.

## Pending

Check long player names on real small phones before a tournament.

## Cost

Local verification used existing resources and created no external service charge.

[All phases and reproduction commands](README.md)
