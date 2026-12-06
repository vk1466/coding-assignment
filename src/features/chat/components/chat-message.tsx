"use client";

import { Streamdown } from "streamdown";

import { formatDecisionBadge, parseDecisionBadge } from "@/core/decisions";
import { redactUserVisibleText } from "@/core/public-error";
import { cn } from "@/lib/utils";

import type { useWebChat } from "../hooks/use-web-chat";
import { toolActivityFromPart } from "../tool-activity";

type WebChatMessage = ReturnType<typeof useWebChat>["messages"][number];
type MessagePart = WebChatMessage["parts"][number];

function textFromParts(message: WebChatMessage): string {
  return message.parts
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("");
}

function ToolActivityList({ parts }: { parts: MessagePart[] }) {
  const tools = parts.flatMap((part) => {
    const tool = toolActivityFromPart(part);
    return tool ? [tool] : [];
  });
  if (tools.length === 0) return null;
  return (
    <div className="mb-2 space-y-2">
      {tools.map((tool) => (
        <div key={tool.id} className="text-xs">
          <p className="font-medium">{tool.label}</p>
          {tool.sql ? (
            <details className="mt-1">
              <summary className="cursor-pointer">SQL</summary>
              <pre className="bg-background/70 mt-1 overflow-x-auto rounded-md p-2 font-mono text-[11px] leading-relaxed whitespace-pre-wrap">
                {tool.sql}
              </pre>
            </details>
          ) : null}
          {tool.truncated ? <p className="mt-1">Results truncated.</p> : null}
        </div>
      ))}
    </div>
  );
}

export function ChatMessage({
  message,
  streaming,
}: {
  message: WebChatMessage;
  streaming: boolean;
}) {
  const isUser = message.role === "user";
  const text = isUser
    ? textFromParts(message)
    : redactUserVisibleText(textFromParts(message));
  const decision = isUser ? null : parseDecisionBadge(message.metadata);

  return (
    <div className={cn("flex", isUser ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed sm:max-w-[75%]",
          isUser
            ? "bg-primary text-primary-foreground whitespace-pre-wrap"
            : "bg-muted text-foreground",
        )}
      >
        {isUser ? (
          text
        ) : (
          <>
            {decision ? (
              <p
                data-decision={decision.intent}
                data-confidence={decision.confidence}
                className="text-muted-foreground mb-1 text-[10px] leading-none font-medium tracking-wide"
              >
                {formatDecisionBadge(decision)}
              </p>
            ) : null}
            <ToolActivityList parts={message.parts} />
            {text.length > 0 ? (
              <Streamdown
                className="[&_code]:bg-background/70 [&_pre]:bg-background/80 [&_a]:underline [&_code]:rounded [&_code]:px-1 [&_ol]:list-decimal [&_ol]:pl-4 [&_p+p]:mt-2 [&_pre]:my-2 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:p-3 [&_ul]:list-disc [&_ul]:pl-4"
                mode={streaming ? "streaming" : "static"}
              >
                {text}
              </Streamdown>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
