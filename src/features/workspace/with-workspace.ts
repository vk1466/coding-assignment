import "server-only";

import { UserFacingError } from "@/core/errors";
import { toPublicError } from "@/core/public-error";
import type { Workspace } from "@/core/workspace";
import { currentRequestId, jsonError } from "@/lib/http/route-responses";

import {
  applyWorkspaceCookie,
  resolveMutableWorkspace,
} from "./resolve-workspace";

export interface WorkspaceRequestContext {
  workspace: Workspace;
  requestId: string;
}

/**
 * Resolves the caller's workspace, runs the handler, applies the workspace
 * cookie to its response, and maps a UserFacingError to `{ error, requestId }`.
 */
export async function withWorkspace(
  request: Request,
  handler: (context: WorkspaceRequestContext) => Promise<Response> | Response,
): Promise<Response> {
  try {
    const { workspace, cookieId } = await resolveMutableWorkspace(request);
    const response = await handler({
      workspace,
      requestId: currentRequestId(),
    });
    return await applyWorkspaceCookie(response, cookieId);
  } catch (error) {
    if (error instanceof UserFacingError) {
      return jsonError(toPublicError(error), error.status);
    }
    throw error;
  }
}
