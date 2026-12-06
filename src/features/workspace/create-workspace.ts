import { nanoid } from "nanoid";

import { type Workspace } from "@/core/workspace";

import type { WorkspaceRepository } from "./data/workspace-repository";

/**
 * The same insert the website uses when a browser has no workspace yet.
 * Channels pass the repository; this function owns the id and timestamps.
 */
export async function createWorkspace(
  workspaces: Pick<WorkspaceRepository, "insert">,
  options?: {
    createId?: () => string;
    now?: () => Date;
  },
): Promise<Workspace> {
  const timestamp = options?.now?.() ?? new Date();
  const created: Workspace = {
    id: options?.createId?.() ?? nanoid(),
    createdAt: timestamp,
    lastSeenAt: timestamp,
  };
  await workspaces.insert(created);
  return created;
}
