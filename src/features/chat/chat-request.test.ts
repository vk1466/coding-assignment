import { describe, expect, it } from "vitest";

import { parseChatRequestBody } from "./chat-request";

describe("parseChatRequestBody", () => {
  it("accepts a user text message and ignores extra transport fields", () => {
    const result = parseChatRequestBody({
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
    }
  });

  it("rejects an empty message list", () => {
    expect(parseChatRequestBody({ messages: [] }).ok).toBe(false);
  });

  it("rejects a message without parts", () => {
    expect(
      parseChatRequestBody({
        messages: [{ id: "m-1", role: "user" }],
      }).ok,
    ).toBe(false);
  });
});
