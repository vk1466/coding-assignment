import { z } from "zod";

import type { UIMessage } from "@/lib/clients/ai-gateway";
import { safeValidateUiMessages } from "@/lib/clients/ai-gateway/validate-messages";
import { isRecord } from "@/lib/type-guards";

const uiMessageSchema = z.looseObject({
  id: z.string().min(1),
  role: z.enum(["user", "assistant", "system"]),
  parts: z.array(z.looseObject({ type: z.string() })),
});

const chatRequestBodySchema = z.looseObject({
  messages: z.array(uiMessageSchema).min(1).max(100),
  timeZone: z.string().trim().min(1).max(100).optional(),
  trigger: z.string().optional(),
});

export type ParsedChatRequest =
  | {
      ok: true;
      messages: UIMessage[];
      timeZone?: string;
      /** Latest user text. Empty when the request has none. */
      userText: string;
      /** True when useChat asks to answer the latest user turn again. */
      regenerate: boolean;
    }
  | { ok: false };

function messageText(message: UIMessage): string {
  return message.parts
    .map((part) =>
      isRecord(part) && part.type === "text" && typeof part.text === "string"
        ? part.text
        : "",
    )
    .join("")
    .trim();
}

function latestUserText(messages: readonly UIMessage[]): string {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message?.role !== "user") continue;
    return messageText(message);
  }
  return "";
}

/** Validate the `useChat` POST body; messages are checked against the UIMessage schema. */
export async function parseChatRequestBody(
  input: unknown,
): Promise<ParsedChatRequest> {
  const parsed = chatRequestBodySchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  const validated = await safeValidateUiMessages({
    messages: parsed.data.messages,
  });
  if (!validated.success) return { ok: false };
  return {
    ok: true,
    messages: validated.data,
    userText: latestUserText(validated.data),
    regenerate: parsed.data.trigger === "regenerate-message",
    ...(parsed.data.timeZone ? { timeZone: parsed.data.timeZone } : {}),
  };
}
