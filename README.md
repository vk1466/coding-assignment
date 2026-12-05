# Bubblegum

Web chatbot on Vercel. It answers questions about a spreadsheet in your workspace and delivers a one-time scheduled message to that workspace's inbox.

**Live:** [coding-assignment-topaz.vercel.app](https://coding-assignment-topaz.vercel.app)

## What you can do

- Upload a CSV or XLSX, or load the sample sales sheet, and ask questions. Answers come from read-only SQL over that workspace's sheets.
- Schedule a one-time reminder, or a question to answer when it is due ("in 2 minutes", "at 9am tomorrow"). Vercel Workflow sleeps until then. If the question or the delivery fails, the job is marked failed and the inbox gets a short explanation.
- Share `/w/<workspaceId>`. Another browser with that link sees the same sheets and inbox. The chat transcript stays in the tab.

## Architecture

```mermaid
flowchart LR
  ui[Web UI] --> chatApi["/api/chat"]
  chatApi --> agent[ChatAgent]
  agent --> jev[Jev decision]
  agent --> tools[tools]
  tools --> repos[repositories]
  repos --> neon[(Neon)]
  scheduler[scheduler] --> workflow[Vercel Workflow]
  workflow --> notifier[ChannelNotifier]
  notifier --> inbox[web inbox]
```

Before the chat model runs, one [Jev](https://vercel.com/docs/ai-gateway/modalities/decision) call (`typesafe-ai/jev`) classifies the turn and, for a spreadsheet question, whether the listed columns can answer it. Thresholds live in code. Low confidence asks a clarifying question. Unsupported requests get a plain refusal. Missing columns are named instead of queried. The assistant message shows a small badge with the route and confidence. If Jev is disabled, times out (about 1.5s), or errors, the turn keeps every tool and the previous prompt.

## Design choices

- **Workspaces and sharing.** No login. The first visit creates an anonymous workspace id in an httpOnly cookie. Opening `/w/<id>` joins that workspace. Every access check goes through `WorkspaceAccess`. Today that is `LinkBasedWorkspaceAccess`: possession of the link is access. Microsoft login would be a new implementation with members and roles. Callers stay the same. `actor` is already `{ kind: "anonymous" } | { kind: "user", userId }`.
- **Data layer.** Each feature owns a repository interface and a Drizzle implementation. Routes, services, and tools depend on the interface. Sheet rows live in per-upload tables in the Postgres schema `sheet_data`. Metadata is in Drizzle tables.
- **Read-only SQL.** `querySheets` allows one `SELECT` or `WITH` against the workspace's sheet tables, inside a read-only transaction with a statement timeout and a row cap.
- **Workflow, not cron.** Delivery is a durable `sleep` until `runAt`, then a step that re-reads the row so a canceled job does not send. Hobby cron is daily-only, which is why this is not a cron.
- **Observability.** Structured logs, metrics, and traces share one module. User-facing failures include a request id. No raw `console.log`.
- **Channels.** `ChatContext.channel` is `web` or `teams`. `ChannelNotifier` is a registry. Only the web inbox notifier is registered.

## How Teams will plug in

Teams is not built. The seam is already there: a Vercel Chat SDK Teams adapter calls the same `ChatAgent` with `channel: "teams"`, and a `TeamsNotifier` registers on `ChannelNotifier` to post into the conversation stored on the job's `target`. The web inbox, scheduler, and tools stay put. The rest of that work is in [docs/ROADMAP.md](docs/ROADMAP.md).

## Local setup

```bash
pnpm install
vercel env pull
pnpm db:migrate
pnpm dev
```

Every variable is listed in `.env.example`.

- `APP_NAME`, `LOG_LEVEL` — service name and log level.
- `AI_MODEL` — AI Gateway model id. Default `openai/gpt-5-mini`.
- `DECISIONS_ENABLED` — Jev intent and answerability gate. Default on. `false` skips it.
- `DECISION_MODEL` — decision model id. Default `typesafe-ai/jev`.
- `AI_GATEWAY_API_KEY` or `VERCEL_OIDC_TOKEN` — a non-empty API key wins; otherwise OIDC. On Vercel, OIDC is injected. Locally, `vercel env pull` writes the token.
- `DATABASE_URL` — pooled Neon URL the app uses. `DATABASE_URL_UNPOOLED` — drizzle-kit migrations.
- Workflow needs no extra variables. Vercel uses the platform world. `next dev` uses the local world.

Scripts: `pnpm dev`, `pnpm check` (lint, typecheck, test), `pnpm build`, `pnpm db:generate`, `pnpm db:migrate`.

## Limits

- One-time schedules only, at most 30 days out. No repeating messages.
- Uploads: CSV and XLSX. 4 MB per file, 50,000 rows and 50 columns per sheet, 10 files and 200,000 rows per workspace.
- Queries return at most 200 rows.
- Chat history is not stored.
- No login, no Teams, no roles.

## What I'd do next

The list is [docs/ROADMAP.md](docs/ROADMAP.md). That file is the only place later features are written down, including how each one plugs into the current seams.

This is a coding assignment. The production shape already here is strict types, Zod at the edges, request ids, structured logs, and vendor clients around Neon and the model.
