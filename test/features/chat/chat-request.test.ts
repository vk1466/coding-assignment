import { describe, expect, it } from "vitest";

import { parseChatRequestBody } from "@/features/chat/chat-request";

describe("parseChatRequestBody", () => {
  it("accepts a user text message and ignores extra transport fields", async () => {
    const result = await parseChatRequestBody({
      id: "chat-1",
      trigger: "submit-message",
      messages: [
        { id: "m-1", role: "user", parts: [{ type: "text", text: "hello" }] },
      ],
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.messages).toHaveLength(1);
      expect(result.messages[0]?.role).toBe("user");
      expect(result.userText).toBe("hello");
      expect(result.regenerate).toBe(false);
      expect(result.timeZone).toBeUndefined();
    }
  });

  it("marks a regenerate request and keeps the latest user text", async () => {
    const result = await parseChatRequestBody({
      trigger: "regenerate-message",
      messages: [
        { id: "m-1", role: "user", parts: [{ type: "text", text: "totals" }] },
        {
          id: "m-2",
          role: "assistant",
          parts: [{ type: "text", text: "old" }],
        },
        {
          id: "m-3",
          role: "user",
          parts: [{ type: "text", text: " totals " }],
        },
      ],
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.regenerate).toBe(true);
      expect(result.userText).toBe("totals");
    }
  });

  it("keeps an IANA timezone sent with the chat request", async () => {
    const result = await parseChatRequestBody({
      messages: [
        { id: "m-1", role: "user", parts: [{ type: "text", text: "hello" }] },
      ],
      timeZone: "America/Los_Angeles",
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.timeZone).toBe("America/Los_Angeles");
  });

  it("rejects an empty message list", async () => {
    expect((await parseChatRequestBody({ messages: [] })).ok).toBe(false);
  });

  it("rejects a message without parts", async () => {
    const result = await parseChatRequestBody({
      messages: [{ id: "m-1", role: "user" }],
    });
    expect(result.ok).toBe(false);
  });

  it("rejects malformed parts", async () => {
    const result = await parseChatRequestBody({
      messages: [
        { id: "m-1", role: "user", parts: [{ type: "text", text: 42 }] },
      ],
    });
    expect(result.ok).toBe(false);
  });
});
