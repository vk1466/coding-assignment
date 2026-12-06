import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GENERIC_PUBLIC_ERROR } from "@/core/public-error";
import { withObservability } from "@/lib/observability/with-observability";

describe("withObservability", () => {
  beforeEach(() => {
    vi.spyOn(console, "info").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(console, "debug").mockImplementation(() => undefined);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns a 500 JSON with requestId and sets x-request-id on throw", async () => {
    const handler = withObservability("test", () => {
      throw new Error("boom");
    });
    const res = await handler(
      new Request("https://example.com/api/test", {
        method: "GET",
        headers: { "x-request-id": "req-abc" },
      }),
      undefined,
    );
    expect(res.status).toBe(500);
    expect(res.headers.get("x-request-id")).toBe("req-abc");
    const body = (await res.json()) as { error: string; requestId: string };
    expect(body).toEqual({
      error: GENERIC_PUBLIC_ERROR,
      requestId: "req-abc",
    });
    expect(body.error).not.toContain("boom");
  });

  it("generates a requestId when the header is missing and echoes it back", async () => {
    const handler = withObservability("ok", () =>
      Response.json({ ok: true }, { status: 200 }),
    );
    const res = await handler(
      new Request("https://example.com/api/ok"),
      undefined,
    );
    expect(res.status).toBe(200);
    const requestId = res.headers.get("x-request-id");
    expect(requestId).toBeTruthy();
    expect(requestId).toMatch(/^[0-9a-f-]{20,}$/);
  });
});
