import type { Channel } from "./channels";

/** Fields a notifier needs from a scheduled job. */
export interface DeliveryMessage {
  id: string;
  workspaceId: string;
  channel: Channel;
  kind: string;
  target: Record<string, unknown> | null;
}

/** Sends an already-rendered body on one channel. */
export interface ChannelNotifier {
  deliver(message: DeliveryMessage, body: string): Promise<void>;
}

export interface ChannelRegistry {
  forChannel(channel: Channel): ChannelNotifier | undefined;
}

export function createChannelRegistry(input: {
  web: ChannelNotifier;
  teams: ChannelNotifier;
}): ChannelRegistry {
  const byChannel = new Map<Channel, ChannelNotifier>([
    ["web", input.web],
    ["teams", input.teams],
  ]);
  return {
    forChannel(channel) {
      return byChannel.get(channel);
    },
  };
}
