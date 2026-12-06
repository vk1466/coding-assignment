import {
  createdWorkspaceMessage,
  groupFileMessage,
  missingDownloadMessage,
  nonCsvFileMessage,
  uploadedCsvMessage,
} from "./teams-replies";
import type {
  TeamsConversationLink,
  TeamsConversationRepository,
  TeamsConversationTarget,
} from "./types";

export interface TeamsUploadFile {
  name: string;
  contentType: string;
  downloadUrl: string | null;
}

export interface TeamsUploadedSheet {
  fileName: string;
  sheets: { sheetName: string; rowCount: number; columnCount: number }[];
}

export interface AcceptTeamsUploadInput {
  scope: "personal" | "group";
  files: TeamsUploadFile[];
  existing: TeamsConversationLink | null;
  conversation: TeamsConversationTarget;
  teamsConversations: TeamsConversationRepository;
  createWorkspace: () => Promise<{ id: string }>;
  download: (file: { downloadUrl: string }) => Promise<Uint8Array>;
  upload: (input: {
    workspaceId: string;
    fileName: string;
    bytes: Uint8Array;
    contentType: string;
  }) => Promise<TeamsUploadedSheet>;
  now?: Date;
}

function isCsv(name: string): boolean {
  return name.toLowerCase().endsWith(".csv");
}

function uploadErrorText(error: unknown): string | null {
  if (!(error instanceof Error)) return null;
  if (error.name !== "SpreadsheetUserError") return null;
  const message = error.message.trim();
  return message.length > 0 ? message : null;
}

function withWorkspace(text: string, createdId: string | null): string {
  if (!createdId) return text;
  return `${createdWorkspaceMessage(createdId, null, "")}\n\n${text}`;
}

/**
 * Personal-chat CSV path. Parsing and limit checks stay on SpreadsheetService.
 * Group chats and channels are refused here because their file links need Graph.
 */
export async function acceptTeamsUpload(
  input: AcceptTeamsUploadInput,
): Promise<string> {
  if (input.scope !== "personal") {
    return groupFileMessage(input.existing?.workspaceId ?? null);
  }

  const file = input.files[0];
  if (!file?.downloadUrl) return missingDownloadMessage();
  if (!isCsv(file.name)) return nonCsvFileMessage();

  let bytes: Uint8Array;
  try {
    bytes = await input.download({ downloadUrl: file.downloadUrl });
  } catch (error) {
    const message = uploadErrorText(error);
    if (message) return message;
    throw error;
  }

  let createdId: string | null = null;
  let workspaceId = input.existing?.workspaceId ?? null;
  if (!workspaceId) {
    const created = await input.createWorkspace();
    workspaceId = created.id;
    createdId = created.id;
    await input.teamsConversations.link({
      ...input.conversation,
      workspaceId,
      linkedAt: input.now ?? new Date(),
    });
  }

  try {
    const saved = await input.upload({
      workspaceId,
      fileName: file.name,
      bytes,
      contentType: file.contentType,
    });
    return withWorkspace(
      uploadedCsvMessage(saved.fileName, saved.sheets),
      createdId,
    );
  } catch (error) {
    const message = uploadErrorText(error);
    if (message) return withWorkspace(message, createdId);
    throw error;
  }
}
