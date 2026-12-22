# Access and privacy

| Role | Permissions |
|---|---|
| Global admin | Environment-seeded account. Create and publish matches, manage library, assign managers, see aggregate analytics and advance demo |
| Match administrator (manager) | Assigned match only. Manage scorers and viewers, record, revise, control target and conclude play |
| Scorer | Assigned match only. Record, correct and undo permitted play. Manager-only controls and rollback of those operations are restricted |
| Viewer or fan | Public schedules and scores. Signed-in fans can chat and predict on the demo and published matches |

Signups cannot grant privileges. The server reads global roles and checks membership in the scoring transaction. Assign viewer to revoke scoring. Anonymous viewers cannot access drafts or audit records. Authorization failures, concurrent submissions and key reuse are covered by API tests.

- Passwords are hashed with Argon2id. Bearer JWTs expire after 12 hours. Use separate random signing secrets per environment. Tokens are in browser storage, so script injection or shared device access is a risk. Clear site data on shared devices, including local score snapshots and drafts.
- The application uses explicit authorization headers, same-origin JSON APIs, parameterized SQL, bounded request schemas and React text rendering. The CSP blocks framing and limits scripts. Public read-only sockets carry no authentication cookies. Keep third-party scripts out of the origin.
- Limits include 5 chat attempts per 10 seconds per fan, 120 score submissions per minute per user and per-IP signup, login, visit, Ask and alert limits. Redis shares counters across instances. Configure proxy trust and edge connection limits before public traffic.
- Analytics uses random browser and tab identifiers and a visible-page heartbeat. DNT or the home opt-out stops tracking. Screen size, timezone region, repeat visits and duration are estimates. No exact location or full referring URL is stored. Startup removes visits last touched over 60 days ago. Aggregate pages are admin-only. Untrusted clients can skew metrics.
- Keep .env, model files, VAPID keys, backups and database credentials private. Secrets are excluded from Git and the image build context. LOG_REQUESTS=true writes structured route, timing and status data without request bodies or authorization values.
- Before hosting, require HTTPS/WSS, use private database and Redis connections, test backups, review dependencies, plan session revocation, set retention and provider budgets, and conduct an independent security review. Local authorization tests cannot establish public production security.
