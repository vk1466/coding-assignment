import { experimental_decide, type Experimental_DecisionState } from "ai";
import { Experimental_DecisionMockModelV4 } from "ai/test";
import { describe, expect, it, vi } from "vitest";

import { ModelDecisionMaker } from "@/core/decisions/model-decision-maker";
import type { DecisionInput, DecisionSheet } from "@/core/decisions/types";
import type { AiGatewayClient } from "@/lib/clients/ai-gateway";

const OPTIONS = [
  "spreadsheet_question",
  "schedule_message",
  "manage_schedules",
  "unsupported",
  "small_talk_or_help",
  "unclear",
] as const;

const sheets: DecisionSheet[] = [
  {
    sheetName: "sales",
    rowCount: 4,
    columns: [
      { name: "Region", type: "text" },
      { name: "Amount", type: "numeric" },
    ],
  },
];

const input: DecisionInput = {
  requestId: "req-jev",
  workspaceId: "ws-1",
  latestUserMessage: "total sales by region",
  recentTurns: [{ role: "user", text: "earlier" }],
};

function probabilities(choice: string, top: number): Record<string, number> {
  const rest = (1 - top) / (OPTIONS.length - 1);
  return Object.fromEntries(
    OPTIONS.map((option) => [option, option === choice ? top : rest]),
  );
}

function mockClient(script: {
  choice: string;
  confidence?: number;
  choiceProbability?: number;
  answerable: number;
  dataPrompt: number;
  metadata?: boolean;
}): { client: Pick<AiGatewayClient, "decide">; calls: unknown[] } {
  const calls: unknown[] = [];
  const model = new Experimental_DecisionMockModelV4({
    provider: "typesafe",
    modelId: "jev",
    doDecide: () =>
      Promise.resolve({
        answers: {
          intent: {
            type: "choice" as const,
            choice: script.choice,
            probabilities: probabilities(
              script.choice,
              script.choiceProbability ?? 0.9,
            ),
          },
          answerable: {
            type: "boolean" as const,
            probability: script.answerable,
          },
          dataPrompt: {
            type: "boolean" as const,
            probability: script.dataPrompt,
          },
        },
        warnings: [],
        ...(script.metadata === false
          ? {}
          : {
              providerMetadata: {
                typesafe: {
                  confidence: { intent: script.confidence ?? 0.92 },
                },
              },
            }),
      }),
  });
  const client = {
    decide: (options: Parameters<AiGatewayClient["decide"]>[0]) => {
      calls.push(options);
      return experimental_decide({
        model,
        state: options.state as Experimental_DecisionState,
        questions: options.questions,
        ...(options.abortSignal ? { abortSignal: options.abortSignal } : {}),
        ...(options.maxRetries !== undefined
          ? { maxRetries: options.maxRetries }
          : {}),
      });
    },
  };
  return { client: client as Pick<AiGatewayClient, "decide">, calls };
}

describe("ModelDecisionMaker", () => {
  it("uses typesafe confidence and answers both questions in one call", async () => {
    const { client, calls } = mockClient({
      choice: "spreadsheet_question",
      confidence: 0.92,
      answerable: 0.91,
      dataPrompt: 0.2,
    });
    const maker = new ModelDecisionMaker(client, () => Promise.resolve(sheets));
    const intent = await maker.routeIntent(input);
    const answerability = await maker.checkAnswerable(input);

    expect(calls).toHaveLength(1);
    const state = (calls[0] as { state: { sheets: DecisionSheet[] } }).state;
    expect(state.sheets[0]?.columns[0]).toEqual({
      name: "Region",
      type: "text",
    });
    expect(JSON.stringify(state)).not.toContain("sqlName");
    expect(intent).toMatchObject({
      passThrough: false,
      intent: "spreadsheet_question",
      confidence: 0.92,
    });
    expect(answerability).toEqual({
      applies: true,
      status: "ready",
      probability: 0.91,
    });
  });

  it("trusts typesafe confidence over a peaked choice probability", async () => {
    const { client } = mockClient({
      choice: "spreadsheet_question",
      confidence: 0.2,
      choiceProbability: 0.9,
      answerable: 0.9,
      dataPrompt: 0.1,
    });
    const maker = new ModelDecisionMaker(client, () => Promise.resolve(sheets));
    const intent = await maker.routeIntent(input);
    expect(intent.intent).toBe("unclear");
    expect(intent.confidence).toBe(0.2);
  });

  it("falls back to the selected probability when confidence metadata is absent", async () => {
    const { client } = mockClient({
      choice: "spreadsheet_question",
      choiceProbability: 0.4,
      answerable: 0.9,
      dataPrompt: 0.1,
      metadata: false,
    });
    const maker = new ModelDecisionMaker(client, () => Promise.resolve(sheets));
    const intent = await maker.routeIntent(input);
    expect(intent.intent).toBe("unclear");
    expect(intent.confidence).toBeCloseTo(0.4);
  });

  it("routes unsupported and unanswerable turns", async () => {
    const unsupported = mockClient({
      choice: "unsupported",
      confidence: 0.88,
      answerable: 0.1,
      dataPrompt: 0.1,
    });
    const unsupportedMaker = new ModelDecisionMaker(unsupported.client, () =>
      Promise.resolve(sheets),
    );
    expect((await unsupportedMaker.routeIntent(input)).intent).toBe(
      "unsupported",
    );

    const missing = mockClient({
      choice: "spreadsheet_question",
      confidence: 0.8,
      answerable: 0.1,
      dataPrompt: 0.9,
    });
    const missingMaker = new ModelDecisionMaker(missing.client, () =>
      Promise.resolve(sheets),
    );
    expect(await missingMaker.checkAnswerable(input)).toEqual({
      applies: true,
      status: "missing",
      probability: 0.1,
    });
  });

  it("applies answerability to a scheduled data prompt and skips a plain reminder", async () => {
    const reminder = mockClient({
      choice: "schedule_message",
      confidence: 0.9,
      answerable: 0.1,
      dataPrompt: 0.2,
    });
    const reminderMaker = new ModelDecisionMaker(reminder.client, () =>
      Promise.resolve(sheets),
    );
    expect((await reminderMaker.checkAnswerable(input)).applies).toBe(false);

    const prompt = mockClient({
      choice: "schedule_message",
      confidence: 0.9,
      answerable: 0.5,
      dataPrompt: 0.8,
    });
    const promptMaker = new ModelDecisionMaker(prompt.client, () =>
      Promise.resolve(sheets),
    );
    expect(await promptMaker.checkAnswerable(input)).toEqual({
      applies: true,
      status: "assume",
      probability: 0.5,
    });
  });

  it("lets a Jev failure reject so the chat agent can pass through", async () => {
    const maker = new ModelDecisionMaker(
      { decide: vi.fn(() => Promise.reject(new Error("jev down"))) },
      () => Promise.resolve(sheets),
    );
    await expect(maker.routeIntent(input)).rejects.toThrow("jev down");
  });
});
