# AGENTS.md

Chatbot on Vercel (web + Microsoft Teams): answer questions about an uploaded spreadsheet and send scheduled messages. Keep it simple; do not over-engineer.

## Stack (planned)

- Next.js (App Router) on Vercel, TypeScript, Tailwind, shadcn/ui
- Vercel AI SDK via AI Gateway
- Neon Postgres
- Vercel Workflow (schedules)
- Vercel Chat SDK (Teams)

## Architecture

Dependencies point **inward**. Core never imports channels or UI.

| Area     | Path                     | Role                                            |
| -------- | ------------------------ | ----------------------------------------------- |
| Core     | `src/core`               | Channel-agnostic domain logic                   |
| Features | `src/features/<feature>` | Feature modules + composition wiring            |
| Channels | `src/channels/<channel>` | Thin web / Teams adapters                       |
| Shared   | `src/lib`                | Infra (env, db, observability, etc.)            |
| UI       | `src/components`         | Presentational; shadcn stays in `components/ui` |

## Design rules

- **Single responsibility:** one reason to change per module. Prefer cohesion over tiny files; split when concerns mix or the file is hard to scan (~200–300 lines is a loose guide). Extract only when reused or clearly separate. No premature abstraction.
- **Interfaces:** TypeScript interface for anything swappable (storage, scheduler, notifier, metrics). Callers depend on the interface; wire implementations in one composition file per feature.
- **Naming:** intention-revealing. kebab-case files, PascalCase types/components, camelCase functions (verbs). No `utils.ts` / `helpers.ts` / `misc` dumping grounds (exception: shadcn `lib/utils.ts`). No abbreviations. Name files after what they hold (e.g. `spreadsheet-query-tool.ts`).
- **TypeScript:** strict; no `any` (`unknown` + narrowing). Zod at every external boundary (env, HTTP, LLM tools, file parsing). Explicit return types on exported functions.
- **Errors:** typed domain errors; never swallow; never leak internals. Safe user messages include a `requestId`.
- **Observability:** shared observability module only — no raw `console.log`. Structured logs with `requestId` / `traceId`.
- **React/Next:** Server Components by default; `"use client"` only when needed. Components are presentational; logic in hooks or server actions. Do not edit generated shadcn files in `components/ui`.
- **Testing:** Vitest; colocated `*.test.ts`. Test core logic and tools, not shadcn.
- **Git:** Conventional Commits; small focused commits; never commit secrets. `.env.example` documents every env var.
- **Done when:** `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build` all pass.
- **Bridge:** tasks arrive via assignment-bridge MCP. For business-logic decisions, submit a question with options — do not guess.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
