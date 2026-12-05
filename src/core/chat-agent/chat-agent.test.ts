import { describe, expect, it, vi } from "vitest";

import type {
  AiGatewayClient,
  ModelMessage,
  StreamTextResponse,
} from "@/lib/clients/ai-gateway";

import { createChatAgent } from "./chat-agent";
import { SYSTEM_PROMPT } from "./system-prompt";

function makeMockClient(): {
  client: AiGatewayClient;
  streamText: ReturnType<typeof vi.fn>;
} {
  const streamText = vi.fn(() =>
    Promise.resolve({} as unknown as StreamTextResponse),
  );
  return { client: { streamText }, streamText };
}

describe("ChatAgent", () => {
  it("builds tools for the request workspace and passes them to the AI client", async () => {
    const { client, streamText } = makeMockClient();
    const tools = {};
    const createTools = vi.fn(() => tools);
    const agent = createChatAgent({
      aiClient: client,
      systemPrompt: SYSTEM_PROMPT,
      createTools,
    });

    const messages: ModelMessage[] = [{ role: "user", content: "hello" }];
    const context = {
      requestId: "req-1",
      channel: "web" as const,
      workspaceId: "ws-1",
    };
    await agent.respond({ messages, context });

    expect(createTools).toHaveBeenCalledWith(context);
    expect(streamText).toHaveBeenCalledTimes(1);
    expect(streamText).toHaveBeenCalledWith({
      messages,
      instructions: SYSTEM_PROMPT,
      requestId: "req-1",
      tools,
    });
  });

  it("works for the teams channel without caring about the channel value", async () => {
    const { client, streamText } = makeMockClient();
    const agent = createChatAgent({
      aiClient: client,
      systemPrompt: "custom",
      createTools: () => ({}),
    });

    await agent.respond({
      messages: [{ role: "user", content: "hi" }],
      context: {
        requestId: "req-2",
        channel: "teams",
        workspaceId: "ws-2",
        userId: "u-1",
      },
    });

    const call = streamText.mock.calls[0]?.[0] as {
      instructions: string;
      requestId: string;
    };
    expect(call.instructions).toBe("custom");
    expect(call.requestId).toBe("req-2");
  });

  it("forwards an abort signal when the caller provides one", async () => {
    const { client, streamText } = makeMockClient();
    const agent = createChatAgent({
      aiClient: client,
      systemPrompt: SYSTEM_PROMPT,
    });
    const abortSignal = new AbortController().signal;

    await agent.respond({
      messages: [{ role: "user", content: "stop me" }],
      context: { requestId: "req-3", channel: "web", workspaceId: "ws-3" },
      abortSignal,
    });

    expect(streamText).toHaveBeenCalledWith({
      messages: [{ role: "user", content: "stop me" }],
      instructions: SYSTEM_PROMPT,
      requestId: "req-3",
      tools: undefined,
      abortSignal,
    });
  });
});
