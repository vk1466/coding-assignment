# AGENTS.md

Chatbot on Vercel (web + Microsoft Teams): answer questions about an uploaded spreadsheet and send scheduled messages. Keep it simple; do not over-engineer.

## Keep it lean / extensible

Build the simplest thing that works end to end. Put an interface only at real seams likely to change — data access, channels (web and Teams), the scheduler, workspace access/auth, the AI model, and file parsing — so a new feature plugs in without a rewrite. No speculative abstractions, generic base classes, or extra config.

## Scope

This is a **coding assignment**, not a production system. Keep the **core production practices** that show how we would build this for real — strict types, Zod validation at external boundaries, typed error handling with request IDs, observability (structured logs + metrics + tracing), unit tests for core logic, and clean folder structure with inward dependencies. **Skip production-only extras** unless a task asks: complex retry policies/queues, multi-region, full auth/RBAC, exhaustive E2E test matrices, and heavy abstractions. When in doubt pick the simpler option and note the production upgrade path in the README.

## Stack (planned)

- Next.js (App Router) on Vercel, TypeScript, Tailwind, shadcn/ui
- Vercel AI SDK via AI Gateway
- Neon Postgres
- Vercel Workflow (schedules)
- Vercel Chat SDK (Teams)

## Architecture

Dependencies point **inward**. Core never imports channels, features' internals, or UI.

```text
src/
  app/                         # Next.js routes (thin)
  core/                        # channel-agnostic domain logic
  features/
    workspace/
    chat/
    spreadsheet/
    scheduler/
    web/                       # web channel feature
    teams/                     # Teams channel feature
  lib/
    clients/
      ai-gateway/
      neon/
      teams/
      workflow/
    observability/
  components/
    ui/                        # shadcn only — do not edit by hand
```

| Area     | Path                       | Role                                 |
| -------- | -------------------------- | ------------------------------------ |
| Core     | `src/core`                 | Shared domain logic                  |
| Features | `src/features/<feature>`   | Self-contained feature modules       |
| Clients  | `src/lib/clients/<vendor>` | Vendor SDK wrappers (lazy singleton) |
| Shared   | `src/lib`                  | Env, observability, other infra      |
| UI       | `src/components`           | Presentational; shadcn in `ui/`      |

## Data layer

All database access goes through a repository in the owning feature at `src/features/<feature>/data/<name>-repository.ts` (for example `WorkspaceRepository`, `SpreadsheetRepository`). Each repository is a small interface plus a Drizzle implementation. Routes, services, tools, and UI depend on the interface, never on Drizzle, the db client, or SQL. Raw SQL — including sheet data and the future read-only query — lives in repository methods. Methods return domain types and scope by `workspaceId`. Wire the Drizzle implementation in one small factory per feature so tests can pass an in-memory fake.

## Design rules

- **Folder structure:** every folder has one purpose; files live where a new reader would look first. Keep the tree above predictable as features land.
- **Feature modules:** each feature (`workspace`, `chat`, `spreadsheet`, `scheduler`, `web`, `teams`) owns its components, hooks, server actions, services, types, and tests under `src/features/<feature>/`. Expose a small public API via `index.ts`; other code imports only from that index, never deep paths. Features do not import each other's internals — shared needs go to `src/core` or `src/lib`. Adding or removing a feature should barely touch anything outside its folder.
- **External / 3rd-party calls:** every external call (AI Gateway/LLM, Neon, Vercel Workflow, Teams/Bot Framework, any HTTP API) goes through a dedicated client in `src/lib/clients/<vendor>/` (e.g. `src/lib/clients/neon/neon-client.ts`). One shared lazy-singleton instance per vendor. Never create ad-hoc clients or call vendor SDKs/`fetch` from features, routes, or components. Keep vendor setup, env/config, request/response types, error mapping, retries/timeouts, and logging together in that folder. Features depend on the client (or an interface it implements), never on the vendor SDK directly.
- **Single responsibility:** one reason to change per module. Prefer cohesion over tiny files; split when concerns mix or the file is hard to scan (~200–300 lines is a loose guide). Extract only when reused or clearly separate. No premature abstraction.
- **Interfaces:** TypeScript interface only at the seams in Keep it lean. Callers depend on the interface; wire the implementation in one factory per feature.
- **Naming:** intention-revealing. kebab-case files, PascalCase types/components, camelCase functions (verbs). No `utils.ts` / `helpers.ts` / `misc` dumping grounds (exception: shadcn `lib/utils.ts`). No abbreviations. Name files after what they hold (e.g. `spreadsheet-query-tool.ts`).
- **TypeScript:** strict; no `any` (`unknown` + narrowing). Zod at every external boundary (env, HTTP, LLM tools, file parsing). Explicit return types on exported functions.
- **Errors:** typed domain errors; never swallow; never leak internals. Safe user messages include a `requestId`.
- **Observability:** shared observability module only — no raw `console.log`. Structured logs with `requestId` / `traceId`.
- **React/Next:** Server Components by default; `"use client"` only when needed. Components are presentational; logic in hooks or server actions. Do not edit generated shadcn files in `components/ui`.
- **Testing:** Vitest; tests live under `test/` mirroring `src/` (not colocated next to implementation). Test core logic and tools, not shadcn.
- **Git:** Conventional Commits; small focused commits; never commit secrets. `.env.example` documents every env var.
- **Dev speed (definition of done):** while working, run only targeted tests and lint. Run full `pnpm check` and `pnpm build` once at the end of the task. Deploy once per phase and leave the rest to CI. Do not add new validation tooling.
- **Bridge:** tasks arrive via assignment-bridge MCP. For business-logic decisions, submit a question with options — do not guess.

## Agent workflow

The Cursor loop chat is a thin **orchestrator** and never reads code, edits files, runs builds, or explores the repo itself. Every task is delegated to a fresh **subagent** that follows this file, runs `pnpm check` and `pnpm build`, commits with Conventional Commits, pushes, and returns only a short summary (commit SHAs, files changed, how to test, open questions). The orchestrator forwards that summary to `assignment_submit_result` and picks up the next task. See `.cursor/rules/assignment-bridge.mdc` for the bridge contract.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
