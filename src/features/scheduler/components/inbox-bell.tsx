"use client";

import { Bell } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { readApiError } from "@/lib/http/read-api-error";

import { inboxSnapshotSchema, type InboxView } from "../inbox-view";

const POLL_MS = 10_000;

function formatWhen(runAt: string, timeZone: string): string {
  const date = new Date(runAt);
  if (Number.isNaN(date.getTime())) return runAt;
  try {
    return new Intl.DateTimeFormat(undefined, {
      timeZone,
      dateStyle: "medium",
      timeStyle: "short",
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

async function readInbox(): Promise<
  { ok: true; data: InboxView } | { ok: false; error: string }
> {
  const response = await fetch("/api/inbox", { cache: "no-store" });
  if (!response.ok) {
    return {
      ok: false,
      error: await readApiError(response, "Could not load scheduled messages."),
    };
  }
  const parsed = inboxSnapshotSchema.safeParse(await response.json());
  if (!parsed.success) {
    return { ok: false, error: "Could not load scheduled messages." };
  }
  return { ok: true, data: parsed.data };
}

export function InboxBell() {
  const [open, setOpen] = useState(false);
  const [snapshot, setSnapshot] = useState<InboxView | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cancelingId, setCancelingId] = useState<string | null>(null);
  const seenUnread = useRef<number | null>(null);

  useEffect(() => {
    let active = true;

    async function load(): Promise<void> {
      try {
        const next = await readInbox();
        if (!active) return;
        if (!next.ok) {
          setError(next.error);
          return;
        }
        setError(null);
        if (
          seenUnread.current !== null &&
          next.data.unreadCount > seenUnread.current
        ) {
          setNotice("New scheduled message");
        }
        seenUnread.current = next.data.unreadCount;
        setSnapshot(next.data);
      } catch {
        if (active) setError("Could not load scheduled messages.");
      }
    }

    void load();
    const timer = window.setInterval(() => {
      void load();
    }, POLL_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => {
      setNotice(null);
    }, 4000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [notice]);

  useEffect(() => {
    if (!open) return;
    void fetch("/api/inbox/read", { method: "POST" })
      .then(() => {
        setSnapshot((current) =>
          current
            ? {
                ...current,
                unreadCount: 0,
                delivered: current.delivered.map((message) => ({
                  ...message,
                  readAt: message.readAt ?? new Date().toISOString(),
                })),
              }
            : current,
        );
        seenUnread.current = 0;
      })
      .catch(() => undefined);
  }, [open]);

  async function cancel(id: string): Promise<void> {
    setCancelingId(id);
    setError(null);
    try {
      const response = await fetch(`/api/schedules/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        setError(
          await readApiError(response, "Could not cancel that message."),
        );
        return;
      }
      setSnapshot((current) =>
        current
          ? {
              ...current,
              upcoming: current.upcoming.filter((message) => message.id !== id),
            }
          : current,
      );
    } catch {
      setError("Could not cancel that message.");
    } finally {
      setCancelingId(null);
    }
  }

  const unread = snapshot?.unreadCount ?? 0;

  return (
    <div className="relative">
      <Button
        type="button"
        variant="outline"
        size="icon-sm"
        aria-label={
          unread > 0
            ? `Scheduled messages, ${String(unread)} unread`
            : "Scheduled messages"
        }
        aria-expanded={open}
        onClick={() => {
          setOpen((current) => !current);
        }}
      >
        <Bell />
        {unread > 0 ? (
          <span className="bg-primary text-primary-foreground absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] leading-none">
            {unread > 9 ? "9+" : String(unread)}
          </span>
        ) : null}
      </Button>
      {notice ? (
        <p
          role="status"
          className="bg-primary text-primary-foreground absolute top-9 right-0 z-20 w-max rounded-md px-2 py-1 text-xs shadow-sm"
        >
          {notice}
        </p>
      ) : null}
      {open ? (
        <button
          type="button"
          aria-label="Close scheduled messages"
          className="fixed inset-0 z-10 cursor-default"
          onClick={() => {
            setOpen(false);
          }}
        />
      ) : null}
      {open ? (
        <div className="bg-popover text-popover-foreground absolute top-9 right-0 z-20 flex max-h-80 w-72 max-w-[calc(100vw-1.5rem)] flex-col gap-3 overflow-y-auto rounded-lg border p-3 shadow-md">
          <section className="flex flex-col gap-2">
            <h2 className="text-xs font-medium">Delivered</h2>
            {!snapshot && !error ? (
              <p className="text-muted-foreground text-xs">Loading messages…</p>
            ) : null}
            {snapshot && snapshot.delivered.length > 0 ? (
              snapshot.delivered.map((message) => (
                <article key={message.id} className="flex flex-col gap-1">
                  <p className="text-muted-foreground text-[10px] tracking-wide uppercase">
                    Scheduled message
                  </p>
                  <p className="text-sm whitespace-pre-wrap">{message.body}</p>
                </article>
              ))
            ) : snapshot ? (
              <p className="text-muted-foreground text-xs">
                Nothing delivered yet.
              </p>
            ) : null}
          </section>
          <section className="flex flex-col gap-2 border-t pt-2">
            <h2 className="text-xs font-medium">Upcoming</h2>
            {snapshot && snapshot.upcoming.length > 0 ? (
              snapshot.upcoming.map((message) => (
                <article key={message.id} className="flex flex-col gap-1">
                  <p className="text-sm" title={message.content}>
                    {message.status === "failed" ? "Failed: " : null}
                    {message.content.length > 80
                      ? `${message.content.slice(0, 80)}…`
                      : message.content}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {message.status === "failed"
                      ? (message.error ?? "Could not send")
                      : formatWhen(message.runAt, message.timeZone)}
                  </p>
                  {message.status === "scheduled" ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      disabled={cancelingId === message.id}
                      onClick={() => {
                        void cancel(message.id);
                      }}
                    >
                      {cancelingId === message.id ? "Canceling…" : "Cancel"}
                    </Button>
                  ) : null}
                </article>
              ))
            ) : snapshot ? (
              <p className="text-muted-foreground text-xs">
                No upcoming messages.
              </p>
            ) : null}
          </section>
          {error ? (
            <p role="alert" className="text-destructive text-xs">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
