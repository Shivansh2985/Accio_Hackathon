# Database and recovery model

The executable schema lives in [db.ts](../server/db.ts), [hosted.ts](../server/hosted.ts) and [fans.ts](../server/fans.ts). They run transactional, repeatable startup DDL. PostgreSQL uses transaction advisory locks for concurrent boot. The hosted migration records `001_hosting` in `migrations`. Back up before an upgrade. There is no automatic destructive down migration.

| Relation | Key and interpretation |
|---|---|
| users | UUID, unique normalized email, display name, Argon2id hash and global role |
| matches, balls | Autonomous demo snapshot by ID and append-only sequence of simulated outcomes. Commentary can be updated separately |
| predictions | Unique user, loop, innings and over with bucket and nullable settled points |
| chat, subscriptions | Demo messages by UUID and time, browser push endpoints with last send time |
| teams, players, tournaments | UUIDs. Unique team and tournament names. Player names unique per team. Active flag and order preserve older references |
| fixtures | Text ID, owner and tournament references, settings and board JSONB, monotonic version, updated time, draft and sample flags |
| playing_elevens | Match and player references with side and position. The fixture also freezes names for deterministic replay |
| match_members, access_log | One assigned role per match and user. Grant history records actor, subject, role and time |
| scoring_events | Unique match and version, unique match and request UUID, actor, action, payload and timestamp |
| innings, deliveries | Rebuildable period and delivery projections. Composite foreign key from deliveries to the corresponding innings |
| fixture_chat | Match, author, body and server timestamp with a recency index |
| fixture_picks | Unique match, user, loop, innings and over. Points are nullable until settlement |
| sample_archive | Completed synthetic loops keyed by match and delivery sequence |
| commentary | Match, original delivery ID and revision with selected line and provider |
| ai_usage_logs | Hosted inference attempts with revision, measured latency, outcome and optional token count |
| visits | One heartbeat row per tab session and page, visitor ID, coarse dimensions, timestamps, view and drop counts, standalone mode and last sync delay |

Indexes cover pending predictions, chat recency, membership lookup, fixture update time, event and AI time, and visit time. Keys enforce match isolation. Timestamps used on the wire are Unix milliseconds unless a schedule field is an ISO date.

Settings and the latest snapshot share a fixture row. Player figures are derived inside the innings projection. Partnerships derive from contiguous batter pairs. Revisions and audit entries use the same append-only event stream. JWT authentication is stateless. Browser analytics sessions are independent of logins. These choices avoid redundant mutable sources of truth.

## Recovery

Read publication settings and events by ascending version. Fold record, undo and edit actions into active entries. Apply the pure projector in server/scoring.ts. Compare totals, legal balls, wickets, player figures and status with the saved board. Templates and scorer notes are deterministic. Generated line variants are optional enrichment. Correction replay regenerates automatic lines so obsolete facts disappear. Save corrected projections in one transaction. Use a restored copy for disaster-recovery tests. The 003_fans migration enables future sample loop archives. Older overwritten sample loops cannot be recovered. The demo keeps all loops.

## Compact cloud history

The optional compact profile keeps recent rows in balls. When the head reaches a multiple of 512, a locked transaction stores the oldest eligible 512 deliveries as a gzip-compressed JSON block in ball_blocks. The same transaction removes those hot rows. HTTP and WebSocket readers use one ordered union per page across both stores. The latest 512 or more remain available for delayed commentary and scorecard bootstrapping. Include both tables in backups. Compact mode retains local demo AI telemetry for seven days. The demo_ai_budget table counts optional Gemini jobs per UTC day. The ai_usage_logs relation records requested and final providers plus status details.
