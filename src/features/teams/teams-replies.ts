import { env } from "@/lib/config/env";

function appOrigin(): string {
  return env.APP_URL.replace(/\/+$/u, "");
}

export function workspacePageUrl(workspaceId: string): string {
  return `${appOrigin()}/w/${workspaceId}`;
}

export interface TeamsListedSheet {
  fileName: string;
  sheetName: string;
  rowCount: number;
  columnCount: number;
}

const COMMAND_LIST = "Commands: new, files, open <link>, help.";

export function unlinkedMessage(): string {
  return [
    "This chat is not linked to a workspace yet.",
    "",
    "Send new to start a fresh workspace.",
    `To use one that already exists, copy its share link from ${appOrigin()} and send open with that link.`,
    "",
    COMMAND_LIST,
    "In a personal chat, attach a CSV or XLSX. In a channel or group chat, @mention Bubblegum.",
  ].join("\n");
}

export function helpMessage(): string {
  return [
    "Commands:",
    "new — start a fresh workspace for this chat",
    "files — list the sheets in this workspace",
    "open <link> — switch this chat to a workspace from its share link",
    "help — show these commands",
    "",
    "Any other message asks about the sheets.",
    "In a personal chat, attach a CSV or XLSX to add a file.",
  ].join("\n");
}

export function invalidOpenMessage(): string {
  return `That link doesn't match a workspace. Copy the share link from ${appOrigin()} and send open with it.`;
}

export function filesMessage(sheets: TeamsListedSheet[]): string {
  if (sheets.length === 0) {
    return [
      "No files in this workspace yet.",
      "Attach a CSV or XLSX in this personal chat, or upload one on the website.",
    ].join("\n");
  }
  const lines = ["Files in this workspace:"];
  for (const sheet of sheets) {
    lines.push(
      `${sheet.fileName} / ${sheet.sheetName}: ${sheet.rowCount.toLocaleString("en-US")} rows, ${sheet.columnCount.toLocaleString("en-US")} columns`,
    );
  }
  return lines.join("\n");
}

export function openedWorkspaceMessage(sheets: TeamsListedSheet[]): string {
  return [
    "Switched this chat to that workspace.",
    "",
    filesMessage(sheets),
  ].join("\n");
}

export function freshWorkspaceMessage(
  workspaceId: string,
  previousWorkspaceId: string | null,
): string {
  const lines = ["Started a fresh workspace for this chat."];
  if (previousWorkspaceId) {
    lines.push(`Previous workspace: ${workspacePageUrl(previousWorkspaceId)}`);
    lines.push("Scheduled reminders stay on that workspace.");
  }
  lines.push(`Website: ${workspacePageUrl(workspaceId)}`);
  return lines.join("\n");
}

export function createdWorkspaceMessage(workspaceId: string): string {
  return [
    "Created a workspace.",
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
