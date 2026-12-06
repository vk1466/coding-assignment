import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type * as EnvModuleNs from "@/lib/config/env";
import { DEFAULT_AI_MODEL } from "@/lib/config/env";

type EnvModule = typeof EnvModuleNs;

async function loadEnv(): Promise<EnvModule> {
  vi.resetModules();
  return await import("@/lib/config/env");
}

describe("env schema", () => {
  const original = process.env;

  beforeEach(() => {
    process.env = { ...original };
  });

  afterEach(() => {
    process.env = original;
  });

  it("rejects invalid LOG_LEVEL", async () => {
    process.env.LOG_LEVEL = "chatty";
    await expect(loadEnv()).rejects.toThrow(/LOG_LEVEL/);
  });

  it("accepts defaults when optional vars are missing", async () => {
    delete process.env.LOG_LEVEL;
    delete process.env.APP_NAME;
    delete process.env.VERCEL_ENV;
    delete process.env.VERCEL_GIT_COMMIT_SHA;
    delete process.env.AI_MODEL;
    delete process.env.DECISIONS_ENABLED;
    delete process.env.DECISION_MODEL;
    const mod = await loadEnv();
    expect(mod.env.LOG_LEVEL).toBe("info");
    expect(mod.env.APP_NAME).toBe("bubblegum-chatbot");
    expect(mod.env.AI_MODEL).toBe(DEFAULT_AI_MODEL);
    expect(mod.env.DECISIONS_ENABLED).toBe(true);
    expect(mod.env.DECISION_MODEL).toBe("typesafe-ai/jev");
  });

  it("turns DECISIONS_ENABLED off only for an explicit false", async () => {
    process.env.DECISIONS_ENABLED = "false";
    const disabled = await loadEnv();
    expect(disabled.env.DECISIONS_ENABLED).toBe(false);

    process.env.DECISIONS_ENABLED = "";
    const blank = await loadEnv();
    expect(blank.env.DECISIONS_ENABLED).toBe(true);
  });

  it("treats a blank commit sha as unset", async () => {
    process.env.VERCEL_GIT_COMMIT_SHA = "";
    const mod = await loadEnv();
    expect(mod.env.VERCEL_GIT_COMMIT_SHA).toBeUndefined();
  });
});
