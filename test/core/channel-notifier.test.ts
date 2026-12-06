import { describe, expect, it } from "vitest";

import {
  createChannelRegistry,
  type DeliveryMessage,
} from "@/core/channel-notifier";

function message(channel: DeliveryMessage["channel"]): DeliveryMessage {
  return {
    id: "msg-1",
    workspaceId: "ws-1",
    channel,
    kind: "text",
    target: null,
  };
}

describe("createChannelRegistry", () => {
  it("returns the notifier registered for that channel", async () => {
    const seen: string[] = [];
    const registry = createChannelRegistry({
      web: {
        deliver: () => {
          seen.push("web");
          return Promise.resolve();
        },
      },
      teams: {
        deliver: () => {
          seen.push("teams");
          return Promise.resolve();
        },
      },
    });

    await registry.forChannel("web")?.deliver(message("web"), "hello");
    await registry.forChannel("teams")?.deliver(message("teams"), "hello");

    expect(seen).toEqual(["web", "teams"]);
    expect(registry.forChannel("web")).not.toBe(registry.forChannel("teams"));
  });
});
