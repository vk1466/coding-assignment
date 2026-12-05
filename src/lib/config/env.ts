import { z } from "zod";

const LogLevelSchema = z.enum(["debug", "info", "warn", "error"]);
const NodeEnvSchema = z.enum(["development", "test", "production"]);
const VercelEnvSchema = z.enum(["development", "preview", "production"]);

const EnvSchema = z.object({
  APP_NAME: z.string().min(1).default("bubblegum-chatbot"),
  LOG_LEVEL: LogLevelSchema.default("info"),
  NODE_ENV: NodeEnvSchema.default("development"),
  VERCEL_ENV: VercelEnvSchema.optional(),
  VERCEL_GIT_COMMIT_SHA: z.string().min(1).optional(),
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
