import { z } from "zod";

const LogLevelSchema = z.enum(["debug", "info", "warn", "error"]);
const NodeEnvSchema = z.enum(["development", "test", "production"]);
const VercelEnvSchema = z.enum(["development", "preview", "production"]);

/** Blank env values count as unset. Vercel sometimes writes an empty SHA locally. */
const optionalText = z.preprocess(
  (value) =>
    typeof value === "string" && value.trim() === "" ? undefined : value,
  z.string().min(1).optional(),
);

/**
 * Fast, cheap OpenAI mini model on the AI Gateway list that the free tier
 * can call. `openai/gpt-5.4-mini` is newer but plan-restricted without
 * purchased Gateway credits.
 */
export const DEFAULT_AI_MODEL = "openai/gpt-5-mini";

const EnvSchema = z.object({
  APP_NAME: z.string().min(1).default("bubblegum-chatbot"),
  LOG_LEVEL: LogLevelSchema.default("info"),
  NODE_ENV: NodeEnvSchema.default("development"),
  VERCEL_ENV: VercelEnvSchema.optional(),
  VERCEL_GIT_COMMIT_SHA: optionalText,

  // AI Gateway. Auth is either a pulled OIDC token (VERCEL_OIDC_TOKEN, set
  // automatically on Vercel or via `vercel env pull` locally) OR an explicit
  // API key. The provider picks a non-empty API key first, then OIDC.
  // Default is a fast, cheap OpenAI mini model the free tier can call.
  AI_MODEL: z.string().min(1).default(DEFAULT_AI_MODEL),
  AI_GATEWAY_API_KEY: optionalText,
  VERCEL_OIDC_TOKEN: optionalText,

  // Jev on the AI Gateway. One decision call before each chat turn.
  // Off, or a timeout/error, keeps the previous ungated chat behavior.
  DECISION_MODEL: z.string().min(1).default("typesafe-ai/jev"),
  DECISIONS_ENABLED: z.preprocess(
    (value) => (value === undefined || value === "" ? true : value),
    z.union([z.boolean(), z.stringbool()]),
  ),

  // Neon Postgres. Pooled URL for the app. Direct URL for drizzle-kit
  // migrations. Both are injected by the Vercel Neon integration.
  DATABASE_URL: optionalText,
  DATABASE_URL_UNPOOLED: optionalText,

  // Public origin of the web app. Teams replies link to it.
  APP_URL: z.url().default("https://coding-assignment-topaz.vercel.app"),

  // Single-tenant Teams bot. All three are required before the messaging
  // endpoint will accept Bot Framework JWTs. Missing values leave the web
  // app up; the Teams route then rejects requests.
  TEAMS_BOT_APP_ID: optionalText,
  TEAMS_BOT_TENANT_ID: optionalText,
  TEAMS_BOT_APP_PASSWORD: optionalText,
});

export type LogLevel = z.infer<typeof LogLevelSchema>;
export type Env = z.infer<typeof EnvSchema>;

function parseEnv(): Env {
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("\n");
    throw new Error(
      `Invalid environment configuration:\n${issues}\n\nSee .env.example for the required variables.`,
    );
  }
  return parsed.data;
}

export const env: Env = parseEnv();
