# Phase 05 · AI commentary

**PARTIALLY PASSED**

## Implemented

Implemented scorer override, verified templates, local model, optional Gemini, bounded context, index validation, Hindi templates and revision guards.

## Files created

server/writer.ts, test/gemini-smoke.ts, docs/AI_COMMENTARY.md

## Files modified

.env.example, server/app.ts, server/hosted.ts

## Architecture decision

Publish the score immediately. Providers choose a server-verified sentence. Reject stale replies after a rollback.

## Tests and results

Actual Qwen and Toxic-BERT smoke tests passed for commentary, summary, top scorer and moderation. Mocked Gemini accepted a valid selection, rejected invented text, bounded retries and respected 429. A delayed response after rollback could not publish.

## Performance

Configured remote budget 4 s, local wait up to 2.2 s and acceptance deadline 7 s. Live Gemini latency has not been measured.

## Screenshots

No separate UI for this phase. See the test commands and results.

## Known limitations

No external API key was available. Automatic text can repeat. Hindi is template-based.

## Security

Server-only key. Only opted-in English manual fixtures send verified delivery context to Google.

## Pending

After setting the private key run npm run gemini:smoke and verify one hosted call against the intended account.

## Cost

Local verification used existing resources and created no external service charge. A live provider call consumes quota and may incur charges on a billed project.

[All phases and reproduction commands](README.md)
