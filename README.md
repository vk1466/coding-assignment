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

## Chat

`POST /api/chat` validates the body, calls the core `ChatAgent` with channel `"web"`, and returns a UI message stream. The page uses `useChat` against that route.

Messages live in client state only. Persistence (and the spreadsheet and scheduler tools) is a later step.

## Production upgrade path

This is a coding assignment. The shape we would keep in production is already here: strict types, Zod at the HTTP and env boundaries, request IDs on errors, structured logs, metrics, traces, and a vendor client around the model. What we are not building unless a task asks: retries and queues, multi-region, auth/RBAC, and exhaustive end-to-end tests. Chat history would move to Neon; scheduled sends would move to Vercel Workflow.

## Scripts

`pnpm dev`, `pnpm check` (lint, typecheck, test), `pnpm build`.
