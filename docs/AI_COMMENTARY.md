# AI and grounding

The score transaction completes first. The API and WebSocket already carry readable text when the model starts. A provider can only choose among server-generated lines. The delivery freezes the player figures, current over and chase. Enrichment adds an explanatory line to the original call. Scorer notes bypass inference and remain the scorer's responsibility.

## Hosted matches

1. Set GEMINI_API_KEY in the private project .env. Keep AI_DISABLED unset or false. GEMINI_MODEL defaults to `gemini-3.5-flash-lite`. Restart after editing the environment.
2. Run `npm run gemini:smoke` for a single synthetic delivery check. This command contacts Google and can consume project quota. The offline suite uses simulated provider responses.
3. In New match choose English and **Gemini · opt in**. The workspace reports whether a key is configured. Record a ball with no note. A successful call appears in ai_usage_logs. The selected text can equal the original template.
4. Use **Local AI** to stay on-device or **Templates only** to skip inference. Hindi uses deterministic templates. The demo uses local inference unless GEMINI_DEMO=true and a key is present. GEMINI_DEMO_LIMIT defaults to 10 demo jobs per UTC day across instances. It excludes manual games. Each job can retry one transient provider error.

[Gemini generateContent](https://ai.google.dev/api/generate-content) receives a short list of approved calls and their explanations, containing the named players and relevant delivery figures. The server sends the key in a header. The response must select one valid index. User credentials, emails and chat are excluded. Player names and scored events are sent when opting in. Check [provider pricing and data use](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.5-flash-lite) and [project limits](https://ai.google.dev/gemini-api/docs/rate-limits) before enabling it.

Remote calls share a four-second abort deadline across at most two attempts. HTTP 429 pauses remote calls for at least a minute. Three consecutive failed requests also open a one-minute circuit. The local worker has a 2.2-second deadline in the regular app and 4.8 seconds on the fractional CPU profile. A three-worker in-process queue admits up to 24 waiting jobs. The local model executes serially in a child process. Queue saturation or a process restart can leave the instant line in place. Invalid answers fall back to a precomputed explanation. Removed deliveries and intervening edits or undo invalidate pending results. A correction to an older ball uses the recalculated template or note. Provider telemetry records attempts and reported tokens, including cases where a later revision prevents publishing.

## Demo features

The local Qwen worker selects a constrained delivery line or innings summary. Ask resolves supported queries against persisted match facts. The response renderer owns every number. Unsupported topics and unknown players receive a refusal. Toxic-BERT, text rules and a constrained local verdict screen chat. Model availability and language affect coverage. Run `npm run ai:smoke` for real local inference and `npm run cluster` for mocked Gemini, refusal, abuse, legal scoring and rollback tests.

## Published fan view

Ask recognizes a limited set of English questions about the current innings, last delivery, chase and recorded fielders. The server computes answers and only accepts an exact approved variant from local inference. Unsupported questions receive a refusal. Chat uses the same moderation and sliding limit as demo.

Forecast sends recent over totals, rate, wickets and format to the local worker for a bucket choice. It falls back to the average of up to five completed overs or the current rate. The source is shown alongside the estimate. It cannot change point settlement. Set GEMINI_DIAGNOSTICS=true for troubleshooting provider status without logging request bodies or keys.

## Two-stage delivery and audit

The server commits a short call before enqueuing any model job. A completed job updates a single row by sequence and timestamp on the simulator, or by fixture, original event and revision on a manually scored game. The second line is sent as a commentary or line event. Replaying history returns the latest saved text. A patch never counts as another ball or triggers another celebration.

The server constructs choices from recorded facts. Gemini or the local model chooses an index. On a small CPU the model chooses the type of fact to emphasize. This deliberately prevents unsupported details such as line, length, field position and shot direction. The model does not freely generate the copy. Explicit scorer notes and Hindi templates bypass the worker.

Open Admin → Analytics → Commentary logs. Select Gemini requests or All providers. The admin-only analytics JSON includes logs and geminiLogs for the latest 50 jobs per view. The requested and final providers, revision, latency, outcome, retry status and reported token count help distinguish a successful Gemini result from fallback. The logged latency includes fallback inference and excludes queue wait. No private keys, prompts or chat text are in those fields.
