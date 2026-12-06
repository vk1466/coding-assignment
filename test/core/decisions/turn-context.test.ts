import { describe, expect, it } from "vitest";

import { buildTurnSnapshot } from "@/core/decisions/turn-context";

describe("buildTurnSnapshot", () => {
  it("keeps the latest user message and the three turns before it", () => {
    const messages = [
      { role: "user" as const, content: "one" },
      { role: "assistant" as const, content: "two" },
      { role: "user" as const, content: "three" },
      { role: "assistant" as const, content: "four" },
      { role: "user" as const, content: "five" },
      { role: "assistant" as const, content: "six" },
      { role: "user" as const, content: "seven" },
      { role: "user" as const, content: "  latest   sales  " },
    ];
    const snapshot = buildTurnSnapshot(messages);
    expect(snapshot.latestUserMessage).toBe("latest sales");
    expect(snapshot.recentTurns.map((turn) => turn.text)).toEqual([
      "two",
      "three",
      "four",
      "five",
      "six",
      "seven",
    ]);
  });

  it("reads text parts from UI messages", () => {
    const snapshot = buildTurnSnapshot([
      {
        role: "user",
        parts: [
          { type: "text", text: "hello" },
          { type: "text", text: " there" },
        ],
      },
    ]);
    expect(snapshot.latestUserMessage).toBe("hello there");
    expect(snapshot.recentTurns).toEqual([]);
  });
});
