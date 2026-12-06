import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  cookies: () =>
    Promise.resolve({
      get: () => undefined,
      set: () => undefined,
    }),
}));
vi.mock("@/lib/clients/neon", () => ({}));
vi.mock("@/features/workspace/workspace-factory", () => ({
  createWorkspaceAccess: () => ({
    resolveWorkspace: () =>
      Promise.reject(
        Object.assign(new Error('column "Order ID" does not exist'), {
          code: "42703",
        }),
      ),
    canAccess: () => Promise.resolve(false),
  }),
  getWorkspaceRepository: () => ({
    findById: () => Promise.reject(new Error("not used")),
  }),
}));

import { GET } from "@/app/api/workspace/bootstrap/route";
import { GENERIC_PUBLIC_ERROR } from "@/core/public-error";

describe("workspace bootstrap route", () => {
  beforeEach(() => {
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(console, "debug").mockImplementation(() => undefined);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  it("returns a generic body and requestId when the database throws", async () => {
    const response = await GET(
      new Request("https://example.com/api/workspace/bootstrap", {
        headers: { "x-request-id": "req-db" },
      }),
      undefined,
    );
    expect(response.status).toBe(500);
    const body = (await response.json()) as {
      error: string;
      requestId: string;
    };
    expect(body).toEqual({ error: GENERIC_PUBLIC_ERROR, requestId: "req-db" });
    expect(JSON.stringify(body)).not.toMatch(/Order ID|does not exist|42703/);
  });
});
