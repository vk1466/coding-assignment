/** Turns kept for one channel conversation. Older rows are deleted on append. */
export const CONVERSATION_HISTORY_LIMIT = 20;

/** Stored text cap so one long answer cannot dominate the next prompt. */
export const CONVERSATION_MESSAGE_CHARS = 8_000;
