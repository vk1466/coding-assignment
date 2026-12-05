import { isWorkspaceId, WORKSPACE_COOKIE } from "./types";

export function readCookie(
  cookieHeader: string | null,
  name: string,
): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;
    const key = part.slice(0, separator).trim();
    if (key !== name) continue;
    const raw = part.slice(separator + 1).trim();
    try {
      return decodeURIComponent(raw);
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export type JoinTarget =
  { status: "none" } | { status: "invalid" } | { status: "id"; id: string };

/** `/w/<workspaceId>` joins that workspace. Anything else is not a join. */
export function readJoinTarget(url: string): JoinTarget {
  let pathname: string;
  try {
    pathname = new URL(url).pathname;
  } catch {
    return { status: "none" };
  }
  const match = /^\/w\/([^/]+)\/?$/.exec(pathname);
  const raw = match?.[1];
  if (!raw) return { status: "none" };
  let id: string;
  try {
    id = decodeURIComponent(raw);
  } catch {
    return { status: "invalid" };
  }
  if (!isWorkspaceId(id)) return { status: "invalid" };
  return { status: "id", id };
}

export function readWorkspaceCookie(request: Request): string | undefined {
  const value = readCookie(request.headers.get("cookie"), WORKSPACE_COOKIE);
  if (!value || !isWorkspaceId(value)) return undefined;
  return value;
}
