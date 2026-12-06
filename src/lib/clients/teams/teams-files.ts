import { decodeThreadId } from "@chat-adapter/teams";
import { z } from "zod";

const FILE_DOWNLOAD_INFO = "application/vnd.microsoft.teams.file.download.info";
const REDIRECT_LIMIT = 3;
const DOWNLOAD_TIMEOUT_MS = 20_000;

const DownloadContentSchema = z.object({
  downloadUrl: z.string().trim().min(1).optional(),
  fileType: z.string().trim().min(1).max(20).optional(),
});

const ActivityAttachmentSchema = z.object({
  contentType: z.string().optional(),
  contentUrl: z.string().optional(),
  name: z.string().optional(),
  content: z.unknown().optional(),
});

export type TeamsChatScope = "personal" | "group";

export interface TeamsInboundFile {
  name: string;
  contentType: string;
  downloadUrl: string | null;
}

export class TeamsFileTooLargeError extends Error {
  readonly byteLength: number;

  constructor(byteLength: number) {
    super("Teams file is larger than the upload cap.");
    this.name = "TeamsFileTooLargeError";
    this.byteLength = byteLength;
  }
}

export class TeamsFileDownloadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TeamsFileDownloadError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function displayName(
  name: string | undefined,
  fileType: string | undefined,
): string {
  const base = (name ?? "").trim().split(/[/\\]/u).pop()?.trim() ?? "";
  const stem = base.length > 0 ? base : "upload";
  const withType =
    /\.[A-Za-z0-9]+$/u.test(stem) || !fileType
      ? stem
      : `${stem}.${fileType.replace(/^\./u, "")}`;
  return withType.slice(0, 255);
}

function mimeFor(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith(".csv")) return "text/csv";
  if (lower.endsWith(".xlsx")) {
    return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  }
  return "application/octet-stream";
}

function isBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host.length === 0 ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host === "::1" ||
    host === "0.0.0.0"
  ) {
    return true;
  }
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/u.exec(host);
  if (!match) return false;
  const parts = match.slice(1).map(Number);
  if (parts.some((part) => part > 255)) return true;
  const first = parts[0] ?? 0;
  const second = parts[1] ?? 0;
  if (first === 10 || first === 127 || first === 0) return true;
  if (first === 169 && second === 254) return true;
  if (first === 172 && second >= 16 && second <= 31) return true;
  if (first === 192 && second === 168) return true;
  return false;
}

function assertHttpsUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new TeamsFileDownloadError("Teams file download URL is invalid.");
  }
  if (url.protocol !== "https:" || isBlockedHost(url.hostname)) {
    throw new TeamsFileDownloadError("Teams file download URL is not allowed.");
  }
  return url;
}

/** Personal chat, or a group chat / channel. Unknown group-shaped ids stay group. */
export function teamsChatScope(threadId: string, raw: unknown): TeamsChatScope {
  try {
    const decoded = decodeThreadId(threadId);
    if (decoded.conversationType === "personal") return "personal";
    if (
      decoded.conversationType === "groupChat" ||
      decoded.conversationType === "channel"
    ) {
      return "group";
    }
  } catch {
    // Not a Teams thread id. The activity below decides.
  }
  const activity = isRecord(raw) ? raw : {};
  const conversation = isRecord(activity.conversation)
    ? activity.conversation
    : {};
  const type =
    typeof conversation.conversationType === "string"
      ? conversation.conversationType
      : "";
  if (type === "personal") return "personal";
  if (type === "groupChat" || type === "channel") return "group";
  if (conversation.isGroup === true) return "group";
  if (conversation.isGroup === false) return "personal";
  const id = typeof conversation.id === "string" ? conversation.id : "";
  if (id.startsWith("19:")) return "group";
  return "personal";
}

/** File cards from a Bot Framework activity. Download URLs stay on file.download.info. */
export function teamsInboundFiles(raw: unknown): TeamsInboundFile[] {
  if (!isRecord(raw) || !Array.isArray(raw.attachments)) return [];
  const files: TeamsInboundFile[] = [];
  for (const item of raw.attachments) {
    const parsed = ActivityAttachmentSchema.safeParse(item);
    if (!parsed.success) continue;
    const contentType = parsed.data.contentType?.trim() ?? "";
    if (
      contentType === "application/vnd.microsoft.card.adaptive" ||
      (contentType === "text/html" && !parsed.data.contentUrl)
    ) {
      continue;
    }
    if (contentType === FILE_DOWNLOAD_INFO) {
      const content = DownloadContentSchema.safeParse(parsed.data.content);
      const fileType = content.success ? content.data.fileType : undefined;
      const name = displayName(parsed.data.name, fileType);
      files.push({
        name,
        contentType: mimeFor(name),
        downloadUrl: content.success
          ? (content.data.downloadUrl ?? null)
          : null,
      });
      continue;
    }
    if (!parsed.data.name && !parsed.data.contentUrl) continue;
    const name = displayName(parsed.data.name, undefined);
    files.push({ name, contentType: mimeFor(name), downloadUrl: null });
  }
  return files;
}

async function fetchUrl(url: URL): Promise<Response> {
  try {
    return await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
    });
  } catch {
    throw new TeamsFileDownloadError("Teams file download failed.");
  }
}

async function readCapped(
  response: Response,
  maxBytes: number,
): Promise<Uint8Array> {
  const body = response.body;
  if (!body) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > maxBytes) {
      throw new TeamsFileTooLargeError(bytes.byteLength);
    }
    return bytes;
  }
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let overflow = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      total += next.value.byteLength;
      if (total > maxBytes) {
        overflow = total;
        break;
      }
      chunks.push(next.value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  if (overflow > 0) throw new TeamsFileTooLargeError(overflow);
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/**
 * Download a personal-chat file.download.info URL.
 * Stops once the body passes `maxBytes` and never sends the bot token.
 */
export async function downloadTeamsFile(input: {
  downloadUrl: string;
  maxBytes: number;
}): Promise<Uint8Array> {
  let current = assertHttpsUrl(input.downloadUrl);
  for (let hop = 0; hop <= REDIRECT_LIMIT; hop += 1) {
    const response = await fetchUrl(current);
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      await response.body?.cancel().catch(() => undefined);
      if (!location || hop === REDIRECT_LIMIT) {
        throw new TeamsFileDownloadError(
          "Teams file download redirect failed.",
        );
      }
      current = assertHttpsUrl(new URL(location, current).toString());
      continue;
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw new TeamsFileDownloadError("Teams file download failed.");
    }
    const declared = Number(response.headers.get("content-length"));
    if (Number.isFinite(declared) && declared > input.maxBytes) {
      await response.body?.cancel().catch(() => undefined);
      throw new TeamsFileTooLargeError(declared);
    }
    return readCapped(response, input.maxBytes);
  }
  throw new TeamsFileDownloadError("Teams file download redirect failed.");
}
