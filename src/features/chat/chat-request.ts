import { z } from "zod";

import type { UIMessage } from "@/lib/clients/ai-gateway";
import { safeValidateUiMessages } from "@/lib/clients/ai-gateway/validate-messages";

const uiMessageSchema = z.looseObject({
  id: z.string().min(1),
  role: z.enum(["user", "assistant", "system"]),
  parts: z.array(z.looseObject({ type: z.string() })),
});

const chatRequestBodySchema = z.looseObject({
  messages: z.array(uiMessageSchema).min(1).max(100),
  timeZone: z.string().trim().min(1).max(100).optional(),
});

export type ParsedChatRequest =
  { ok: true; messages: UIMessage[]; timeZone?: string } | { ok: false };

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
    ...(parsed.data.timeZone ? { timeZone: parsed.data.timeZone } : {}),
  };
}
