import { defineConfig } from "drizzle-kit";

// Generate does not connect. Migrate loads the real URL from .env.local.
const url =
  process.env.DATABASE_URL_UNPOOLED ??
  process.env.DATABASE_URL ??
  "postgres://user:pass@localhost:5432/db";

export default defineConfig({
  schema: "./src/lib/clients/neon/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url },
});
