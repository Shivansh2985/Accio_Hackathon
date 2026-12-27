# Krikbuzz Live · $0 deployment approval plan

**First deployment completed on 27 December 2026.** [Website](https://kricbuzz-sport.hostless.app/) · [Admin analytics](https://kricbuzz-sport.hostless.app/#/admin/analytics). The instructions below describe the original plan for a fresh installation. The existing deployment uses a single Free instance connected to the release branch. Keep the original production credentials for upgrades. Preparing the configuration does not publish code, create an app or contact your database. The proposed release uses a fresh cloud database and the existing GitHub repository [Shivansh2985/Accio_Hackathon](https://github.com/Shivansh2985/Accio_Hackathon). Local users, match history and test data stay on this computer.

## What you need to provide

Edit the **first four fields in the private root `.env`**. Leave [.env.example](../.env.example) blank for other developers. Keep credentials out of chat, screenshots and Git. You can prepare the accounts before approving. No app needs to be deployed manually.

| Field | Where to get it |
|---|---|
| `CLOUD_DATABASE_URL` | Create a dedicated empty **Free** [Aiven PostgreSQL](https://aiven.io/free-postgresql-database) service. Pick a region close to the available app region. In the service overview copy the full Service URI including the encoded password, host, port and database. The checker handles a trailing `?sslmode=require`. |
| `CLOUD_PG_CA_FILE` | Download the project's CA certificate from that same [Aiven service overview](https://aiven.io/docs/products/postgresql/howto/connect-node). Enter its local path, for example `~/Downloads/ca.pem`. Keep the file outside the repository. The release helper converts the certificate to Base64. |
| `CLOUD_ADMIN_EMAIL` | Your preferred production admin login email. The generated production password is already in `CLOUD_ADMIN_PASSWORD`. The existing local login stays separate. |
| `HOSTLESS_TOKEN` | A temporary, short-lived Hostless API key for the approved deployment. Use the access steps below. Create it close to approval so it will still be valid. |

### Hostless access

1. Sign in to [Hostless Free](https://hostless.cloud/pricing). Use an account eligible for Free, with its capacity available. Complete any ordinary owner verification. This plan assumes no payment card or student status. If the provider requests payment or only offers a trial, stop.
2. Create or select a Free project named `krikbuzz-live`. For another name, update `HOSTLESS_PROJECT` in the private file. The project must be uniquely identifiable. Connect GitHub to that project and grant access only to `Shivansh2985/Accio_Hackathon`. Leave app creation for the approved release.
3. Open **Account → Settings → API keys**. Use a short expiry and select the [documented scopes](https://docs.hostless.cloud/developers) below. The user creating the key needs project owner or editor access.

   - `projects:read` and `git:read` to resolve the project and linked repository.
   - `apps:read` and `apps:write` to inspect, create and configure the app.
   - `deployments:read`, `deployments:write` and `logs:read` for deployment and troubleshooting.

   The key inherits access from its owner and can cover other accessible projects. Prefer an account limited to this project. No billing, delete, Git management or secret-reveal scope is requested. Paste the full `hlk_` token into the private file. Revoke it after verification and clear that field. Hostless needs its GitHub connection for future builds.

### Already prepared

The cloud admin password, JWT signing secret and Web Push pair have been filled in this workspace. Keep them stable and back them up privately. Web Push uses the repository URL as the contact. The previous `.data/cloud.env` is a bootstrap copy. The current private `.env` is the only file to edit. On a new clone, copy the example, run `node test/cloud-keys.mjs` and transfer the four generated values to their matching `CLOUD_` fields.

The first release uses the included language model. The existing Gemini key stays local by default. No separate Aiven API key, Supabase, Redis, Docker Hub, paid domain or GitHub personal access token is requested. Git pushes use the Mac's existing GitHub authorization. An expired Git login or GitHub integration may require your browser sign-in.

Run this optional offline check from the project folder. It reports field names only and makes no network requests.

```sh
node test/deploy-check.mjs
```

The [checker](../test/deploy-check.mjs) validates format and certificate dates. Only a real TLS connection can verify the certificate belongs to the service. The release maps the URI and CA to `DATABASE_URL` and `PG_CA_BASE64`, removes the `CLOUD_` prefix from the application credentials and sends only the listed runtime settings. The temporary Hostless token stays local. Do not upload the entire file, run `source .env` or paste the output of Docker's expanded configuration.

## First release procedure

Use these steps only with deployment approval. The first deployment was authorized. The public site now follows the tested release branch.

1. Run local checks and scan the proposed Git files for credentials. Confirm the active repository, access, selected Free services and available capacity. Verify the dedicated database over TLS. Stop if it contains unrelated data, access is ambiguous or any payment step is required.
2. Commit and push the reviewed deployment preparation to `main`. Keep `AUTO_RELEASE` disabled. Wait for [GitHub Actions](../.github/workflows/checks.yml) to pass for that exact commit, including the cluster, browser, Docker and 50-client checks. On the first release, fast-forward or create `release` from the tested commit using the existing Git login. No force push.
3. Create one public Hostless app in the selected project from the `release` branch. Apply [hostless.yaml](../hostless.yaml) and [Dockerfile.cloud](../Dockerfile.cloud) at repository root. Set the runtime secrets before serving traffic. Use one replica, max 0.3 vCPU, max 512 MiB RAM, no attached disk, no previews, no extra workers, the platform HTTPS domain and `/api/health`. The container uses Node 24, port 3000 by default and the included compact model. The app initializes PostgreSQL, creates the admin and seeds the always-live IND–AUS demo. Admin-created matches remain available.
4. Check the deployed source fingerprint, health, HTTPS and WebSocket upgrade. Run 50 connections with ten reconnects. Require zero missed, duplicate or out-of-order deliveries, a maximum live delay under one second and no measured simulator gap above three seconds. Check card and match consistency, admin and fan workflows using synthetic data, two-stage commentary and persistence across restart. Report the URL, commit, measured results and any unresolved device checks. No contest submission is included.
5. Keep upgrades manual. After the first deployment, GitHub's optional `LIVE_URL` repository variable can enable post-release testing for future workflow promotions. It contains the public origin only. A failing release should be rolled back to a previous verified image where available. On first launch, keep an unhealthy app out of the submission and preserve its data. No paid fallback, destructive database action or DNS change is authorized.

## Cost and availability


Use a single **Hostless Free app** for the Node server and **Aiven Free PostgreSQL** for durable data. The website, WebSockets, simulator and model worker run in the cloud with the laptop off. Both providers advertise no-card free plans. This is a deployment candidate. Provider availability, login verification, build limits, WebSocket proxy behavior, region latency and uptime through 31 January still require a real deployment. Do not submit the link until the public checks below pass. If a screen asks for a payment method, an upgrade or a trial, stop there.

| Component | Purpose and budget |
|---|---|
| [Hostless Free](https://hostless.cloud/pricing) | One always-on application. The free allowance is shared across the account. Reserve the 0.3 vCPU, 512 MiB RAM and 512 MiB storage budget for this project. Turn off extra PR previews and workers. Select **No disk**. Confirm the host can build this image and accepts WebSocket upgrades before relying on it. |
| [Aiven Free PostgreSQL](https://aiven.io/free-postgresql-database) | One managed database with 1 GB of storage. Retains accounts, matches, chat, predictions, AI logs and delivery history across releases. Single node, with inactivity and availability limits. No high availability assumption. |
| [GitHub Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions) | A standard Linux runner checks the public repo and advances the release branch. Production keys stay in the app host. No self-hosted runner or laptop is required. |
| [Docker](../Dockerfile.cloud) | Packages Linux, Node 24, the built React app and a verified small model. The host builds and runs the image. No separate Docker Hub account is used by the deployment workflow. |
| [Compact model](https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF/tree/main) | SmolLM2 135M Instruct Q4_K_M, pinned by revision and SHA-256. Runs in a separate process. The compact image uses word rules and the language model for chat. The larger local default uses Qwen and Toxic-BERT. Expect lower moderation quality in the compact profile. |
| [Gemini](https://ai.google.dev/gemini-api/docs/rate-limits) | Optional. Leave the key unset for zero provider requests. Use only a project with verified free quota and no paid billing if choosing Gemini. Limits vary by model and account. Audit each selection in Admin → Analytics → Commentary logs. |

[Render Free](https://render.com/docs/free) can sleep after 15 idle minutes and its free PostgreSQL expires after 30 days. [Supabase Free](https://supabase.com/pricing) has a smaller database allowance. Supabase and Redis are unused in this one-node plan. Redis is an optional shared channel for multiple application instances. It coordinates fan-out and rate limits across servers, while PostgreSQL retains replay history. A temporary Redis instance is used by tests.

The [previous local test](reports/LIVE_RELIABILITY.md) used a separate PostgreSQL container and the same CPU and RAM caps. Docker reported about 754 MB for the image. The provider's treatment of image layers, build capacity and WSS support must be confirmed during deployment. A single replica can briefly disconnect fans on upgrades. The app reconnects using stored sequences. No uptime guarantee through 31 January is implied.

## Verify before locking the submission URL

From the checked-out release with dependencies installed, substitute your real HTTPS origin.

```sh
node test/release.mjs https://YOUR-HOST
npm run loadtest -- https://YOUR-HOST
```

The first command verifies a source fingerprint, health and an advancing demo. The second requires 50 live connections, ordered replay for ten reconnects, no missed or duplicate balls, a maximum interval of three seconds between new demo balls and maximum live delay below one second. A successful HTTP health check alone cannot validate WebSockets. Verify the browser reports a 101 upgrade and the matching demo cursor on both screens. Test from India on a phone and desktop, including incognito and a brief network outage. Check the actual interval, especially if the app and database are in different regions.

Sign up as a new fan. Attempt a duplicate prediction, send chat, ask the top scorer and try an unsupported question. In another session sign in as admin, create and publish a match, score a wicket with a fielder and edit the over. Verify attribution, rankings, the short call, the expanded line and provider logs. Test installation, offline reload, notifications and microphone access on a physical phone. Never use real fan credentials for automated tests.

## Maintain and roll back

- Make changes on a branch, run checks, review the diff and merge to main. The [workflow](../.github/workflows/checks.yml) runs tests and a constrained Linux smoke test before promotion. A release push should trigger the host's Git integration. If it does not, select the tested commit in the host Deployments page. With LIVE_URL configured, the workflow waits for that build and then runs the 50-client test. A failed smoke check requires investigation and manual rollback.
- For a bad release, select the last successful deployment in [Hostless](https://hostless.cloud/products/apps). Pause automatic release, revert the bad change on main and promote the fix. Preserve the database, keys and service URL. A code rollback cannot reverse a schema change. Use additive migrations and export a private backup before risky changes.
- Keep another set of eyes on the link through 31 January. Check app availability, database storage, egress, failed builds, AI fallback rates and event-loop delay. At a 2.5-second interval the main demo creates 34,560 deliveries daily. Cloud mode compresses older 512-ball blocks and retains the recent tail for live writes. It trims local demo telemetry after seven days. User data, match records and replay remain stored. Database disk still grows. Review storage weekly and before events.
- An outage, a failed signup, capacity restrictions, unsupported WSS, exhausted quota or a payment prompt means this candidate is unverified. Do not submit a sleeping service or promise uptime. A larger sponsor-provided server is an alternative if the free plan cannot pass. No student ID, personal machine, paid VM or uptime-ping workaround is assumed here.
