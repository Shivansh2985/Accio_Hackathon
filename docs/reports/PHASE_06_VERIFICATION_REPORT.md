# Phase 06 · Match and platform analytics

**PASSED**

## Implemented

Added over totals, scoring progression, rate comparisons, stands, wickets, boundary and phase summaries, player figures and prior meetings. The admin dashboard includes over 18 metrics, date and match filters, charts, export and process health.

## Files created

server/metrics.ts, web/dashboard.tsx, web/insights.tsx, web/demo-insights.tsx, web/usage.ts

## Files modified

server/hosted.ts, web/main.tsx

## Architecture decision

Derive cricket views from verified events. Count anonymous visits separately from authentication. Identify estimates and unavailable data.

## Tests and results

Mobile charts, demo statistics, dashboard rendering, aggregate endpoint, empty head-to-head result and permission denial passed.

## Performance

Dashboard refreshes every 10 s. Visible clients send 30 s heartbeats. Active window is 60 s.

## Screenshots

[chart](../screenshots/chart.png) · [analytics](../screenshots/analytics.png)

## Known limitations

Browser IDs approximate people. Region uses timezone. Standalone use is an installation proxy. Socket peaks are samples and system counters are per process.

## Security

Honor DNT and the opt-out. Protect aggregate reports with the global administrator role. Remove old visits on startup.

## Pending

Use pre-aggregated analytics for larger traffic and validate retention against a longer observation period.

## Cost

Local verification used existing resources and created no external service charge.

[All phases and reproduction commands](README.md)
