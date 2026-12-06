import { describe, expect, it, vi } from "vitest";

import {
  createChatAgent,
  EMPTY_WORKSPACE_REPLY,
} from "@/core/chat-agent/chat-agent";
import { SYSTEM_PROMPT } from "@/core/chat-agent/system-prompt";
import type { AnswerabilityDecision, IntentDecision } from "@/core/decisions";
import type {
  AiGatewayClient,
  ModelMessage,
  StreamTextResponse,
  ToolSet,
} from "@/lib/clients/ai-gateway";

function makeMockClient(): {
  client: AiGatewayClient;
  streamText: ReturnType<typeof vi.fn>;
  streamFixedText: ReturnType<typeof vi.fn>;
} {
  const streamText = vi.fn(() =>
    Promise.resolve({} as unknown as StreamTextResponse),
  );
  const streamFixedText = vi.fn(() =>
    Promise.resolve({} as unknown as StreamTextResponse),
  );
  return {
    client: {
      streamText,
      streamFixedText,
      decide: vi.fn(),
    },
    streamText,
    streamFixedText,
  };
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

    expect(createTools).toHaveBeenCalledWith(context, "all");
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

describe("ChatAgent decision gate", () => {
  const context = {
    requestId: "req-d",
    channel: "web" as const,
    workspaceId: "ws-1",
  };
  const messages: ModelMessage[] = [
    { role: "user", content: "total sales by region" },
  ];
  const sheets = [
    {
      sheetName: "sales",
      rowCount: 4,
      columns: [
        { name: "Region", type: "text" },
        { name: "Amount", type: "numeric" },
      ],
    },
  ];

  function agentWith(
    intent: IntentDecision,
    answerability: AnswerabilityDecision,
  ) {
    const { client, streamText, streamFixedText } = makeMockClient();
    const routeIntent = vi.fn(() => Promise.resolve(intent));
    const checkAnswerable = vi.fn(() => Promise.resolve(answerability));
    const createTools = vi.fn(() => ({}));
    const agent = createChatAgent({
      aiClient: client,
      systemPrompt: "base",
      createTools,
      decisions: { routeIntent, checkAnswerable },
    });
    return {
      agent,
      streamText,
      streamFixedText,
      createTools,
      routeIntent,
      checkAnswerable,
    };
  }

  function routed(
    intent: IntentDecision["intent"],
    confidence: number,
  ): IntentDecision {
    return { passThrough: false, intent, confidence, sheets };
  }

  it("gives spreadsheet tools when confidence is high and the sheets can answer", async () => {
    const { agent, streamText, createTools } = agentWith(
      routed("spreadsheet_question", 0.92),
      {
        applies: true,
        status: "ready",
        probability: 0.91,
      },
    );
    const result = await agent.respond({ messages, context });
    expect(createTools).toHaveBeenCalledWith(context, ["spreadsheet"]);
    const call = streamText.mock.calls[0]?.[0] as { instructions: string };
    expect(call.instructions).toContain("base");
    expect(call.instructions).toContain(
      "Intent: spreadsheet question — answer with the spreadsheet tools.",
    );
    expect(result.decision).toEqual({
      intent: "spreadsheet_question",
      label: "Spreadsheet question",
      confidence: 0.92,
    });
  });

  it("treats low confidence as unclear and gives the model no tools", async () => {
    const { agent, streamText, createTools } = agentWith(
      routed("unclear", 0.42),
      {
        applies: false,
      },
    );
    const result = await agent.respond({ messages, context });
    expect(createTools).toHaveBeenCalledWith(context, []);
    const call = streamText.mock.calls[0]?.[0] as { instructions: string };
    expect(call.instructions).toContain(
      "Intent: unclear — ask one short clarifying question",
    );
    expect(result.decision?.label).toBe("Unclear");
  });

  it("lets an unclear follow-up use history instead of asking again", async () => {
    const { agent, streamText, createTools } = agentWith(
      routed("unclear", 0.42),
      { applies: false },
    );
    await agent.respond({
      messages: [
        {
          role: "assistant",
          content: "Do you mean (A) all merchants or (B) only local?",
        },
        { role: "user", content: "Option B" },
      ],
      context,
    });
    expect(createTools).toHaveBeenCalledWith(context, "all");
    const call = streamText.mock.calls[0]?.[0] as { instructions: string };
    expect(call.instructions).toContain(
      "Do not ask them to paste the options again",
    );
    expect(call.instructions).not.toContain(
      "Intent: unclear — ask one short clarifying question",
    );
  });

  it("tells the model an unsupported request is not available yet", async () => {
    const { agent, streamText, createTools } = agentWith(
      routed("unsupported", 0.88),
      {
        applies: false,
      },
    );
    await agent.respond({ messages, context });
    expect(createTools).toHaveBeenCalledWith(context, []);
    const call = streamText.mock.calls[0]?.[0] as { instructions: string };
    expect(call.instructions).toContain(
      "Intent: unsupported — say in one or two sentences that this is not supported",
    );
    expect(call.instructions).toContain(
      "Do not offer a shorter or partial version",
    );
  });

  it("keeps spreadsheet tools when a measure looks missing", async () => {
    const { agent, streamText, createTools } = agentWith(
      routed("spreadsheet_question", 0.8),
      { applies: true, status: "missing", probability: 0.1 },
    );
    await agent.respond({ messages, context });
    expect(createTools).toHaveBeenCalledWith(context, ["spreadsheet"]);
    const call = streamText.mock.calls[0]?.[0] as { instructions: string };
    expect(call.instructions).toContain("do not invent a missing measure");
    expect(call.instructions).not.toContain("Do not query.");
    expect(call.instructions).toContain("Amount (numeric)");
    expect(call.instructions).toContain("Region (text)");
  });

  it("lets an uncertain question proceed and asks for assumptions", async () => {
    const { agent, streamText, createTools } = agentWith(
      routed("spreadsheet_question", 0.8),
      { applies: true, status: "assume", probability: 0.5 },
    );
    await agent.respond({ messages, context });
    expect(createTools).toHaveBeenCalledWith(context, ["spreadsheet"]);
    const call = streamText.mock.calls[0]?.[0] as { instructions: string };
    expect(call.instructions).toContain("state your assumptions");
  });

  it("falls through to every tool when the decision maker fails", async () => {
    const { client, streamText } = makeMockClient();
    const tools = {} as ToolSet;
    const createTools = vi.fn(() => tools);
    const agent = createChatAgent({
      aiClient: client,
      systemPrompt: "base",
      createTools,
      decisions: {
        routeIntent: () => Promise.reject(new Error("jev down")),
        checkAnswerable: () => Promise.resolve({ applies: false }),
      },
    });
    const result = await agent.respond({ messages, context });
    expect(createTools).toHaveBeenCalledWith(context, "all");
    expect(streamText).toHaveBeenCalledWith({
      messages,
      instructions: "base",
      requestId: "req-d",
      tools,
    });
    expect(result.decision).toBeNull();
  });

  it("answers an empty workspace without calling the model or a tool", async () => {
    const { client, streamText, streamFixedText } = makeMockClient();
    const createTools = vi.fn(() => ({}));
    const agent = createChatAgent({
      aiClient: client,
      systemPrompt: "base",
      createTools,
      decisions: {
        routeIntent: () =>
          Promise.resolve({
            passThrough: false,
            intent: "unclear",
            confidence: 0.35,
            sheets: [],
          }),
        checkAnswerable: () => Promise.resolve({ applies: false }),
      },
    });
    const result = await agent.respond({ messages, context });
    expect(streamText).not.toHaveBeenCalled();
    expect(createTools).not.toHaveBeenCalled();
    expect(streamFixedText).toHaveBeenCalledWith({
      text: EMPTY_WORKSPACE_REPLY,
      requestId: context.requestId,
    });
    expect(EMPTY_WORKSPACE_REPLY).toMatch(/upload a csv/i);
    expect(result.decision?.intent).toBe("unclear");
  });

  it("still asks a data question when the workspace has sheets", async () => {
    const { agent, streamText, streamFixedText } = agentWith(
      routed("unclear", 0.35),
      { applies: false },
    );
    await agent.respond({ messages, context });
    expect(streamFixedText).not.toHaveBeenCalled();
    expect(streamText).toHaveBeenCalled();
  });

  it("does not gate a scheduled prompt run", async () => {
    const { agent, streamText, routeIntent } = agentWith(
      routed("spreadsheet_question", 0.9),
      { applies: false },
    );
    await agent.respond({
      messages,
      context: { ...context, source: "schedule" },
    });
    expect(routeIntent).not.toHaveBeenCalled();
    const call = streamText.mock.calls[0]?.[0] as { instructions: string };
    expect(call.instructions).toBe("base");
  });
});
