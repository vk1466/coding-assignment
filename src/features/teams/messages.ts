export const PUBLIC_APP_ORIGIN = "https://coding-assignment-topaz.vercel.app";

export function workspacePageUrl(workspaceId: string): string {
  return `${PUBLIC_APP_ORIGIN}/w/${workspaceId}`;
}

export function unlinkedMessage(): string {
  return [
    "This chat is not linked to a workspace yet.",
    "",
    `Open ${PUBLIC_APP_ORIGIN} and copy the workspace address from the browser. It looks like /w/<id>.`,
    "",
    "Then send:",
    "link <workspace id or share link>",
    "",
    "Commands: link, unlink, help, status.",
    "In a channel or group chat, @mention Bubblegum.",
  ].join("\n");
}

export function linkUsageMessage(): string {
  return `Send link with a workspace id or share link. Example: link /w/<id> from ${PUBLIC_APP_ORIGIN}`;
}

export function invalidWorkspaceMessage(): string {
  return `That is not a workspace id or share link. Copy the /w/<id> address from ${PUBLIC_APP_ORIGIN} and send link with it.`;
}

export function missingWorkspaceMessage(): string {
  return "No workspace exists with that id. Check the address on the website and send link again.";
}

export function linkedMessage(
  workspaceId: string,
  sheetNames: string[],
): string {
  const sheets = sheetNames.length > 0 ? sheetNames.join(", ") : "none yet";
  return [
    `Linked to workspace ${workspaceId}.`,
    `Sheets: ${sheets}`,
    `Website: ${workspacePageUrl(workspaceId)}`,
  ].join("\n");
}

export function statusMessage(
  workspaceId: string,
  sheetNames: string[],
): string {
  const sheets = sheetNames.length > 0 ? sheetNames.join(", ") : "none yet";
  return [
    `Linked workspace: ${workspaceId}`,
    `Sheets: ${sheets}`,
    `Website: ${workspacePageUrl(workspaceId)}`,
    "",
    "Commands: link <id or share link>, unlink, help, status.",
    "Uploads stay on the website.",
  ].join("\n");
}

export function unlinkedAckMessage(): string {
  return "Unlinked. This chat is no longer connected to a workspace.";
}

export function uploadMessage(workspaceId: string | null): string {
  const url = workspaceId ? workspacePageUrl(workspaceId) : PUBLIC_APP_ORIGIN;
  return `Uploads are done on the website, not in Teams. Add a CSV or XLSX here: ${url}`;
}
