"use client";

import { Streamdown } from "streamdown";

import {
  formatDecisionBadge,
  parseDecisionBadge,
} from "@/core/decisions/decision-view";
import { cn } from "@/lib/utils";

import type { useWebChat } from "../hooks/use-web-chat";

type WebChatMessage = ReturnType<typeof useWebChat>["messages"][number];
type MessagePart = WebChatMessage["parts"][number];

function textFromParts(message: WebChatMessage): string {
  return message.parts
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("");
}

interface ToolActivity {
  id: string;
  label: string;
  sql?: string;
  error?: string;
  truncated: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readSql(value: unknown): string | undefined {
  if (!isRecord(value) || typeof value.sql !== "string") return undefined;
  const sql = value.sql.trim();
  return sql.length > 0 ? sql : undefined;
}

function readSheetNames(value: unknown): string | undefined {
  if (!isRecord(value) || !Array.isArray(value.sheets)) return undefined;
  const names: string[] = [];
  for (const sheet of value.sheets) {
    if (!isRecord(sheet) || typeof sheet.sheetName !== "string") continue;
    const name = sheet.sheetName.trim();
    if (name.length > 0 && !names.includes(name)) names.push(name);
  }
  return names.length > 0 ? names.join(", ") : undefined;
}

function toolLabel(name: string, state: string, output: unknown): string {
  if (name === "listSheets") {
    return state === "output-available" ? "Listed sheets" : "Listing sheets…";
  }
  if (name === "querySheets") {
    if (state === "output-error") return "Query failed";
    const sheets = readSheetNames(output);
    if (sheets) return `Queried ${sheets}`;
    return state === "output-available" ? "Queried sheet" : "Querying…";
  }
  return state === "output-available" ? name : `${name}…`;
}

function readTool(part: MessagePart): ToolActivity | null {
  const name =
    part.type === "dynamic-tool"
      ? part.toolName
      : part.type.startsWith("tool-")
        ? part.type.slice("tool-".length)
        : null;
  if (!name || !("toolCallId" in part) || typeof part.toolCallId !== "string") {
    return null;
  }
  const state =
    "state" in part && typeof part.state === "string" ? part.state : "";
  const input = "input" in part ? part.input : undefined;
  const output = "output" in part ? part.output : undefined;
  const error =
    "errorText" in part && typeof part.errorText === "string"
      ? part.errorText
      : undefined;
  const sql =
    name === "querySheets" ? (readSql(output) ?? readSql(input)) : undefined;
  return {
    id: part.toolCallId,
    label: toolLabel(name, state, output),
    ...(sql ? { sql } : {}),
    ...(error ? { error } : {}),
    truncated:
      state === "output-available" &&
      isRecord(output) &&
      output.truncated === true,
  };
}

function ToolActivityList({ parts }: { parts: MessagePart[] }) {
  const tools = parts.flatMap((part) => {
    const tool = readTool(part);
    return tool ? [tool] : [];
  });
  if (tools.length === 0) return null;
  return (
    <div className="mb-2 space-y-2">
      {tools.map((tool) => (
        <div key={tool.id} className="text-xs">
          <p className="font-medium">{tool.label}</p>
          {tool.error ? (
            <p className="text-destructive mt-1">{tool.error}</p>
          ) : null}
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
  const text = textFromParts(message);
  const isUser = message.role === "user";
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
