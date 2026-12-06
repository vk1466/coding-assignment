import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { ChatAgent } from "@/core/chat-agent";
import type {
  AppendConversationMessage,
  ConversationHistoryRepository,
  ConversationMessage,
} from "@/features/conversation";
import { answerTeamsTurn } from "@/features/teams/answer-teams-turn";
import type { StreamTextResponse } from "@/lib/clients/ai-gateway";

const context = {
  requestId: "req-teams",
  channel: "teams" as const,
  workspaceId: "ws-1",
};

class FakeHistory implements ConversationHistoryRepository {
  readonly appended: AppendConversationMessage[] = [];

  constructor(private readonly prior: ConversationMessage[]) {}

  listRecent(): Promise<ConversationMessage[]> {
    return Promise.resolve(this.prior);
  }

  append(message: AppendConversationMessage): Promise<void> {
    this.appended.push(message);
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

describe("answerTeamsTurn", () => {
  it("passes stored history plus the new user message to the agent", async () => {
    const prior: ConversationMessage[] = [
      {
        id: "m1",
        channel: "teams",
        conversationId: "conv-1",
        role: "user",
        content: "give me list of local merchants",
        createdAt: new Date("2026-12-05T20:00:00.000Z"),
      },
      {
        id: "m2",
        channel: "teams",
        conversationId: "conv-1",
        role: "assistant",
        content: "Do you mean (A) all merchants or (B) only local?",
        createdAt: new Date("2026-12-05T20:00:01.000Z"),
      },
    ];
    const history = new FakeHistory(prior);
    const respond = vi.fn<ChatAgent["respond"]>(() =>
      Promise.resolve({
        stream: stream({
          text: "No column marks merchants as local. Here are the merchants.",
          toolResults: [
            { toolName: "listSheets", output: { spreadsheets: [{}] } },
            {
              toolName: "querySheets",
              output: { rows: [["Cafe"], ["Market"]] },
            },
          ],
        }),
        decision: null,
      }),
    );

    const text = await answerTeamsTurn({
      conversationId: "conv-1",
      userText: "Option B",
      context,
      history,
      respond,
      fallbackText: "failed",
    });

    expect(text).toBe(
      "No column marks merchants as local. Here are the merchants.",
    );
    expect(text).not.toContain("Tools:");
    expect(respond).toHaveBeenCalledTimes(1);
    expect(respond.mock.calls[0]?.[0].messages).toEqual([
      { role: "user", content: "give me list of local merchants" },
      {
        role: "assistant",
        content: "Do you mean (A) all merchants or (B) only local?",
      },
      { role: "user", content: "Option B" },
    ]);
    expect(history.appended.map((message) => message.role)).toEqual([
      "user",
      "assistant",
    ]);
    expect(history.appended[0]?.content).toBe("Option B");
    expect(history.appended[1]?.content).toContain(
      "No column marks merchants as local.",
    );
    expect(history.appended[1]?.content).toContain(
      "Tools: listSheets (1 files); querySheets (2 rows)",
    );
  });

  it("stores the fallback when the model returns an empty reply", async () => {
    const history = new FakeHistory([]);
    const respond = vi.fn<ChatAgent["respond"]>(() =>
      Promise.resolve({
        stream: stream({ text: "  " }),
        decision: null,
      }),
    );

    const text = await answerTeamsTurn({
      conversationId: "conv-2",
      userText: "hello",
      context,
      history,
      respond,
      fallbackText: "Something went wrong. Request id: req-teams",
    });

    expect(text).toBe("Something went wrong. Request id: req-teams");
    expect(history.appended[1]?.content).toBe(text);
  });
});
