import "server-only";

import { z } from "zod";

import {
  WORKSPACE_COOKIE,
  WORKSPACE_ID_PATTERN,
  WorkspaceAccessError,
} from "@/core/workspace";
import { getRequestContext } from "@/lib/observability";

import {
  applyWorkspaceCookie,
  resolveMutableWorkspace,
} from "./resolve-workspace";

const SwitchWorkspaceSchema = z.object({
  workspaceId: z.string().regex(WORKSPACE_ID_PATTERN),
});

function requestId(): string {
  return getRequestContext()?.requestId ?? "unknown";
}

function withoutWorkspaceCookie(request: Request): Request {
  const headers = new Headers(request.headers);
  const raw = headers.get("cookie");
  if (!raw) return request;
  const kept = raw
    .split(";")
    .map((part) => part.trim())
    .filter(
      (part) => part.length > 0 && !part.startsWith(`${WORKSPACE_COOKIE}=`),
    );
  if (kept.length === 0) headers.delete("cookie");
  else headers.set("cookie", kept.join("; "));
  return new Request(request.url, { headers });
}

function redirectHome(
  request: Request,
  cookieId: string | null,
  notice?: string,
): Promise<Response> {
  const location = new URL("/", request.url);
  if (notice) location.searchParams.set("notice", notice);
  const headers = new Headers({
    Location: location.toString(),
    "Cache-Control": "no-store",
  });
  return applyWorkspaceCookie(
    new Response(null, { status: 303, headers }),
    cookieId,
  );
}

export async function bootstrapWorkspaceResponse(
  request: Request,
): Promise<Response> {
  try {
    const { cookieId } = await resolveMutableWorkspace(request);
    return await redirectHome(request, cookieId);
  } catch (error) {
    if (!(error instanceof WorkspaceAccessError)) throw error;
    const { cookieId } = await resolveMutableWorkspace(
      withoutWorkspaceCookie(request),
    );
    return redirectHome(request, cookieId, "invalid-workspace");
  }
}

export async function joinWorkspaceResponse(
  request: Request,
): Promise<Response> {
  try {
    const { cookieId } = await resolveMutableWorkspace(request);
    return await redirectHome(request, cookieId);
  } catch (error) {
    if (error instanceof WorkspaceAccessError) {
      return new Response(error.message, {
        status: error.status,
        headers: { "content-type": "text/plain; charset=utf-8" },
      });
    }
    throw error;
  }
}

export async function switchWorkspaceResponse(
  request: Request,
): Promise<Response> {
  const id = requestId();
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Invalid JSON body", requestId: id },
      { status: 400 },
    );
  }

  const parsed = SwitchWorkspaceSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: "Enter a valid workspace id.", requestId: id },
      { status: 400 },
    );
  }

  const url = new URL(`/w/${parsed.data.workspaceId}`, request.url);
  const joinRequest = new Request(url, { headers: request.headers });
  try {
    const { workspace, cookieId } = await resolveMutableWorkspace(joinRequest);
    return await applyWorkspaceCookie(
      Response.json({ workspaceId: workspace.id }),
      cookieId,
    );
  } catch (error) {
    if (error instanceof WorkspaceAccessError) {
      return Response.json(
        { error: error.message, requestId: id },
        { status: error.status },
      );
    }
    throw error;
  }
}
