"use client";

import { Send, Square } from "lucide-react";
import { type SubmitEvent, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

import { useWebChat } from "../hooks/use-web-chat";
import { ChatMessage } from "./chat-message";

const PROMPTS_WITH_SHEETS = [
  "Total sales by region",
  "Top 3 orders",
  "Remind me in 2 minutes to check the report",
  "At 9am tomorrow send me total sales",
] as const;

const PROMPTS_WITHOUT_SHEETS = [
  "Remind me in 2 minutes to check the report",
  "At 9am tomorrow remind me to upload a spreadsheet",
] as const;

function friendlyChatError(error: Error): string {
  const raw = error.message.trim();
  if (raw.startsWith("{")) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (
        typeof parsed === "object" &&
        parsed !== null &&
        "error" in parsed &&
        typeof parsed.error === "string" &&
        parsed.error.trim().length > 0
      ) {
        return parsed.error.trim();
      }
    } catch {
      // The message is not a JSON error body.
    }
  }
  const message = raw.replace(/\s+/g, " ");
  if (!message || message.length > 180) return "Something went wrong.";
  return message;
}

export function ChatPanel({
  hasSheets,
  samplePending,
  sampleError,
  onLoadSample,
}: {
  hasSheets: boolean;
  samplePending: boolean;
  sampleError: string | null;
  onLoadSample: () => void;
}) {
  const {
    messages,
    sendMessage,
    status,
    stop,
    error,
    regenerate,
    clearError,
    requestId,
  } = useWebChat();
  const [input, setInput] = useState("");
  const scrollerRef = useRef<HTMLDivElement>(null);
  const busy = status === "submitted" || status === "streaming";
  const prompts = hasSheets ? PROMPTS_WITH_SHEETS : PROMPTS_WITHOUT_SHEETS;

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    scroller.scrollTop = scroller.scrollHeight;
  }, [messages, status, error]);

  function send(text: string): void {
    const trimmed = text.trim();
    if (!trimmed || busy) return;
    clearError();
    void sendMessage({ text: trimmed });
    setInput("");
  }

  function onSubmit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    send(input);
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div
        ref={scrollerRef}
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4 sm:px-6"
      >
        {messages.length === 0 ? (
          <div className="m-auto flex w-full max-w-lg flex-col items-start gap-4 text-left">
            <div className="flex flex-col gap-2">
              <h2 className="text-base font-semibold tracking-tight">
                Ask about a spreadsheet, or schedule a message.
              </h2>
              <p className="text-muted-foreground text-sm">
                This workspace does two things: answer questions about a
                spreadsheet, and send a one-time message — a reminder, or a
                question to answer when it is due.
              </p>
            </div>
            {hasSheets ? null : (
              <div className="flex flex-col items-start gap-2">
                <Button
                  type="button"
                  disabled={samplePending}
                  onClick={onLoadSample}
                >
                  {samplePending ? "Loading sample…" : "Try sample data"}
                </Button>
                <p className="text-muted-foreground text-xs">
                  Loads the sample sales sheet into this workspace.
                </p>
              </div>
            )}
            {sampleError ? (
              <p role="alert" className="text-destructive text-sm">
                {sampleError}
              </p>
            ) : null}
            <div className="flex w-full flex-col gap-2">
              {prompts.map((prompt) => (
                <Button
                  key={prompt}
                  type="button"
                  variant="outline"
                  className="h-auto justify-start px-3 py-2 text-left whitespace-normal"
                  disabled={busy || samplePending}
                  onClick={() => {
                    send(prompt);
                  }}
                >
                  {prompt}
                </Button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((message, index) => (
            <ChatMessage
              key={message.id}
              message={message}
              streaming={
                busy &&
                message.role === "assistant" &&
                index === messages.length - 1
              }
            />
          ))
        )}
        {busy && messages.at(-1)?.role !== "assistant" ? (
          <p className="text-muted-foreground text-sm">Thinking…</p>
        ) : null}
      </div>

      {error ? (
        <div
          role="alert"
          className="border-destructive/30 bg-destructive/10 mx-4 mb-2 flex flex-col gap-2 rounded-lg border px-3 py-2 text-sm sm:mx-6 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <p>{friendlyChatError(error)}</p>
            <p>
              Request ID:{" "}
              <span className="font-mono">{requestId ?? "unavailable"}</span>
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void regenerate();
            }}
          >
            Try again
          </Button>
        </div>
      ) : null}

      <form
        onSubmit={onSubmit}
        className="border-t px-4 py-3 sm:px-6"
        aria-busy={busy}
      >
        <div className="flex items-end gap-2">
          <label className="sr-only" htmlFor="chat-input">
            Message
          </label>
          <textarea
            id="chat-input"
            value={input}
            rows={1}
            placeholder="Send a message"
            disabled={busy}
            onChange={(event) => {
              setInput(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            className="border-input bg-background placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 max-h-36 min-h-10 flex-1 resize-none rounded-lg border px-3 py-2 text-base outline-none focus-visible:ring-3 disabled:opacity-50"
          />
          {busy ? (
            <Button
              type="button"
              variant="outline"
              size="icon-lg"
              aria-label="Stop generating"
              onClick={() => {
                void stop();
              }}
            >
              <Square />
            </Button>
          ) : (
            <Button
              type="submit"
              size="icon-lg"
              aria-label="Send"
              disabled={input.trim().length === 0}
            >
              <Send />
            </Button>
          )}
        </div>
        <p className="text-muted-foreground mt-2 text-xs">
          Enter to send. Shift+Enter for a new line. This chat stays in the tab.
        </p>
      </form>
    </div>
  );
}
