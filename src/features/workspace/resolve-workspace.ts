import "server-only";

import { cookies } from "next/headers";

import {
  type Workspace,
  WORKSPACE_COOKIE,
  WorkspaceCookieRequiredError,
} from "@/core/workspace";

import { createWorkspaceAccess } from "./workspace-factory";

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

function cookieOptions(): {
  httpOnly: true;
  sameSite: "lax";
  secure: boolean;
  path: "/";
  maxAge: number;
} {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ONE_YEAR_SECONDS,
  };
}

function serializeWorkspaceCookie(workspaceId: string): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${WORKSPACE_COOKIE}=${workspaceId}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${String(ONE_YEAR_SECONDS)}${secure}`;
}

/**
 * Page renders cannot set cookies. A missing or stale cookie redirects to
 * the bootstrap route, which creates the workspace and sets the cookie.
 */
export async function resolvePageWorkspace(): Promise<Workspace> {
  const jar = await cookies();
  const current = jar.get(WORKSPACE_COOKIE)?.value;
  const access = createWorkspaceAccess({
    canSet: () => false,
    setWorkspaceId: () => {
      throw new WorkspaceCookieRequiredError();
    },
  });
  return access.resolveWorkspace(
    new Request("https://workspace.internal/", {
      headers: current ? { cookie: `${WORKSPACE_COOKIE}=${current}` } : {},
    }),
  );
}

export async function resolveMutableWorkspace(request: Request): Promise<{
  workspace: Workspace;
  cookieId: string | null;
}> {
  let cookieId: string | null = null;
  const access = createWorkspaceAccess({
    canSet: () => true,
    setWorkspaceId: (id: string) => {
      cookieId = id;
    },
  });
  const workspace = await access.resolveWorkspace(request);
  return { workspace, cookieId };
}

export async function applyWorkspaceCookie(
  response: Response,
  cookieId: string | null,
): Promise<Response> {
  if (!cookieId) return response;
  // Both mechanisms are kept on purpose: `jar.set` covers Next.js' own
  // response merging, and the explicit header covers the copied Response below.
  const jar = await cookies();
  jar.set(WORKSPACE_COOKIE, cookieId, cookieOptions());
  const headers = new Headers(response.headers);
  headers.append("Set-Cookie", serializeWorkspaceCookie(cookieId));
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
