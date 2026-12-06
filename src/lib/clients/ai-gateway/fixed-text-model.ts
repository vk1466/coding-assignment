import type { LanguageModel } from "ai";

const EMPTY_USAGE = {
  inputTokens: {
    total: 0,
    noCache: 0,
    cacheRead: 0,
    cacheWrite: 0,
  },
  outputTokens: {
    total: 0,
    text: 0,
    reasoning: 0,
  },
};

const STOPPED = { unified: "stop" as const, raw: "stop" };

/** A local model that streams one fixed string. No network call. */
export function fixedTextModel(text: string): LanguageModel {
  return {
    specificationVersion: "v4",
    provider: "fixed",
    modelId: "fixed-text",
    supportedUrls: {},
    doGenerate() {
      return Promise.resolve({
        content: [{ type: "text", text }],
        finishReason: STOPPED,
        usage: EMPTY_USAGE,
        warnings: [],
      });
    },
    doStream() {
      return Promise.resolve({
        stream: new ReadableStream({
          start(controller) {
            controller.enqueue({ type: "stream-start", warnings: [] });
            controller.enqueue({ type: "text-start", id: "text" });
            controller.enqueue({ type: "text-delta", id: "text", delta: text });
            controller.enqueue({ type: "text-end", id: "text" });
            controller.enqueue({
              type: "finish",
              finishReason: STOPPED,
              usage: EMPTY_USAGE,
            });
            controller.close();
          },
        }),
      });
    },
  };
}
