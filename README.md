# Bubblegum

Web chatbot on Vercel. It answers questions about a spreadsheet in your workspace and delivers a one-time scheduled message to that workspace's inbox.

**Live:** [coding-assignment-topaz.vercel.app](https://coding-assignment-topaz.vercel.app)

## What you can do

- Upload a CSV or XLSX, or load the sample sales sheet, and ask questions. Answers come from read-only SQL over that workspace's sheets.
- Schedule a one-time reminder, or a question to answer when it is due ("in 2 minutes", "at 9am tomorrow"). Vercel Workflow sleeps until then. If the question or the delivery fails, the job is marked failed and the inbox gets a short explanation.
- Share `/w/<workspaceId>`. Another browser with that link sees the same sheets and inbox. The on-screen transcript stays in the tab. The model uses the last 20 stored turns for that workspace.

## Architecture

```mermaid
flowchart LR
  ui[Web UI] --> chatApi["/api/chat"]
  teams[Teams] --> teamsApi["/api/teams/messages"]
  chatApi --> agent[ChatAgent]
  teamsApi --> agent
  agent --> jev[Jev decision]
  agent --> tools[tools]
  tools --> repos[repositories]
  repos --> neon[(Neon)]
  scheduler[scheduler] --> workflow[Vercel Workflow]
  workflow --> notifier[ChannelNotifier]
  notifier --> inbox[web inbox]
  notifier --> teams
```

Before the chat model runs, one [Jev](https://vercel.com/docs/ai-gateway/modalities/decision) call (`typesafe-ai/jev`) classifies the turn and, for a spreadsheet question, whether the listed columns can answer it. Thresholds live in code. The assistant checks columns and values before it asks. It asks at most one clarifying question, with short lettered options, and only when the data cannot decide. A follow-up such as "B" or "option B" uses the conversation so far. That history is the last 20 stored messages: the workspace on the web, or the Teams conversation. Unsupported requests get a plain refusal. A missing measure such as profit is named and not invented. The query tools stay available so a filter word that is not a column can still be answered from the closest data. The assistant message shows a small badge with the route and confidence. If Jev is disabled, times out (about 1.5s), or errors, the turn keeps every tool and the previous prompt.

## Design choices

- **Workspaces and sharing.** No login. The first visit creates an anonymous workspace id in an httpOnly cookie. Opening `/w/<id>` joins that workspace. Every access check goes through `WorkspaceAccess`. Today that is `LinkBasedWorkspaceAccess`: possession of the link is access. Microsoft login would be a new implementation with members and roles. Callers stay the same. `actor` is already `{ kind: "anonymous" } | { kind: "user", userId }`.
- **Data layer.** Each feature owns a repository interface and a Drizzle implementation. Routes, services, and tools depend on the interface. Sheet rows live in per-upload tables in the Postgres schema `sheet_data`. Metadata is in Drizzle tables.
- **Read-only SQL.** `querySheets` allows one `SELECT` or `WITH` against the workspace's sheet tables, inside a read-only transaction with a statement timeout and a row cap.
- **Workflow, not cron.** Delivery is a durable `sleep` until `runAt`, then a step that re-reads the row so a canceled job does not send. Hobby cron is daily-only, which is why this is not a cron.
- **Observability.** Structured logs, metrics, and traces share one module. User-facing failures include a request id. No raw `console.log`.
- **Channels.** `ChatContext.channel` is `web` or `teams`. The `ChannelNotifier` port lives in core. Wiring registers the web inbox and Teams notifiers. A Teams schedule stores the conversation reference on `target`.

## Microsoft Teams

The bot is a single-tenant Teams app. The Vercel Chat SDK Teams adapter validates each Bot Framework JWT on `POST /api/teams/messages`. Personal chats and @mentions in a group chat or team go to the same `ChatAgent` as the website. A conversation stays silent about sheet data until it has a workspace.

1. In the Teams Developer Portal, register a single-tenant bot. Messaging endpoint: `https://coding-assignment-topaz.vercel.app/api/teams/messages`.
2. Set `TEAMS_BOT_APP_ID`, `TEAMS_BOT_TENANT_ID`, and `TEAMS_BOT_APP_PASSWORD` (the client secret) on Vercel for production and preview. Names are mapped in the Teams client. Do not commit the secret.
3. Package the app: `TEAMS_BOT_APP_ID=<app id> pnpm teams:package` or `pnpm teams:package -- --app-id <app id>`. That writes `teams-app/dist/bubblegum-chatbot.zip` with the app id filled in.
4. In Teams: Apps > Manage your apps > Upload an app > Upload a custom app, and choose that zip. After a manifest change, upload the new zip again in the Developer Portal.
5. In a personal chat, or with an @mention in a group chat, these commands run before the assistant and do not call the model. Matching ignores case and surrounding space.
   - `new` starts a fresh workspace and points this chat at it. The reply confirms that and, when the chat was already linked, includes the previous workspace's share link so that data stays available. Reminders already scheduled stay on the workspace they were created for.
   - `files` lists the sheets in the current workspace: file and sheet name, row count, and column count. If there are none, the reply says how to attach a CSV or XLSX.
   - `open <link>` switches this chat to an existing workspace. Paste a website share link or its token. An invalid or unknown link gets a short error, with no extra detail. After a switch, the reply lists that workspace's files.
   - `help` lists these commands.

   Anything else is a question for the assistant. The chat needs a workspace first (`new` or `open`).

Send a CSV in the personal chat to add it to the linked workspace. The bot calls the same upload path as the website, including the 4 MB, 50,000-row, 50-column, 10-file, and 200,000-row limits. If no workspace is linked, it creates one and says so. Other file types get a short refusal. In a group chat or channel, file uploads are refused: use the 1:1 chat or the website. One-time schedules made in a linked chat are delivered back to that Teams conversation. If the question or the post fails, the job is marked failed and the website inbox gets the same short note as a web schedule.

In a channel or group chat, @mention Bubblegum. The adapter keeps subscription state in memory, which is enough for one reply per message. A production bot would move that state to Redis or Postgres so locks survive another instance.

Each Teams conversation keeps its last 20 messages in Postgres (`conversation_messages`, keyed by channel and conversation id). The website does the same for the workspace id. The agent sees that thread on the next turn. The on-screen website transcript stays in the browser tab. Starting a fresh workspace or opening another one does not delete those rows.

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
- `TEAMS_BOT_APP_ID`, `TEAMS_BOT_TENANT_ID`, `TEAMS_BOT_APP_PASSWORD` — single-tenant Teams bot. The password is the client secret. All three are required before Teams accepts messages. The website still runs if they are unset.
- Workflow needs no extra variables. Vercel uses the platform world. `next dev` uses the local world.

Scripts: `pnpm dev`, `pnpm check` (lint, typecheck, test), `pnpm build`, `pnpm db:generate`, `pnpm db:migrate`, `pnpm teams:package`.

## Limits

- One-time schedules only, at most 30 days out. No repeating messages.
- Uploads: CSV and XLSX. 4 MB per file, 50,000 rows and 50 columns per sheet, 10 files and 200,000 rows per workspace.
- Queries return at most 200 rows.
- The on-screen web transcript stays in the browser tab. The model stores the last 20 messages per workspace on the web and per Teams conversation.
- No login and no roles. Teams delivery is the linked conversation only; the website inbox does not post into Teams.

## Upgrade path

These two seams were left as they are on purpose.

- **Teams ingress.** A thin Teams adapter, or one shared channel ingress, would own wiring so `handleTeamsWebhook` does not import the conversation, spreadsheet, and workspace features and the chat agent directly. The handler would only parse the transport event and call that ingress.
- **Spreadsheet repository.** Split `spreadsheet-repository` into persistence (DDL, bulk load, catalog) and guarded query execution. They still live in one repository.

## What I'd do next

The list is [docs/ROADMAP.md](docs/ROADMAP.md). That file is the only place later features are written down, including how each one plugs into the current seams.

This is a coding assignment. The production shape already here is strict types, Zod at the edges, request ids, structured logs, and vendor clients around Neon and the model.
