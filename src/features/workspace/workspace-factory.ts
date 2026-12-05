import "server-only";

import {
  type WorkspaceAccess,
  type WorkspaceCookieWriter,
} from "@/core/workspace";

import {
  DrizzleWorkspaceRepository,
  type WorkspaceRepository,
} from "./data/workspace-repository";
import { LinkBasedWorkspaceAccess } from "./link-based-workspace-access";

export function createWorkspaceAccess(
  cookies: WorkspaceCookieWriter,
): WorkspaceAccess {
  return new LinkBasedWorkspaceAccess(
    new DrizzleWorkspaceRepository(),
    cookies,
  );
}

export function getWorkspaceRepository(): WorkspaceRepository {
  return new DrizzleWorkspaceRepository();
}
