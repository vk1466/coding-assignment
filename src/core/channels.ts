/** The one list of channels. Chat and scheduled delivery both derive from it. */
export const CHANNELS = ["web", "teams"] as const;
export type Channel = (typeof CHANNELS)[number];
