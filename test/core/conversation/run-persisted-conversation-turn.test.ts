import { describe, expect, it, vi } from "vitest";

import {
  type ConversationHistoryPort,
  runPersistedConversationTurn,
} from "@/core/conversation";
import type { StreamTextResponse } from "@/lib/clients/ai-gateway";

class FakeHistory implements ConversationHistoryPort {
  readonly appended: {
    role: "user" | "assistant";
    content: string;
  }[] = [];

  constructor(
    private readonly prior: { role: "user" | "assistant"; content: string }[],
  ) {}

  listRecent(): Promise<{ role: "user" | "assistant"; content: string }[]> {
    return Promise.resolve(this.prior);
  }

  append(message: {
    role: "user" | "assistant";
    content: string;
  }): Promise<void> {
    this.appended.push({ role: message.role, content: message.content });
    return Promise.resolve();
  }
}

function stream(input: {
  text: string;
  toolResults?: readonly { toolName: string; output?: unknown }[];
}): StreamTextResponse {
  return {
    text: Promise.resolve(input.text),
    toolResults: Promise.resolve(input.toolResults ?? []),
  } as unknown as StreamTextResponse;
}

describe("runPersistedConversationTurn", () => {
  it("passes stored history plus the new user message and stores the tool note", async () => {
    const history = new FakeHistory([
      { role: "user", content: "list merchants" },
      { role: "assistant", content: "Do you mean (A) all or (B) local?" },
    ]);
    const respond = vi.fn(() =>
      Promise.resolve({
        stream: stream({
          text: "Here are the merchants.",
          toolResults: [
            { toolName: "listSheets", output: { spreadsheets: [{}] } },
            { toolName: "querySheets", output: { rows: [["Cafe"]] } },
          ],
        }),
        decision: null,
      }),
    );

    const turn = await runPersistedConversationTurn({
      history,
      channel: "web",
      conversationId: "ws-1",
      userText: "Option B",
      summarizeOutput: (output) => {
        if (
          typeof output === "object" &&
          output !== null &&
          "rows" in output &&
          Array.isArray(output.rows)
        ) {
          return `${String(output.rows.length)} rows`;
        }
        if (
          typeof output === "object" &&
          output !== null &&
          "spreadsheets" in output &&
          Array.isArray(output.spreadsheets)
        ) {
          return `${String(output.spreadsheets.length)} files`;
        }
        return "";
      },
      respond,
    });

    await expect(turn.stored).resolves.toBe("Here are the merchants.");
    expect(respond).toHaveBeenCalledWith([
      { role: "user", content: "list merchants" },
      { role: "assistant", content: "Do you mean (A) all or (B) local?" },
      { role: "user", content: "Option B" },
    ]);
    expect(history.appended.map((message) => message.role)).toEqual([
      "user",
      "assistant",
    ]);
    expect(history.appended[1]?.content).toContain("Here are the merchants.");
    expect(history.appended[1]?.content).toContain(
      "Tools: listSheets (1 files); querySheets (1 rows)",
    );
  });

  it("stores the fallback when the model returns an empty reply", async () => {
    const history = new FakeHistory([]);
    const turn = await runPersistedConversationTurn({
      history,
      channel: "teams",
      conversationId: "conv-2",
      userText: "hello",
      fallbackText: "Something went wrong. Request id: req-teams",
      summarizeOutput: () => "",
      respond: () =>
        Promise.resolve({
          stream: stream({ text: "  " }),
          decision: null,
        }),
    });

    await expect(turn.stored).resolves.toBe(
      "Something went wrong. Request id: req-teams",
    );
    expect(history.appended[1]?.content).toBe(
      "Something went wrong. Request id: req-teams",
    );
  });

  it("does not store the user turn again when regenerating", async () => {
    const history = new FakeHistory([
      { role: "user", content: "total sales" },
      { role: "assistant", content: "10" },
    ]);
    const respond = vi.fn(() =>
      Promise.resolve({
        stream: stream({ text: "12" }),
        decision: null,
      }),
    );

    const turn = await runPersistedConversationTurn({
      history,
      channel: "web",
      conversationId: "ws-1",
      userText: "total sales",
      regenerate: true,
      summarizeOutput: () => "",
      respond,
    });

    await turn.stored;
    expect(respond).toHaveBeenCalledWith([
      { role: "user", content: "total sales" },
    ]);
    expect(history.appended.map((message) => message.role)).toEqual([
      "assistant",
    ]);
    expect(history.appended[0]?.content).toBe("12");
  });
});
