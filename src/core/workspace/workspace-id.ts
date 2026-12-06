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

/** A workspace id, `/w/<id>`, or a full share URL. Anything else is returned trimmed. */
export function workspaceIdFromInput(value: string): string {
  const trimmed = value.trim();
  const asUrl = readJoinTarget(trimmed);
  if (asUrl.status === "id") return asUrl.id;
  const path = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  const asPath = readJoinTarget(`https://workspace.local${path}`);
  if (asPath.status === "id") return asPath.id;
  return trimmed;
}

export type WorkspaceCookieState =
  { status: "absent" } | { status: "invalid" } | { status: "id"; id: string };

/** Distinguishes a missing cookie from one that is present but not a workspace id. */
export function readWorkspaceCookieState(
  request: Request,
): WorkspaceCookieState {
  const value = readCookie(request.headers.get("cookie"), WORKSPACE_COOKIE);
  if (value === undefined) return { status: "absent" };
  if (!isWorkspaceId(value)) return { status: "invalid" };
  return { status: "id", id: value };
}

export function readWorkspaceCookie(request: Request): string | undefined {
  const state = readWorkspaceCookieState(request);
  return state.status === "id" ? state.id : undefined;
}
