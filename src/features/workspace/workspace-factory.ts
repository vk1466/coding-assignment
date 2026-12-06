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

let repository: WorkspaceRepository | undefined;

/** Lazy singleton. */
export function getWorkspaceRepository(): WorkspaceRepository {
  repository ??= new DrizzleWorkspaceRepository();
  return repository;
}

/** Access is built per request because the cookie writer is request-scoped. */
export function createWorkspaceAccess(
  cookies: WorkspaceCookieWriter,
): WorkspaceAccess {
  return new LinkBasedWorkspaceAccess(getWorkspaceRepository(), cookies);
}
