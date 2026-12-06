import { GENERIC_PUBLIC_ERROR, toPublicError } from "@/core/public-error";

const GENERIC_REASON = "Something went wrong while sending it.";

/** A short reason safe to store and show. Unknown errors stay generic. */
export function scheduleFailureReason(error: unknown): string {
  const message = toPublicError(error);
  return message === GENERIC_PUBLIC_ERROR ? GENERIC_REASON : message;
}

export function promptFailureNotice(reason: string): string {
  return `Your scheduled question failed. ${reason}`;
}

export function deliveryFailureNotice(reason: string): string {
  return `Your scheduled message could not be delivered. ${reason}`;
}

export const MISSING_CHANNEL_REASON =
  "This channel cannot deliver messages yet.";
