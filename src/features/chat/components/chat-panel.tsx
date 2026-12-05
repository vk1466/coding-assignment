"use client";

import { Send, Square } from "lucide-react";
import { type SubmitEvent, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

import { useWebChat } from "../hooks/use-web-chat";
import { ChatMessage } from "./chat-message";

const EXAMPLE_PROMPTS = [
  "What can you help me with?",
  "How should I ask about a spreadsheet?",
  "How do scheduled messages work?",
] as const;

export function ChatPanel({ appName }: { appName: string }) {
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
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="border-b px-4 py-3 sm:px-6">
        <h1 className="text-base font-semibold tracking-tight">{appName}</h1>
        <p className="text-muted-foreground text-sm">
          Ask about spreadsheets or scheduled messages.
        </p>
      </header>

      <div
        ref={scrollerRef}
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4 sm:px-6"
      >
        {messages.length === 0 ? (
          <div className="m-auto flex w-full max-w-lg flex-col items-center gap-4 text-center">
            <p className="text-muted-foreground text-sm">
              Start a conversation. Upload a spreadsheet in the side panel.
              Asking questions about it arrives in a later step.
            </p>
            <div className="flex w-full flex-col gap-2">
              {EXAMPLE_PROMPTS.map((prompt) => (
                <Button
                  key={prompt}
                  type="button"
                  variant="outline"
                  className="h-auto justify-start px-3 py-2 text-left whitespace-normal"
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
          <p>
            Something went wrong. Request ID:{" "}
            <span className="font-mono">{requestId ?? "unavailable"}</span>
          </p>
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

      <form onSubmit={onSubmit} className="border-t px-4 py-3 sm:px-6">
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
              aria-label="Stop"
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
          Messages stay in this session only.
        </p>
      </form>
    </div>
  );
}
