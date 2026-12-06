import { env } from "@/lib/config/env";

function appOrigin(): string {
  return env.APP_URL.replace(/\/+$/u, "");
}

export function workspacePageUrl(workspaceId: string): string {
  return `${appOrigin()}/w/${workspaceId}`;
}

export function unlinkedMessage(): string {
  return [
    "This chat is not linked to a workspace yet.",
    "",
    "Send new to create one, or new followed by a name.",
    `To use a workspace that already exists, open ${appOrigin()} and copy the address. It looks like /w/<id>.`,
    "Then send link with that id or share link.",
    "",
    "Commands: new [name], link <id or share link>, unlink, help, status.",
    "In a 1:1 chat, send a CSV to upload it. In a channel or group chat, @mention Bubblegum.",
  ].join("\n");
}

export function linkUsageMessage(): string {
  return `Send link with a workspace id or share link. Example: link /w/<id> from ${appOrigin()}`;
}

export function invalidWorkspaceMessage(): string {
  return `That is not a workspace id or share link. Copy the /w/<id> address from ${appOrigin()} and send link with it.`;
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
    "Commands: new [name], link <id or share link>, unlink, help, status.",
    "In a 1:1 chat, send a CSV to add it to this workspace.",
  ].join("\n");
}

export function unlinkedAckMessage(): string {
  return "Unlinked. This chat is no longer connected to a workspace.";
}

export function createdWorkspaceMessage(
  workspaceId: string,
  switchedFrom: string | null,
  name: string,
): string {
  const label = name.replace(/\s+/g, " ").trim().slice(0, 80);
  const named = label.length > 0 ? ` (${label})` : "";
  const lead = switchedFrom
    ? `Switched this chat from ${switchedFrom} to a new workspace${named}.`
    : `Created a workspace${named}.`;
  return [
    lead,
    `Workspace id: ${workspaceId}`,
    `Website: ${workspacePageUrl(workspaceId)}`,
  ].join("\n");
}

export function uploadedCsvMessage(
  fileName: string,
  sheets: { sheetName: string; rowCount: number; columnCount: number }[],
): string {
  const lines = [`Uploaded ${fileName}.`];
  for (const sheet of sheets) {
    lines.push(
      `${sheet.sheetName}: ${sheet.rowCount.toLocaleString("en-US")} rows, ${sheet.columnCount.toLocaleString("en-US")} columns`,
    );
  }
  return lines.join("\n");
}

export function nonCsvFileMessage(): string {
  return "Send a .csv file. Other file types are not uploaded in Teams. Use the website for Excel workbooks.";
}

export function missingDownloadMessage(): string {
  return "This file has no download link. Send the CSV directly in this 1:1 chat.";
}

export function groupFileMessage(workspaceId: string | null): string {
  const url = workspaceId ? workspacePageUrl(workspaceId) : appOrigin();
  return `CSV uploads work in a 1:1 chat with Bubblegum, or on the website: ${url}`;
}
