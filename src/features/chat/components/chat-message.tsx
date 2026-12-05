"use client";

import { Streamdown } from "streamdown";

import { cn } from "@/lib/utils";

import type { useWebChat } from "../hooks/use-web-chat";

type WebChatMessage = ReturnType<typeof useWebChat>["messages"][number];

function textFromParts(message: WebChatMessage): string {
  return message.parts
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("");
}

export function ChatMessage({
  message,
  streaming,
}: {
  message: WebChatMessage;
  streaming: boolean;
}) {
  const text = textFromParts(message);
  const isUser = message.role === "user";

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
          <Streamdown
            className="[&_code]:bg-background/70 [&_pre]:bg-background/80 [&_a]:underline [&_code]:rounded [&_code]:px-1 [&_ol]:list-decimal [&_ol]:pl-4 [&_p+p]:mt-2 [&_pre]:my-2 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:p-3 [&_ul]:list-disc [&_ul]:pl-4"
            mode={streaming ? "streaming" : "static"}
          >
            {text}
          </Streamdown>
        )}
      </div>
    </div>
  );
}
