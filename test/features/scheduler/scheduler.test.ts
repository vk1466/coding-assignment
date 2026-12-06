import { describe, expect, it } from "vitest";

import { createChannelRegistry } from "@/core/channel-notifier";
import { MemorySchedulerRepository } from "@/features/scheduler/data/memory-scheduler-repository";
import {
  deliverDueScheduledMessageOrFail,
  deliverDueScheduledMessageWith,
} from "@/features/scheduler/delivery";
import { SchedulerUserError } from "@/features/scheduler/errors";
import { WorkflowMessageScheduler } from "@/features/scheduler/message-scheduler";
import type { ScheduledDeliveryStarter } from "@/features/scheduler/scheduled-delivery-starter";
import type { ScheduledMessage } from "@/features/scheduler/types";
import { WebInboxNotifier } from "@/features/scheduler/web-inbox-notifier";

const NOW = new Date("2026-12-05T20:00:00.000Z");

class FakeWorkflow implements ScheduledDeliveryStarter {
  readonly starts: { messageId: string; runAt: string }[] = [];
  fail = false;

  startScheduledDelivery(input: {
    messageId: string;
    workspaceId: string;
    runAt: string;
  }): Promise<{ runId: string }> {
    if (this.fail) return Promise.reject(new Error("workflow unavailable"));
    this.starts.push({ messageId: input.messageId, runAt: input.runAt });
    return Promise.resolve({ runId: "run-1" });
  }
}

function job(runAt: Date) {
  return {
    workspaceId: "ws-1",
    channel: "web" as const,
    target: null,
    kind: "text" as const,
    content: "check the report",
    timeZone: "America/Los_Angeles",
    runAt,
  };
}

describe("scheduled message repository", () => {
  it("only leaves the scheduled status once", async () => {
    const repo = new MemorySchedulerRepository();
    const saved = await repo.insert(job(new Date("2026-12-05T20:02:00.000Z")));

    expect(await repo.cancel("other-ws", saved.id)).toBe(false);
    expect(await repo.cancel("ws-1", saved.id)).toBe(true);
    expect(await repo.cancel("ws-1", saved.id)).toBe(false);
    expect(await repo.markFailed("ws-1", saved.id, "nope")).toBe(false);
    expect(
      await repo.failWithNotice({
        workspaceId: "ws-1",
        messageId: saved.id,
        error: "late",
        notice: "late",
      }),
    ).toBe(false);
    expect(
      await repo.completeDelivery({
        workspaceId: "ws-1",
        messageId: saved.id,
        body: "too late",
      }),
    ).toBe(false);
    expect(repo.delivered).toHaveLength(0);
    expect((await repo.findInWorkspace("ws-1", saved.id))?.status).toBe(
      "canceled",
    );
  });

  it("records one inbox row when a scheduled job is delivered", async () => {
    const repo = new MemorySchedulerRepository();
    const saved = await repo.insert(job(new Date("2026-12-05T20:02:00.000Z")));
    expect(
      await repo.completeDelivery({
        workspaceId: "ws-1",
        messageId: saved.id,
        body: "check the report",
      }),
    ).toBe(true);
    expect(
      await repo.completeDelivery({
        workspaceId: "ws-1",
        messageId: saved.id,
        body: "check the report",
      }),
    ).toBe(false);
    expect(repo.delivered).toHaveLength(1);
    expect(repo.delivered[0]?.body).toBe("check the report");
    expect((await repo.findInWorkspace("ws-1", saved.id))?.status).toBe("sent");
  });

  it("writes one inbox note when a job fails and ignores a second attempt", async () => {
    const repo = new MemorySchedulerRepository();
    const saved = await repo.insert(job(new Date("2026-12-05T20:02:00.000Z")));
    const notice =
      "Your scheduled question failed. No spreadsheet is uploaded in this workspace.";
    expect(
      await repo.failWithNotice({
        workspaceId: "ws-1",
        messageId: saved.id,
        error: "No spreadsheet is uploaded in this workspace.",
        notice,
      }),
    ).toBe(true);
    expect(
      await repo.failWithNotice({
        workspaceId: "ws-1",
        messageId: saved.id,
        error: "No spreadsheet is uploaded in this workspace.",
        notice,
      }),
    ).toBe(false);
    expect(repo.delivered).toHaveLength(1);
    expect(repo.delivered[0]?.body).toBe(notice);
    expect((await repo.findInWorkspace("ws-1", saved.id))?.status).toBe(
      "failed",
    );
  });
});

describe("message scheduler", () => {
  it("stores the job and starts a durable run at that instant", async () => {
    const repo = new MemorySchedulerRepository();
    const workflows = new FakeWorkflow();
    const scheduler = new WorkflowMessageScheduler(repo, workflows, () => NOW);
    const saved = await scheduler.schedule(
      job(new Date("2026-12-05T20:02:00.000Z")),
    );
    expect(saved.status).toBe("scheduled");
    expect(workflows.starts).toEqual([
      { messageId: saved.id, runAt: "2026-12-05T20:02:00.000Z" },
    ]);
  });

  it("does not start a run for a time in the past", async () => {
    const repo = new MemorySchedulerRepository();
    const workflows = new FakeWorkflow();
    const scheduler = new WorkflowMessageScheduler(repo, workflows, () => NOW);
    await expect(
      scheduler.schedule(job(new Date("2026-12-05T19:00:00.000Z"))),
    ).rejects.toThrow(/past/);
    expect(workflows.starts).toHaveLength(0);
    expect(repo.scheduled).toHaveLength(0);
  });

  it("marks the row failed when the workflow start fails", async () => {
    const repo = new MemorySchedulerRepository();
    const workflows = new FakeWorkflow();
    workflows.fail = true;
    const scheduler = new WorkflowMessageScheduler(repo, workflows, () => NOW);
    await expect(
      scheduler.schedule(job(new Date("2026-12-05T20:02:00.000Z"))),
    ).rejects.toThrow(SchedulerUserError);
    expect(repo.scheduled[0]?.status).toBe("failed");
  });

  it("cancels a scheduled job and refuses a second cancel", async () => {
    const repo = new MemorySchedulerRepository();
    const scheduler = new WorkflowMessageScheduler(
      repo,
      new FakeWorkflow(),
      () => NOW,
    );
    const saved = await scheduler.schedule(
      job(new Date("2026-12-05T20:02:00.000Z")),
    );
    expect((await scheduler.cancel("ws-1", saved.id)).status).toBe("canceled");
    await expect(scheduler.cancel("ws-1", saved.id)).rejects.toThrow(
      /no longer be canceled/,
    );
  });
});

describe("delivery", () => {
  it("delivers a scheduled text message into the web inbox", async () => {
    const repo = new MemorySchedulerRepository();
    const saved = await repo.insert(job(new Date("2026-12-05T20:02:00.000Z")));
    await deliverDueScheduledMessageWith(saved.id, saved.workspaceId, {
      messages: repo,
      prompts: { run: () => Promise.reject(new Error("not used")) },
      notifiers: createChannelRegistry({
        web: new WebInboxNotifier(repo),
        teams: { deliver: () => Promise.resolve() },
      }),
    });
    expect(repo.scheduled[0]?.status).toBe("sent");
    expect(repo.delivered[0]?.body).toBe("check the report");
    expect(repo.delivered[0]?.scheduledMessageId).toBe(saved.id);
  });

  it("marks the schedule failed when delivery setup throws", async () => {
    const repo = new MemorySchedulerRepository();
    const saved = await repo.insert(job(new Date("2026-12-05T20:02:00.000Z")));
    await deliverDueScheduledMessageOrFail(
      saved.id,
      saved.workspaceId,
      repo,
      () =>
        Promise.reject(
          new Error(
            "Scheduled delivery channels are not wired. Load @/app/wiring first.",
          ),
        ),
    );
    expect(repo.scheduled[0]?.status).toBe("failed");
    expect(repo.scheduled[0]?.error).toBe(
      "Something went wrong while sending it.",
    );
    expect(repo.delivered[0]?.body).toMatch(/could not be delivered/);
    expect(repo.delivered[0]?.body).not.toMatch(/not wired|app\/wiring/);
  });

  it("answers a prompt at send time and does not send a canceled job", async () => {
    const repo = new MemorySchedulerRepository();
    const prompt = await repo.insert({
      ...job(new Date("2026-12-05T20:02:00.000Z")),
      kind: "prompt",
      content: "total sales by region",
    });
    const canceled = await repo.insert(
      job(new Date("2026-12-05T20:03:00.000Z")),
    );
    expect(await repo.cancel("ws-1", canceled.id)).toBe(true);
    const calls: string[] = [];
    const deps = {
      messages: repo,
      prompts: {
        run: () => Promise.resolve("North 27.50, South 40, East 100.25"),
      },
      notifiers: {
        forChannel: () => ({
          deliver: (_message: ScheduledMessage, body: string) => {
            calls.push(body);
            return repo
              .completeDelivery({
                workspaceId: _message.workspaceId,
                messageId: _message.id,
                body,
              })
              .then(() => undefined);
          },
        }),
      },
    };
    await deliverDueScheduledMessageWith(prompt.id, prompt.workspaceId, deps);
    await deliverDueScheduledMessageWith(
      canceled.id,
      canceled.workspaceId,
      deps,
    );
    expect(calls).toEqual(["North 27.50, South 40, East 100.25"]);
    expect(repo.delivered).toHaveLength(1);
    expect((await repo.findInWorkspace("ws-1", canceled.id))?.status).toBe(
      "canceled",
    );
  });

  it("marks a prompt failure and skips a channel with no notifier", async () => {
    const repo = new MemorySchedulerRepository();
    const prompt = await repo.insert({
      ...job(new Date("2026-12-05T20:02:00.000Z")),
      kind: "prompt",
      content: "total sales",
    });
    const teams = await repo.insert({
      ...job(new Date("2026-12-05T20:04:00.000Z")),
      channel: "teams",
      target: { conversationId: "later" },
    });
    const calls: string[] = [];
    const deps = {
      messages: repo,
      prompts: { run: () => Promise.reject(new Error("model down")) },
      notifiers: {
        forChannel: (channel: "web" | "teams") =>
          channel === "web"
            ? {
                deliver: () => {
                  calls.push("sent");
                  return Promise.resolve();
                },
              }
            : undefined,
      },
    };
    await deliverDueScheduledMessageWith(prompt.id, prompt.workspaceId, deps);
    await deliverDueScheduledMessageWith(teams.id, teams.workspaceId, deps);
    expect(calls).toHaveLength(0);
    expect((await repo.findInWorkspace("ws-1", prompt.id))?.status).toBe(
      "failed",
    );
    expect((await repo.findInWorkspace("ws-1", prompt.id))?.error).toBe(
      "Something went wrong while sending it.",
    );
    expect((await repo.findInWorkspace("ws-1", teams.id))?.error).toMatch(
      /cannot deliver/,
    );
    expect(repo.delivered.map((row) => row.body)).toEqual([
      "Your scheduled question failed. Something went wrong while sending it.",
      "Your scheduled message could not be delivered. This channel cannot deliver messages yet.",
    ]);
  });

  it("writes an inbox note when delivery throws and hides the stack", async () => {
    const repo = new MemorySchedulerRepository();
    const saved = await repo.insert(job(new Date("2026-12-05T20:02:00.000Z")));
    const queryError = new Error('column "Order ID" does not exist');
    const prompt = await repo.insert({
      ...job(new Date("2026-12-05T20:05:00.000Z")),
      kind: "prompt",
      content: "total sales by region",
    });

    await deliverDueScheduledMessageWith(saved.id, saved.workspaceId, {
      messages: repo,
      prompts: { run: () => Promise.reject(new Error("not used")) },
      notifiers: {
        forChannel: () => ({
          deliver: () =>
            Promise.reject(
              new Error(
                "connect ECONNRESET\n    at Socket.read (node:internal/stream)",
              ),
            ),
        }),
      },
    });
    await deliverDueScheduledMessageWith(prompt.id, prompt.workspaceId, {
      messages: repo,
      prompts: { run: () => Promise.reject(queryError) },
      notifiers: {
        forChannel: () => ({
          deliver: () => Promise.reject(new Error("should not send")),
        }),
      },
    });

    expect((await repo.findInWorkspace("ws-1", saved.id))?.status).toBe(
      "failed",
    );
    expect((await repo.findInWorkspace("ws-1", saved.id))?.error).toBe(
      "Something went wrong while sending it.",
    );
    expect((await repo.findInWorkspace("ws-1", prompt.id))?.error).toBe(
      "Something went wrong while sending it.",
    );
    expect(repo.delivered.map((row) => row.body)).toEqual([
      "Your scheduled message could not be delivered. Something went wrong while sending it.",
      "Your scheduled question failed. Something went wrong while sending it.",
    ]);
    expect(repo.delivered[0]?.body).not.toMatch(/ECONNRESET|node:internal/);
    expect(repo.delivered[1]?.body).not.toMatch(/Order ID|does not exist/);
  });
});
