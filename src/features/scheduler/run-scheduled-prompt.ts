import "server-only";

import { type ChatChannel, getChatAgent } from "@/core/chat-agent";
import { redactUserVisibleText } from "@/core/public-error";
import type { StreamTextResponse } from "@/lib/clients/ai-gateway";

export interface ScheduledPromptRequest {
  workspaceId: string;
  prompt: string;
  timeZone: string;
  requestId: string;
  channel: ChatChannel;
}

export interface ScheduledPromptRunner {
  run(input: ScheduledPromptRequest): Promise<string>;
}

async function answerText(result: StreamTextResponse): Promise<string> {
  return (await result.text).trim();
}

/** Re-runs the chat agent so a scheduled question sees current sheet data. */
export class ChatAgentPromptRunner implements ScheduledPromptRunner {
  async run(input: ScheduledPromptRequest): Promise<string> {
    const result = await getChatAgent().respond({
      messages: [{ role: "user", content: input.prompt }],
      context: {
        requestId: input.requestId,
        channel: input.channel,
        workspaceId: input.workspaceId,
        timeZone: input.timeZone,
        source: "schedule",
      },
    });
    const text = redactUserVisibleText(await answerText(result.stream));
    if (!text) {
      throw new Error("The scheduled question returned an empty answer.");
    }
    return text;
  }
}
