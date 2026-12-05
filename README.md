# coding-assignment

Chatbot on Vercel. The web UI at `/` streams answers from a channel-agnostic chat agent. Spreadsheet questions and scheduled messages are described in the system prompt; those tools are not wired up yet.

## Stack

Next.js (App Router) on Vercel, TypeScript, Tailwind, shadcn/ui, Vercel AI SDK via AI Gateway.

## Local development

```bash
pnpm install
vercel env pull   # writes VERCEL_OIDC_TOKEN for AI Gateway
pnpm dev
```

AI Gateway auth, in order:

1. **Vercel (preview and production):** OIDC. `VERCEL_OIDC_TOKEN` is injected; no API key is required.
2. **Local:** `vercel env pull` puts that same token in `.env.local`.
3. **API key:** set `AI_GATEWAY_API_KEY`. A non-empty key is used instead of OIDC.

`AI_MODEL` defaults to `openai/gpt-5-mini` (a fast, cheap OpenAI mini model the AI Gateway free tier can call). `openai/gpt-5.4-mini` is newer but needs purchased Gateway credits. Override `AI_MODEL` with any `provider/model` id from the gateway model list.

Every variable is documented in `.env.example`.

## Workspaces

There is no login yet. The first visit creates an anonymous workspace id (nanoid, 21 characters) and stores it in an httpOnly cookie. Spreadsheets belong to that workspace. Later, chats and schedules will too.

**Copy share link** copies `/w/<workspaceId>`. Opening that URL sets the cookie to that workspace (you join it) and redirects home. You can also paste a workspace id to switch. Possession of the link is access, for now.

Every access decision goes through `WorkspaceAccess`:

- `resolveWorkspace(request)` returns the workspace for this request.
- `canAccess(workspaceId, actor)` checks whether an actor may use it.

`actor` is `{ kind: "anonymous" } | { kind: "user", userId }`. The current implementation is `LinkBasedWorkspaceAccess`.

Planned later, without changing callers:

- (A) one shared workspace for everyone
- (B) Microsoft login with members and roles

Membership tables are not built yet. A new `WorkspaceAccess` implementation replaces the link-based one when that lands.

## Spreadsheets

Upload a CSV or XLSX (every tab) from the panel next to the chat. Files are limited to 10 MB, 50,000 rows per sheet, and 100 columns. Column types (integer, numeric, boolean, date, timestamp, text) are inferred from the values. Each sheet is stored as its own typed table in the Postgres schema `sheet_data`, so a later phase can run read-only SQL on it. Metadata (workspace, file, sheet, column names) is in Drizzle tables.

Sample files for the demo and tests: `samples/sales.csv`, `samples/multi-tab.xlsx`.

## Database

Neon Postgres is connected through the Vercel marketplace integration. `DATABASE_URL` (pooled) is what the app uses. Migrations use `DATABASE_URL_UNPOOLED`.

```bash
vercel env pull
pnpm db:migrate
```

`pnpm db:generate` writes SQL from `src/lib/clients/neon/schema.ts` after a schema change. Per-sheet data tables are created at upload time, not by drizzle-kit.

## Chat

`POST /api/chat` validates the body, calls the core `ChatAgent` with channel `"web"`, and returns a UI message stream. The page uses `useChat` against that route.

Messages live in client state only. Asking questions about an uploaded sheet, and scheduling messages, are later steps.

## Production upgrade path

This is a coding assignment. The shape we would keep in production is already here: strict types, Zod at the HTTP and env boundaries, request IDs on errors, structured logs, metrics, traces, and vendor clients around Neon and the model. What we are not building unless a task asks: retries and queues, multi-region, full auth/RBAC, and exhaustive end-to-end tests. Workspace membership replaces `LinkBasedWorkspaceAccess` when Microsoft login arrives. Chat history would move to Neon; scheduled sends would move to Vercel Workflow.

## Scripts

`pnpm dev`, `pnpm check` (lint, typecheck, test), `pnpm build`, `pnpm db:migrate`.
