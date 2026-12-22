# AI and grounding

The score transaction completes first. The API and WebSocket already carry readable text when the model starts. A provider can only choose among server-generated lines. Scores, partnerships, milestones, wickets, chase pressure and run rates come from the projector. Scorer notes bypass inference and remain the scorer's responsibility.

## Hosted matches

1. Set GEMINI_API_KEY in the private project .env. Keep AI_DISABLED unset or false. GEMINI_MODEL defaults to `gemini-3.5-flash-lite`. Restart after editing the environment.
2. Run `npm run gemini:smoke` for a single synthetic delivery check. This command contacts Google and can consume project quota. The offline suite uses simulated provider responses.
3. In New match choose English and **Gemini · opt in**. The workspace reports whether a key is configured. Record a ball with no note. A successful call appears in ai_usage_logs. The selected text can equal the original template.
4. Use **Local AI** to stay on-device or **Templates only** to skip inference. Hindi uses deterministic templates. The always-running simulator does not consume Gemini quota.

[Gemini generateContent](https://ai.google.dev/api/generate-content) receives the current outcome, relevant player and innings state, partnership, at most five prior outcomes and a short list of grounded choices. The server sends the key in a header. The response must select one valid index. User credentials, emails and chat are excluded. Player names and scored events are sent when opting in. Check [provider pricing and data use](https://ai.google.dev/gemini-api/docs/pricing#gemini-3.5-flash-lite) and [project limits](https://ai.google.dev/gemini-api/docs/rate-limits) before enabling it.

Remote calls share a four-second abort deadline across at most two attempts. HTTP 429 pauses remote calls for at least a minute. Three consecutive failed requests also open a one-minute circuit. The local worker waits up to 2.2 seconds. The app keeps the template if the response is invalid, the deadline reaches seven seconds or the delivery is removed or invalidated by an edit or undo. A correction to an older ball uses the recalculated template or note. Provider telemetry records attempts and reported tokens, including cases where a later revision prevents publishing.

## Demo features

The local Qwen worker selects a constrained delivery line or innings summary. Ask resolves supported queries against persisted match facts. The response renderer owns every number. Unsupported topics and unknown players receive a refusal. Toxic-BERT, text rules and a constrained local verdict screen chat. Model availability and language affect coverage. Run `npm run ai:smoke` for real local inference and `npm run cluster` for mocked Gemini, refusal, abuse, legal scoring and rollback tests.

## Published fan view

Ask recognizes a limited set of English questions about the current innings, last delivery, chase and recorded fielders. The server computes answers and only accepts an exact approved variant from local inference. Unsupported questions receive a refusal. Chat uses the same moderation and sliding limit as demo.

Forecast sends recent over totals, rate, wickets and format to the local worker for a bucket choice. It falls back to the average of up to five completed overs or the current rate. The source is shown alongside the estimate. It cannot change point settlement. Set GEMINI_DIAGNOSTICS=true for troubleshooting provider status without logging request bodies or keys.
