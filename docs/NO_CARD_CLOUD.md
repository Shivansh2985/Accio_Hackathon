# Card-free cloud deployment and updates

## Decision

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

## 1. Prepare a private environment

1. Create a **Free** PostgreSQL service in [Aiven](https://aiven.io/free-postgresql-database). Choose a region close to the app region. Save the service URI and download the project's CA certificate from the connection settings. See the [Node connection guide](https://aiven.io/docs/products/postgresql/howto/connect-node).
2. A private file called `.data/cloud.env` has already been prepared in this workspace. On a fresh checkout, run `npm ci --ignore-scripts` and `node test/cloud-keys.mjs` once. The helper generates an admin password, a session signing secret and Web Push keys. It refuses to overwrite an existing file. Keep these values stable across releases. Back them up in a private password manager.
3. Set the following **runtime** values in the hosting dashboard before the first deployment. Keep the private file out of Git, screenshots, chat and build logs. The file is a local aid. The remote server cannot read your laptop's files.

| Name | Value |
|---|---|
| `DATABASE_URL` | Aiven's full PostgreSQL URI including the database name and encoded password. Remove the trailing `?sslmode=require` and any SSL query parameters when supplying the CA separately. |
| `PG_CA_BASE64` | Base64 of the downloaded PEM. On macOS run `base64 < /path/to/ca.pem \| tr -d '\n' \| pbcopy` and paste into the dashboard. Keep certificate verification enabled. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Your admin email and the generated unique password. Configure before opening signup. The server prevents signup from granting admin. |
| `JWT_SECRET` | Generated random signing secret. Changing it ends active sessions. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Generated pair and a valid contact such as `mailto:your-address@example.org`. Required for persistent push subscriptions. |
| `GEMINI_API_KEY` | Optional server-only value. It is deliberately blank in the generated file. For local tests the existing private key is read from `.env`. |
| `GEMINI_DEMO`, `GEMINI_DEMO_LIMIT` | Default false and 10. If enabled with a key, at most ten demo jobs per UTC day can call Gemini with that setting. One transient retry can make two requests per job. This cap excludes admin-created matches. Keep manual matches on Local AI until you explicitly want Gemini. |

No additional API key for hosting, Supabase, Redis or GitHub is needed in the app. Leave `HOST`, `PORT` and `MODEL_PATH` at the cloud image or platform defaults. Do not import the entire development .env. Use the Aiven URI only with its CA. Never enable untrusted pull requests to read production secrets.

## 2. First release

1. When ready to publish the local changes, push the reviewed main branch to GitHub. In **Actions → Krikbuzz checks and release → Run workflow** select main and enable the release checkbox. The workflow verifies the exact commit and creates or fast-forwards `release`. No force push. Allow the workflow to write repository contents if repository settings restrict this. Use environment approval for production if available.
2. In [Hostless](https://hostless.cloud/) choose Free, connect only the intended repository, then choose an **App** from the `release` branch. Follow [app configuration](https://docs.hostless.cloud/app/configurations) and the [Hostless file reference](https://docs.hostless.cloud/app/hostlessfile). The repository includes [hostless.yaml](../hostless.yaml). Use Docker, working and build directories at the repository root, Dockerfile.cloud, one replica and HTTP health check `/api/health`. No separate build command, storage volume, background service or custom domain is needed. Confirm the runtime secret values before deploying. Disable preview apps with production settings.
3. Use the assigned HTTPS URL. Check that the application can reach Aiven using verified TLS, persistent scores advance, and browser requests upgrade to WSS. Initial database creation and model warmup can take time. Score updates and short calls work during model startup. Only the required IND–AUS demo is seeded on a fresh compact cloud database. Extra synthetic leagues remain in the full local profile. Admin-created fixtures are supported by both.
4. Set GitHub repository variable `LIVE_URL` to the origin without a trailing slash. Leave `AUTO_RELEASE` unset for manual releases. Set it to `true` only to promote every passing main commit. No long-lived deployment token is stored in this repo.

## 3. Verify before locking the submission URL

From the checked-out release with dependencies installed, substitute your real HTTPS origin.

```sh
node test/release.mjs https://YOUR-HOST
npm run loadtest -- https://YOUR-HOST
```

The first command verifies a source fingerprint, health and an advancing demo. The second requires 50 live connections, ordered replay for ten reconnects, no missed or duplicate balls a maximum interval of three seconds between new demo balls and maximum live delay below one second. A successful HTTP health check alone cannot validate WebSockets. Verify the browser reports a 101 upgrade and the matching demo cursor on both screens. Test from India on a phone and desktop, including incognito and a brief network outage. Check the actual interval, especially if the app and database are in different regions.

Sign up as a new fan. Attempt a duplicate prediction, send chat, ask the top scorer and try an unsupported question. In another session sign in as admin, create and publish a match, score a wicket with a fielder and edit the over. Verify attribution, rankings, the short call, the expanded line and provider logs. Test installation, offline reload, notifications and microphone access on a physical phone. Never use real fan credentials for automated tests.

## 4. Maintain and roll back

- Make changes on a branch, run checks, review the diff and merge to main. The [workflow](../.github/workflows/checks.yml) runs tests and a constrained Linux smoke test before promotion. A release push should trigger the host's Git integration. If it does not, select the tested commit in the host Deployments page. With LIVE_URL configured, the workflow waits for that build and then runs the 50-client test. A failed smoke check requires investigation and manual rollback.
- For a bad release, select the last successful deployment in [Hostless](https://hostless.cloud/products/apps). Pause automatic release, revert the bad change on main and promote the fix. Preserve the database, keys and service URL. A code rollback cannot reverse a schema change. Use additive migrations and export a private backup before risky changes.
- Keep another set of eyes on the link through 31 January. Check app availability, database storage, egress, failed builds, AI fallback rates and event-loop delay. At a 2.5-second interval the main demo creates 34,560 deliveries daily. Cloud mode compresses older 512-ball blocks and retains the recent tail for live writes. It trims local demo telemetry after seven days. User data, match records and replay remain stored. Database disk still grows. Review storage weekly and before events.
- An outage, a failed signup, capacity restrictions, unsupported WSS, exhausted quota or a payment prompt means this candidate is unverified. Do not submit a sleeping service or promise uptime. A larger sponsor-provided server is an alternative if the free plan cannot pass. No student ID, personal machine, paid VM or uptime-ping workaround is assumed here.
