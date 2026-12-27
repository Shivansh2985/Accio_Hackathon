# Krikbuzz Live

[**Open the match centre**](https://kricbuzz-sport.hostless.app/) · [India vs Australia](https://kricbuzz-sport.hostless.app/#/match/demo) · [Scoring workspace](https://kricbuzz-sport.hostless.app/#/admin) · [Admin analytics](https://kricbuzz-sport.hostless.app/#/admin/analytics)

A mobile-first cricket PWA for following a match, scoring your own fixture and asking questions about play. The simulator and the scoring console both publish a score and short call immediately. An asynchronous worker can add an explanation to the same delivery. All demo scores, players in city fixtures and results are illustrative.

[Try it](#try-it) · [Run locally](#run-locally) · [Design](#high-level-design) · [Security](#low-level-design-and-security) · [API](#contract) · [AI](#ai-usage-log) · [Deployment](#deployment) · [Verification](#verification) · [Architecture details](ARCHITECTURE.md)

![Four simulated live matches with individual stadium and cricket backgrounds](docs/screenshots/release/live-matches.png)

## Try it

### Follow a match

1. Open **Matches**. Filter by tournament or format, or search by team, code or venue. **All** includes scheduled and completed fixtures. No account is required to watch.
2. Open a live card. The score, batters, bowler and latest delivery stay together. Scroll through older commentary and use **Jump to latest** when ready. All demos and published matches use the same **Scorecard**. Switch batting teams under **Figures**, or swipe the single row for **Overs**, **Partnerships**, **Statistics**, **Playing XI** and **Match info**. Returning to the scorecard restores the selected section.
3. Tap the sparkles **Effects** button on the score panel. Try **Four**, **Six** or **Wicket** under Preview. These local previews send no scoring command. **Auto** adapts to the connection, **Full** adds a larger spray, and **Off** disables motion. The browser remembers the choice.
4. Open **Ask** and try “Who is the top scorer?” or “What happened on the last ball?” Voice input is available in supporting browsers. On the main demo, the bell controls wicket notifications.
5. Sign up to post in **Fan chat** or choose a runs bucket in **Predict**. The first delivery locks the over, even a wide. After six legal balls the exact bucket earns 10 points, an adjacent bucket earns 3 and the other earns 0. Extras count. Open the trophy for the live leaderboard. On desktop, **Predict** and **Ask** sit alongside the feed.

| Match | Format | Behaviour | Background |
|---|---|---|---|
| [India vs Australia](https://kricbuzz-sport.hostless.app/#/match/demo) | T20 | Primary looping demo, 2.5 s target per ball | Floodlights |
| [Mumbai vs Pune](https://kricbuzz-sport.hostless.app/#/match/sample-1) | T10 | Looping simulation | Golden hour |
| [Delhi vs Jaipur](https://kricbuzz-sport.hostless.app/#/match/sample-2) | T20 | Looping simulation | Red ball |
| [Chennai vs Kolkata](https://kricbuzz-sport.hostless.app/#/match/sample-3) | ODI | Looping simulation | Night strike |
| [Bengaluru vs Hyderabad](https://kricbuzz-sport.hostless.app/#/match/sample-4) | T20 | Scheduled example | Red ball |
| [Indore vs Surat](https://kricbuzz-sport.hostless.app/#/match/sample-5) | T10 | Completed example | Golden hour |

The compact cloud profile advances one extra room per tick in rotation, roughly every 7.5 seconds per extra game. The main `demo` has its own timer. The scheduled fixture illustrates the pre-match view and stays in that state.

**Live captures on mobile** · Chrome reported 3G. These are fresh simulator deliveries in Auto mode. The numbers identify the stored ball sequence.

| Four · 10439 | Six · 10441 | Wicket · 10473 |
|---|---|---|
| ![Four by Tim David](docs/screenshots/release/four.png) | ![Six by Tim David](docs/screenshots/release/six.png) | ![Mitchell Starc bowls Rohit Sharma](docs/screenshots/release/wicket.png) |

### Publish and score

1. A global admin opens **New match**. Choose two sides from the editable player library or create teams. Filter by Batter, Bowler, Allrounder or Keeper. Swap starters and reserves, then confirm the playing sides.
2. Choose T10, T20, ODI, Test, Custom or Gully. Review the venue, time, rules, toss, openers, first bowler, banner and commentary provider. Save a private draft or publish and share **Open fan view**.
3. Start play and record runs, extras or dismissals. The console prioritizes bowlers and lets the scorer search for the catcher or run-out fielder. A manual note overrides automatic commentary. Assign match-specific staff as needed.
4. Use **Edit** or **Undo** to correct play. The server replays affected operations, checks subsequent events, recalculates settled predictions and broadcasts the corrected board. [Scoring guide and limitations](docs/SCORING_ENGINE.md)
5. In [Analytics](https://kricbuzz-sport.hostless.app/#/admin/analytics), filter by match and date. Inspect traffic, devices, engagement, delivery delay and commentary provider outcomes. The export is for authorized admins. Visit metrics are estimates and can be disabled by visitors.

### Manage a fixture

Publish batches both rosters and the two playing sides in a transaction. If the connection drops before confirmation, retry the unchanged form. The same request key returns the original match. Editing the form creates a new request.

A global admin can open **Scoring workspace → Matches → Delete** on a created match or draft. Check the short match ID, especially for repeated titles. Choose **Cancel** to keep it or **Delete match** to confirm. If play changed before confirmation, the app asks you to review the new revision. Deletion hides the fixture, score, chat and predictions from the app. The database retains the records for audit. Existing demo matches are protected.

### Ask in your own words

Try “Who takes most wicket in a match?”, “Sabse zyada wicket kisne liye?”, “Most wickets in the first innings?” or “How many runs did Kohli score?” The [shared query handler](server/questions.ts) uses the current game across both sides for wicket leaders. It reports ties, distinguishes wickets lost from bowler credits and accepts team codes or innings filters. Previous simulator loops are excluded. Use a full name if a surname is ambiguous. English and selected Romanized Hindi phrases are supported.

[Typed question example](docs/screenshots/management/typed-question.png) · [Delete confirmation](docs/screenshots/management/confirm-delete.png)

## Run locally

Use Node.js 24 and npm. From a fresh checkout run the following commands. Keep an existing private `.env` intact.

```sh
npm ci --ignore-scripts
cp -n .env.example .env
npm run setup
npm start
```

Open [localhost](http://127.0.0.1:3000). Setup downloads and verifies the local model files, about 575 MiB, then builds the frontend and offline cache. The default database is PGlite in `.data/pg`. New databases start with 76 simulated balls plus the sample fixtures. Stop with Ctrl+C. Rebuild after client changes.

For a smaller local installation skip `npm run setup`, run `npm run build`, then `AI_DISABLED=true npm start`. This uses deterministic text and rule checks. No model download or external provider account is needed for this mode.

### Test logins

Run `npm run review` after setup and open [the isolated review server](http://127.0.0.1:3100). Use `fan@example.test` and `admin@example.test` with the temporary passwords printed by that command. Open separate browser profiles to score and watch simultaneously. Stopping the process discards the in-memory review data. These accounts have no access to the public site.

For a persistent local admin set `ADMIN_EMAIL` and `ADMIN_PASSWORD` privately before startup. Fans register through signup with a display name, email and password of 8–128 characters. The seed refreshes an existing admin password on startup and never promotes an existing fan.

## Feature status

| Scope | Working behaviour | Verification |
|---|---|---|
| M1 · Auth | Fan accounts, admin and match-specific roles | Signup, login, forbidden calls and draft isolation |
| M2–M3 · Live scoring | Persistent deliveries, scorecards, reconnect and ordered replay | Contract, restart, archive, cluster and public socket tests |
| M4 · Predictions | One pick per open over, 10/3/0 scoring and live ranks | Duplicate, late and corrected picks |
| M5 · Chat | Per-match broadcast, moderation and sliding limits | Two-browser delivery, abuse and rate-limit checks |
| M6 · AI | Immediate call, optional asynchronous expansion and grounded questions | Local model, refusal cases and mocked Gemini responses |
| M7 · UX | Sticky score, adaptive effects, keyboard navigation and offline states | Chrome viewport and network tests |
| G1–G2 | Redis fan-out and demo innings summary with three highlights | Two local instances and local inference. The public deployment uses one instance. |
| Bonus | Offline scorecard, wicket push and speech input | Offline reload tested. Push and speech depend on permissions and device support. |

## High-level design

```mermaid
flowchart LR
  subgraph Browser
    F[Fan PWA]
    S[Scoring console]
    C[Cached shell and last score]
    F <--> C
  end
  subgraph App["Node 24 on Hostless"]
    A[Fastify API and static files]
    P[Rules and match transactions]
    T[Demo timers]
    H[WebSocket hub]
    Q[Bounded commentary queue]
    W[Local model process]
    A --> P
    T --> P
    P -->|after commit| H
    P -->|after commit| Q
    Q --> W
    A -->|Ask and moderation| W
    Q -->|validated text| H
  end
  F -->|HTTPS| A
  S -->|Bearer and revision| A
  H -->|WSS| F
  P <--> D[(Aiven PostgreSQL)]
  H -->|replay| D
  Q -->|conditional patch| D
  Q -.->|optional selector| G[Gemini]
  H <--> R[(Optional Redis)]
```

The cloud app serves React, the API and WebSockets from one origin. PostgreSQL holds the official score and replay history. A laptop can be offline while the service runs. The single-instance deployment uses an in-process event bus. Two or more instances need a shared database, Redis for committed broadcasts and limits, and identical signing and push keys.

**Score path.** The simulator conditionally updates the current match, inserts the ball and settles any completed over in one database statement. A manual score instead locks its fixture and commits an event plus updated projections. Both publish after commit. Lobby cards receive compact listings. Fans receive room-specific deliveries. The client uses sequence numbers or revisions to reconcile the card, match view and persisted cache.

**Reconnect path.** The fan sends its last applied `seq`. The hub subscribes first, buffers arrivals, reads a committed high-water mark and replays missing balls in order. It sends the current snapshot and drains buffered events, dropping duplicates. The demo closes on a gap so the client can resume. A hosted fixture also sends the current board to account for edited or removed deliveries. HTTP recovery can take several seconds when WebSockets are unavailable.

**At 100,000 fans.** A 4 KB update every 2.5 seconds would require about 160 MB/s of outbound traffic before chat, framing and retries. Socket writes, event-loop pressure and connection memory are the first concerns. Shard gateways by region and room, transmit compact deltas, serve short replays from a shared cache and move AI jobs to independent workers. Keep one ordered writer per match and address write contention around prediction locks. This capacity has not been tested.

## Low-level design and security

| Boundary | Invariant and implementation |
|---|---|
| Identity | [Fastify](server/app.ts) hashes passwords with Argon2id. Signed bearer JWTs expire after 12 hours. Protected calls load the user and role from storage. Signup always creates a fan. |
| Access | Global admins publish matches, manage teams, view analytics and advance the demo. Match managers assign scorers and viewers. Scorers record permitted operations only for assigned matches. Public HTTP and socket reads exclude drafts. |
| Delivery | [Demo rules](shared/game.ts) use a sequence across innings, loops and restarts. [Fixture rules](server/scoring.ts) separate runs, legal balls, strike, extras and wicket credit. Overs use quotient and remainder. Run rate is six times runs divided by legal balls, or zero before a legal ball. |
| Safe retries | [Scoring API](server/hosted.ts) checks membership, request UUID and expected revision inside the transaction. Retry a lost response with the same UUID and payload. On conflict reload the current board. |
| Predictions | [Hosted picks](server/fans.ts) are unique per fixture, user, loop, innings and over. Demo picks use the same key without fixture ID. The scoring write and pick check serialize on the same match. Incomplete overs remain unscored. |
| Chat | Signed-in fans have five attempts in a rolling ten-second window. Rejected abuse returns 422. Excess attempts return 429. Only accepted messages persist and fan out. |
| Storage | [History](server/history.ts) combines compressed blocks with recent rows. Sample loops archive before reset. Query cursors are validated and replay pages are bounded. [Full data model and failure handling](ARCHITECTURE.md) |
| Privacy | Public sockets carry read-only data. Tokens in browser storage require protection from script injection and shared-device access. Use HTTPS, keep the CSP, clear shared-device data and never publish environment files, certificates, backups or logs containing credentials. |

### Motion, offline behaviour and accessibility

The [network controller](web/network.ts) uses reported connectivity, reduced motion, tab visibility and observed socket timing. On 3G, RTT of at least 400 ms or downlink below 1.5 Mbps, Auto uses 12 particles instead of 40. Data Saver, 2G, offline mode, a hidden tab or reduced motion suppress effects even in Full. Delayed or bunched messages and catch-up deliveries do not trigger a celebration. After lag, two timely deliveries restore eligibility. Late AI text cannot trigger the effect twice.

The service worker caches the app shell and four small banner images. Recent public scorecards are saved separately. The last score stays readable offline with a status label. Official scoring requires a connection. Keyboard controls, dialog labels and textual event calls retain the match information without animation. If a previously installed app still shows an older release, close its tabs and reopen the live URL.

## Contract

Use JSON over HTTPS. For authenticated calls send `Authorization: Bearer <token>`. Replace `:id` with `demo` or a published ID. [Extended API and scoring request examples](docs/API_DOCUMENTATION.md)

| Method and path | Input or response |
|---|---|
| [GET /api/health](https://kricbuzz-sport.hostless.app/api/health) | `{"status":"ok"}` |
| [GET /api/version](https://kricbuzz-sport.hostless.app/api/version) · GET /api/time | Source fingerprint and server time in milliseconds, respectively |
| POST /api/auth/signup | `{email,password,name}` → `{token,user}` |
| POST /api/auth/login | `{email,password}` → `{token,user}` |
| [GET /api/matches](https://kricbuzz-sport.hostless.app/api/matches) · [GET /api/schedule](https://kricbuzz-sport.hostless.app/api/schedule) | `{matches:[...]}` and public discovery cards, respectively |
| GET /api/matches/:id | Current state including `seq` and `nextOver`. Hosted matches include board and version. |
| GET /api/matches/:id/balls?since=42 | `{balls:[...]}` in ascending order, strictly after the cursor. Demo also accepts an exclusive `before`. |
| GET /api/matches/demo/centre?limit=24 | Recent deliveries and initial match data for fast first paint |
| GET, POST /api/matches/:id/predictions | Sign in. Read your picks or submit `{innings,over,bucket}` using the one-based `nextOver`. Include `loop` to guard rollover. Buckets are `0-5`, `6-10` and `11+`. |
| GET /api/matches/:id/leaderboard | Top 20 by cumulative points for this room |
| GET, POST /api/matches/:id/chat | Read up to 60 messages or sign in to send `{text}` of up to 300 characters |
| POST /api/matches/:id/ask | `{question}` → `{answer}`, including a refusal for unsupported questions |
| POST /api/matches/:id/simulate | Admin only. Advances `demo`. Other fixtures reject simulation. |
| POST /api/matches/demo/notifications | Register or remove a browser push subscription |
| WS /ws?matchId=demo&since=42 | `{"type":"ball","seq":43,...}` then further replay, snapshot and live events |

Omit `since` on a new demo socket for the last 12 balls. Explicit zero requests the full history. A hosted socket sends `ready` with a current fixture after replay. The `lobby` room sends compact fixture listings. Clients must process commentary patches separately from balls.

Errors include `error.code` and `error.message`. Expect 400 for invalid input, 401 for missing or expired auth, 403 for insufficient privileges, 404 for unknown or private fixtures, 409 for conflicts or locked picks, 422 for abusive chat and 429 for throttling.

## AI usage log

| Task | Inputs, output and safeguard |
|---|---|
| Delivery commentary | The server constructs factual alternatives from the delivery, named players, score and chase. Immediate text ships with the ball. The [writer](server/writer.ts) can select a longer call asynchronously. A provider may select only an approved alternative. Stale results after edits are discarded. Queue overload retains the immediate text. |
| Ask the match | [Demo](server/ai.ts) and [fixture](server/fans.ts) handlers resolve supported questions against recorded facts. Application code renders the numbers. Unknown players, future outcomes and unsupported questions receive a refusal. English paraphrase coverage is limited. |
| Forecast and summary | Hosted forecasts use recent scoring and match context, with a rate-based fallback. They are estimates and cannot award points. Completed demo innings get a summary and three calculated highlights. |
| Moderation | The compact image combines word checks with a constrained local model verdict. The larger local profile adds Toxic-BERT. Slang, multilingual abuse and false positives remain practical limitations. |
| Development | Codex assisted with implementation, debugging, tests, release work and documentation. OpenAI image generation produced the four cricket backgrounds. |

The deployed profile uses [SmolLM2 135M](https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF). Default local setup uses [Qwen2.5 0.5B](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF) and [Toxic-BERT](https://huggingface.co/Xenova/toxic-bert). Extra city simulations use templates. [Analytics](https://kricbuzz-sport.hostless.app/#/admin/analytics) shows requested and final provider, latency, outcome and available token usage for recent commentary jobs.

**Optional Gemini.** Configure `GEMINI_API_KEY` privately, restart, and select Gemini for an English manual match. [Gemini](https://ai.google.dev/api/generate-content) receives candidate calls with player names and match facts. Chat and Ask stay on the server. Browser speech recognition may use the device vendor’s service. `npm run gemini:smoke` contacts Google and can consume quota. The standard suite uses simulated provider responses. Demo Gemini defaults off. Its UTC daily job cap excludes manual matches. A retry can consume an additional call. [Check quota before enabling](https://ai.google.dev/gemini-api/docs/rate-limits).

## Deployment

**Live origin** · [https://kricbuzz-sport.hostless.app](https://kricbuzz-sport.hostless.app/)

**Repository** · [main](https://github.com/Shivansh2985/Accio_Hackathon) · [deployed branch](https://github.com/Shivansh2985/Accio_Hackathon/tree/release) · [CI and promotion](.github/workflows/checks.yml) · [public verification](.github/workflows/live-check.yml)

The $0 configuration uses one [Hostless Free](https://hostless.cloud/pricing) application and one [Aiven PostgreSQL](https://aiven.io/free-postgresql-database) database. [Dockerfile.cloud](Dockerfile.cloud) packages the production client, Node 24 and a pinned compact CPU model. [hostless.yaml](hostless.yaml) requests one replica, a maximum of 0.3 vCPU and 512 MiB RAM, and an HTTP health check every 30 seconds. The app needs no persistent container disk. Redis, Supabase, a purchased domain and a separate AI service are unnecessary for this profile. Provider quotas, network latency and uptime are external constraints. Recheck free capacity before creating services.

### Fresh installation

1. Create a dedicated PostgreSQL service near the application region. Download its project CA. Store the connection URI and CA path privately. Make a backup before using an existing database.
2. On a new checkout copy [the environment template](.env.example) without overwriting existing settings. `node test/cloud-keys.mjs` creates a private `.data/cloud.env` once. Keep generated credentials stable across upgrades. Reserve the admin email before opening registration.
3. Connect the repository to the hosting project. Point the service at the tested `release` branch, repository root, `Dockerfile.cloud` and port 3000. Allow HTTPS and WebSocket upgrades on `/ws`. Set runtime secrets in the host before starting. Keep extra workers, disks and preview deployments disabled for this budget.
4. At startup the server applies schema changes, seeds missing data and opens the HTTP listener. Verify the revision, public score progression, sample cards, replay and private dashboard. The host checks `/api/health` for liveness. A healthy response alone cannot verify the simulator or the database.
5. To replace the public origin, first verify domain ownership, DNS and TLS with the host. Update `LIVE_URL` and the public workflow target, then verify HTTPS and WSS on that origin. The working links here use the provider hostname.

### Settings and secret handling

| Private input or runtime variable | How it is used |
|---|---|
| `CLOUD_DATABASE_URL` → `DATABASE_URL` | PostgreSQL URI with encoded credentials. Remove the provider's `sslmode` query parameter when supplying the CA. |
| `CLOUD_PG_CA_FILE` → `PG_CA_BASE64` | Base64 of the PEM certificate contents. The database client validates the server certificate. The host cannot read a laptop file path. |
| `CLOUD_ADMIN_EMAIL`, `CLOUD_ADMIN_PASSWORD`, `CLOUD_JWT_SECRET` | Configure runtime names without `CLOUD_`. Use a unique random JWT secret of at least 32 characters. |
| `CLOUD_VAPID_PUBLIC_KEY`, `CLOUD_VAPID_PRIVATE_KEY`, `CLOUD_VAPID_SUBJECT` | Configure matching `VAPID_*` runtime settings and a valid contact URI. Preserve the key pair for existing push subscriptions. |
| `HOSTLESS_PROJECT`, `HOSTLESS_TOKEN` | Optional local control-plane inputs. The dashboard and normal Git-based upgrades need no token in the app. Revoke temporary deployment tokens after use. |
| `HOST`, `PORT`, `SIM_INTERVAL_MS` | Local defaults `127.0.0.1`, `3000` and `2500`. The container binds to `0.0.0.0`. Accepted interval is 100–2800 ms. |
| `COMPACT_CLOUD`, `MODEL_PATH`, `AI_DISABLED` | Cloud image sets compact mode and its model path. Set `AI_DISABLED=true` for deterministic fallback. |
| `CLOUD_ENABLE_GEMINI`, `GEMINI_API_KEY`, `GEMINI_MODEL` | The optional bootstrap mapping includes the key only on opt-in. Keep it unset for the included model. |
| `GEMINI_DEMO`, `GEMINI_DEMO_LIMIT`, `GEMINI_DIAGNOSTICS` | Default false, 10 jobs per UTC day and false. Diagnostics record sanitized status. |
| `REDIS_URL`, `LOG_REQUESTS` | Shared event bus and limits for multiple nodes. Optional structured request timing. |

The app ignores `CLOUD_*` and `HOSTLESS_*` in the local file. [The bootstrap checker](test/deploy-check.mjs) maps an allowlist of runtime settings. `node test/deploy-check.mjs` validates the optional API deployment inputs offline, including a temporary token. It does not configure the host. Never upload the entire `.env`. For dashboard setup, enter only the runtime variables. Do not rotate existing database or signing credentials on every build.

### Updates and rollback

1. Push a reviewed change to `main`. [GitHub Actions](https://github.com/Shivansh2985/Accio_Hackathon/actions/workflows/checks.yml) checks types, formatting, build, contracts, cluster failover, Chrome workflows and the resource-limited Docker image against disposable PostgreSQL.
2. To promote through Actions, run **Krikbuzz checks and release** from `main` with `release` selected. The job checks that the tested SHA is still current before advancing `release`. Setting the repository variable `AUTO_RELEASE=true` opts into automatic promotion. A maintainer can also fast-forward `release` to the exact verified SHA. Avoid force pushes.
3. Hostless follows pushes to `release`. The optional `LIVE_URL` variable enables the promotion workflow’s smoke job. A direct release push also triggers the [public socket workflow](https://github.com/Shivansh2985/Accio_Hackathon/actions/workflows/live-check.yml), which can be dispatched manually. Verify the deployed code fingerprint before measuring traffic.
4. For a failed rollout, restore a compatible previous image or revert the change through the same checked branch process. Preserve PostgreSQL and stable keys. Back up all tables before incompatible changes and test restores on an isolated database. Rolling back application code does not reverse a migration.

**Migration 004.** [Startup migration](server/hosted.ts) uses a transaction and PostgreSQL advisory lock. It inserts missing `sample-1` through `sample-5` by ID with conflict protection and records `004_banner_samples` once. The primary match, existing fixtures and user data are preserved. Each completed rotating sample is compressed into `sample_blocks` before its board resets. Earlier `sample_archive` rows remain readable. Monitor database size, worker latency and replay volume. Compression limits growth but never makes storage unlimited.

## Verification

| Command or check | What it exercises |
|---|---|
| `npm run lint` · `npm run build` | TypeScript, formatting, production bundle and offline shell |
| `npm test` | Scoring, API, authorization, replay, archived ranges, moderation, predictions and restarts. The two-node test skips without test services. |
| `npm run cluster` | Temporary PostgreSQL and Redis, cross-instance sockets, shared limits and failover. Requires `initdb`, `pg_ctl`, `redis-server` and OpenSSL. |
| `npm run browser:motion` · `npm run browser:sync` | Real Chrome with controlled deliveries, seven viewport sizes, constrained connections, stale caches, offline replay and event previews |
| `npm run browser:upgrade` · `npm run browser:platform` | Match creation, role filters, banners, scoring, corrections, analytics and access |
| `npm run browser:fans` · `npm run browser` | Published-match fan interaction and the main demo journey. Browser commands require Google Chrome and a built client. |
| `npm run ai:smoke` · `npm run review -- --check` | Local inference and isolated review credentials |
| `node test/release.mjs https://kricbuzz-sport.hostless.app` | From a checkout matching the release, compare the source fingerprint, check health and confirm advancing scores. |
| `npm run loadtest -- https://kricbuzz-sport.hostless.app` | 50 connections, ten reconnects, timing relative to the server clock, misses, duplicates, gaps and ordering. Run only against an authorized environment. |

### Match management verification

The [management tests](test/manage.test.ts) cover duplicate requests, concurrent publication, stale versions, authorization, deletion, tie handling and unsupported questions. The [browser test](test/upgrade.ts) drops the first publish response after commit, retries the form, types a wicket question and verifies that a confirmed deletion updates both a fan and the lobby. These checks use isolated accounts and matches.

### Earlier release evidence

[Build and cloud image checks](https://github.com/Shivansh2985/Accio_Hackathon/actions/runs/52083742236) · [Public WebSocket check](https://github.com/Shivansh2985/Accio_Hackathon/actions/runs/52084179875) · [Release source](https://github.com/Shivansh2985/Accio_Hackathon/commit/ebbe2f87a7b002b9231e453d5e0c6e92a92396ab)

The PostgreSQL and Redis suite passed all 25 tests. A dedicated archive case checked 602 deliveries across legacy rows, compressed loops and the current board. Chrome verified the main demo and a scorer-published match, including a six, a dismissal, adaptive effects, disabled motion and replay. The compact container test checks the five additional fixtures, three progressing simulations and persistence after restart.

The public release passed the 50-client check with ten reconnects, zero missed, duplicate or out-of-order deliveries, maximum observed live delay below one second and no measured ball gap over three seconds. [The test assertions](test/load.ts) distinguish replay from live timing. In a separate desktop check, all four cards advanced without a reload. A guest request to analytics returned 401, an authenticated admin received 200 and the fan view answered a top-scorer question.

**Live replay audit** · The migration marker appeared once. After 54 completed sample loops, the three compressed archives held 10,235 deliveries. HTTP and WebSocket replay returned the same ordered sequence across each of these loop changes.

| Match | Verified sequence range | First delivery of current loop at check time |
|---|---|---|
| Mumbai vs Pune | 3473–3524 | 3480 |
| Delhi vs Jaipur | 3370–3575 | 3377 |
| Chennai vs Kolkata | 3374–3605 | 3381 |

The one-second delivery budget is network-dependent. Previous remote tests exceeded it on some routes. A passing runner measures one path over a short interval. Long-duration uptime, physical-device wicket push and microphone recognition still require observation on the target devices.

## Data and artwork

The [editable starter library](server/squads.ts) contains ten teams and 150 role assignments. It uses an [ICC T20I ranking snapshot](https://www.icc-cricket.com/media-releases/india-and-australia-retain-top-positions-in-men-s-and-women-s-t20i-team-rankings-after-annual-update), [tournament squads](https://www.icc-cricket.com/tournaments/mens-t20-world-cup-2026/news/all-the-squads-for-icc-men-s-t20-world-cup-2026) and the [Bangladesh announcement](https://www.icc-cricket.com/tournaments/mens-t20-world-cup-2026/news/bangladesh-announce-squad-for-t20-world-cup-2026). Confirm eligibility, roles and the match-day XI before scoring. [Floodlights](web/public/stadium.jpg) and the [banner library](web/public/banners) are generated artwork served locally, with the score and text rendered by the app.
