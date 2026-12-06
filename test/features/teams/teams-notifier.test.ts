import { describe, expect, it } from "vitest";

import {
  type TeamsMessageSender,
  TeamsNotifier,
} from "@/features/teams/teams-notifier";
import type { TeamsConversationTarget } from "@/features/teams/types";

const target: TeamsConversationTarget = {
  serviceUrl: "https://smba.trafficmanager.net/teams/",
  conversationId: "19:abc@thread.tacv2",
  tenantId: "tenant-1",
  botId: "28:bot",
};

function message(targetValue: Record<string, unknown> | null) {
  return {
    id: "msg-1",
    workspaceId: "ws-1",
    channel: "teams",
    kind: "text",
    target: targetValue,
  };
}

describe("TeamsNotifier", () => {
  it("posts the body to the stored conversation and marks it sent", async () => {
    const sent: { target: TeamsConversationTarget; body: string }[] = [];
    const completed: string[] = [];
    const sender: TeamsMessageSender = {
      sendMarkdown: (address, markdown) => {
        sent.push({ target: address, body: markdown });
        return Promise.resolve();
      },
    };
    const notifier = new TeamsNotifier(
      {
        completeDelivery: ({ body }) => {
          completed.push(body);
          return Promise.resolve(true);
        },
      },
      sender,
    );
    await notifier.deliver(message(target), "check the report");
    expect(sent).toEqual([{ target, body: "check the report" }]);
    expect(completed).toEqual(["check the report"]);
  });

  it("does not post when the conversation reference is missing", async () => {
    let called = false;
    const sender: TeamsMessageSender = {
      sendMarkdown: () => {
        called = true;
        return Promise.resolve();
      },
    };
    const notifier = new TeamsNotifier(
      { completeDelivery: () => Promise.resolve(true) },
      sender,
    );
    await expect(notifier.deliver(message(null), "hello")).rejects.toThrow(
      /conversation reference/,
    );
    await expect(
      notifier.deliver(message({ conversationId: "only-id" }), "hello"),
    ).rejects.toThrow(/conversation reference/);
    expect(called).toBe(false);
  });

  it("leaves the failure to the scheduler when the post throws", async () => {
    let completed = false;
    const notifier = new TeamsNotifier(
      {
        completeDelivery: () => {
          completed = true;
          return Promise.resolve(true);
        },
      },
      {
        sendMarkdown: () => Promise.reject(new Error("connector down")),
      },
    );
    await expect(notifier.deliver(message(target), "hello")).rejects.toThrow(
      /connector down/,
    );
    expect(completed).toBe(false);
  });
});
