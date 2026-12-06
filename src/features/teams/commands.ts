/** Drop Teams `<at>` mention markup so a command still matches in a group chat. */
export function visibleTeamsText(text: string): string {
  return text.replace(/<at>[\s\S]*?<\/at>/gi, "").trim();
}

export type TeamsCommand =
  | { type: "new" }
  | { type: "files" }
  | { type: "open"; link: string }
  | { type: "help" }
  | { type: "none"; text: string };

/** `new`, `files`, `open`, and `help` are the whole message, any case. */
export function parseTeamsCommand(text: string): TeamsCommand {
  const visible = visibleTeamsText(text);
  const match = /^(\S+)(?:\s+([\s\S]+))?$/.exec(visible);
  const word = match?.[1]?.toLowerCase();
  const rest = match?.[2]?.trim() ?? "";
  if (word === "new" && rest.length === 0) return { type: "new" };
  if (word === "files" && rest.length === 0) return { type: "files" };
  if (word === "open") return { type: "open", link: rest };
  if (word === "help" && rest.length === 0) return { type: "help" };
  return { type: "none", text: visible };
}
