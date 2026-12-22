# Phase 02 · Admin panel and scoring workflow

**PASSED**

## Implemented

Added draft wizard, team and tournament library, playing roster, toss, openers, commentary choices, quick keypad, advanced delivery sheet, shortcuts, permissions, corrections and history.

## Files created

web/admin.tsx, test/platform.ts

## Files modified

web/main.tsx, web/platform.css

## Architecture decision

Use server acknowledgement for published scores and local persistence for unfinished forms. Put a lock on in-flight scoring.

## Tests and results

Two Chrome contexts created and published a three-a-side match. Recorded four and six, undid six, edited four to two, verified offline scoring disabled and caught up to 8/0 after reconnect. Passed.

## Performance

Scorer 390 × 840 and spectator 360 × 780 had no horizontal page overflow.

## Screenshots

[squads](../screenshots/squads.png) · [scoring](../screenshots/scoring.png) · [spectator](../screenshots/spectator.png)

## Known limitations

The first N roster entries form the playing side. Historical dependencies can require undoing later actions first.

## Security

Match permissions are enforced in the API even when controls are hidden.

## Pending

Confirm competition-specific roster and substitution rules before use.

## Cost

Local verification used existing resources and created no external service charge.

[All phases and reproduction commands](README.md)
