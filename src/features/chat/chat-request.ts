import { z } from "zod";

import type { UIMessage } from "@/lib/clients/ai-gateway";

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

/**
 * Validate the `useChat` POST body. Structural only — the AI client converts
 * UI messages and rejects anything it cannot turn into a model message.
 */
export function parseChatRequestBody(input: unknown): ParsedChatRequest {
  const parsed = chatRequestBodySchema.safeParse(input);
  if (!parsed.success) return { ok: false };
  return {
    ok: true,
    messages: parsed.data.messages as unknown as UIMessage[],
    ...(parsed.data.timeZone ? { timeZone: parsed.data.timeZone } : {}),
  };
}
