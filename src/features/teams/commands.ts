/** Drop Teams `<at>` mention markup so `link` still matches. */
export function visibleTeamsText(text: string): string {
  return text.replace(/<at>[\s\S]*?<\/at>/gi, "").trim();
}

export type TeamsCommand =
  | { type: "link"; workspace: string }
  | { type: "new"; name: string }
  | { type: "unlink" }
  | { type: "help" }
  | { type: "none"; text: string };

/** `link`, `new`, `unlink`, and `help`/`status` are the whole message, any case. */
export function parseTeamsCommand(text: string): TeamsCommand {
  const visible = visibleTeamsText(text);
  const match = /^(\S+)(?:\s+([\s\S]+))?$/.exec(visible);
  const word = match?.[1]?.toLowerCase();
  const rest = match?.[2]?.trim() ?? "";
  if (word === "new") return { type: "new", name: rest };
  if (word === "link") return { type: "link", workspace: rest };
  if (word === "unlink" && rest.length === 0) return { type: "unlink" };
  if ((word === "help" || word === "status") && rest.length === 0) {
    return { type: "help" };
  }
  return { type: "none", text: visible };
}
