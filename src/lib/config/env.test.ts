import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type * as EnvModuleNs from "./env";
import { DEFAULT_AI_MODEL } from "./env";

type EnvModule = typeof EnvModuleNs;

async function loadEnv(): Promise<EnvModule> {
  vi.resetModules();
  return await import("./env");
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
    const mod = await loadEnv();
    expect(mod.env.LOG_LEVEL).toBe("info");
    expect(mod.env.APP_NAME).toBe("bubblegum-chatbot");
    expect(mod.env.AI_MODEL).toBe(DEFAULT_AI_MODEL);
  });

  it("treats a blank commit sha as unset", async () => {
    process.env.VERCEL_GIT_COMMIT_SHA = "";
    const mod = await loadEnv();
    expect(mod.env.VERCEL_GIT_COMMIT_SHA).toBeUndefined();
  });
});
