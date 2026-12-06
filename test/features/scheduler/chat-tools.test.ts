import { describe, expect, it } from "vitest";

import { createSchedulerChatTools } from "@/features/scheduler/chat-tools";
import type { MessageScheduler } from "@/features/scheduler/message-scheduler";
import type { ScheduledMessage, ScheduleJob } from "@/features/scheduler/types";

const NOW = new Date("2026-12-05T20:00:00.000Z");
const options = {
  toolCallId: "call-1",
  messages: [],
  context: undefined,
} as never;

class FakeScheduler implements MessageScheduler {
  jobs: ScheduleJob[] = [];

  schedule(job: ScheduleJob): Promise<ScheduledMessage> {
    this.jobs.push(job);
    return Promise.resolve({
      id: "msg-1",
      workspaceId: job.workspaceId,
      channel: job.channel,
      target: job.target,
      kind: job.kind,
      content: job.content,
      timeZone: job.timeZone,
      runAt: job.runAt.toISOString(),
      status: "scheduled",
      sentAt: null,
      error: null,
      createdAt: NOW.toISOString(),
    });
  }

  cancel(): Promise<ScheduledMessage> {
    return Promise.reject(new Error("not used"));
  }
}

function tools(timeZone: string | undefined, scheduler: MessageScheduler) {
  return createSchedulerChatTools({
    workspaceId: "ws-1",
    channel: "web",
    timeZone,
    scheduler,
    messages: {
      insert: () => Promise.reject(new Error("not used")),
      findInWorkspace: () => Promise.resolve(null),
      listOpen: () => Promise.resolve([]),
      cancel: () => Promise.resolve(false),
      markFailed: () => Promise.resolve(false),
      failWithNotice: () => Promise.resolve(false),
      completeDelivery: () => Promise.resolve(false),
    },
    now: NOW,
  });
}

describe("scheduler chat tools", () => {
  it("rejects a time in the past", async () => {
    const scheduler = new FakeScheduler();
    await expect(
      tools("America/Los_Angeles", scheduler).scheduleMessage.execute(
        {
          when: "2000-01-01T00:00:00Z",
          kind: "text",
          content: "check the report",
        },
        options,
      ),
    ).rejects.toThrow(/past/);
    expect(scheduler.jobs).toHaveLength(0);
  });

  it("rejects a timezone that is not IANA", async () => {
    const scheduler = new FakeScheduler();
    await expect(
      tools("Not/AZone", scheduler).scheduleMessage.execute(
        {
          when: "2026-12-06T09:00:00Z",
          kind: "text",
          content: "check the report",
        },
        options,
      ),
    ).rejects.toThrow(/IANA/);
    expect(scheduler.jobs).toHaveLength(0);
  });

  it("schedules a web text message at the resolved instant", async () => {
    const scheduler = new FakeScheduler();
    const result = await tools(
      "America/Los_Angeles",
      scheduler,
    ).scheduleMessage.execute(
      {
        when: "2026-12-06T09:00:00",
        kind: "text",
        content: "check the report",
      },
      options,
    );
    expect(scheduler.jobs[0]).toMatchObject({
      workspaceId: "ws-1",
      channel: "web",
      target: null,
      kind: "text",
      timeZone: "America/Los_Angeles",
    });
    expect(scheduler.jobs[0]?.runAt.toISOString()).toBe(
      "2026-12-06T17:00:00.000Z",
    );
    expect(result).toMatchObject({
      id: "msg-1",
      status: "scheduled",
      timeZone: "America/Los_Angeles",
    });
  });

  it("stores a Teams conversation reference on the scheduled job", async () => {
    const scheduler = new FakeScheduler();
    const target = {
      serviceUrl: "https://smba.trafficmanager.net/teams/",
      conversationId: "19:abc@thread.tacv2",
      tenantId: "tenant-1",
      botId: "28:bot",
    };
    await createSchedulerChatTools({
      workspaceId: "ws-1",
      channel: "teams",
      timeZone: "America/Los_Angeles",
      deliveryTarget: target,
      scheduler,
      messages: {
        insert: () => Promise.reject(new Error("not used")),
        findInWorkspace: () => Promise.resolve(null),
        listOpen: () => Promise.resolve([]),
        cancel: () => Promise.resolve(false),
        markFailed: () => Promise.resolve(false),
        failWithNotice: () => Promise.resolve(false),
        completeDelivery: () => Promise.resolve(false),
      },
      now: NOW,
    }).scheduleMessage.execute(
      {
        when: "2026-12-06T09:00:00Z",
        kind: "text",
        content: "check the report",
      },
      options,
    );
    expect(scheduler.jobs[0]).toMatchObject({
      channel: "teams",
      target,
    });
  });
});
