import { Experimental_DecisionMockModelV4 } from "ai/test";
import { describe, expect, it } from "vitest";

import { getAiGatewayClient } from "@/lib/clients/ai-gateway/ai-gateway-client";

describe("AiGatewayClient.decide", () => {
  it("returns answers from the decision mock model", async () => {
    const model = new Experimental_DecisionMockModelV4({
      provider: "typesafe",
      modelId: "jev",
      doDecide: () =>
        Promise.resolve({
          answers: { ok: { type: "boolean" as const, probability: 0.8 } },
          warnings: [],
          providerMetadata: {
            typesafe: { confidence: { intent: 0.64 } },
          },
        }),
    });

    const result = await getAiGatewayClient().decide({
      model,
      state: "hello",
      questions: {
        ok: { type: "boolean", instructions: "Is this fine?" },
      },
      requestId: "req-decide",
      maxRetries: 0,
    });

    expect(result.answers.ok).toEqual({ type: "boolean", probability: 0.8 });
  });
});

describe("AiGatewayClient.streamFixedText", () => {
  it("returns the fixed text without a provider call", async () => {
    const result = await getAiGatewayClient().streamFixedText({
      text: "Upload a CSV or Excel file first.",
      requestId: "req-fixed",
    });
    await expect(result.text).resolves.toBe(
      "Upload a CSV or Excel file first.",
    );
    await expect(result.toolResults).resolves.toEqual([]);
  });
});
