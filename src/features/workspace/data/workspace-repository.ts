import { eq } from "drizzle-orm";

import { type Workspace } from "@/core/workspace";
import { getDb, workspaces } from "@/lib/clients/neon";

export interface WorkspaceRepository {
  findById(id: string): Promise<Workspace | null>;
  insert(workspace: Workspace): Promise<void>;
  touch(id: string, lastSeenAt: Date): Promise<void>;
}

export class DrizzleWorkspaceRepository implements WorkspaceRepository {
  async findById(id: string): Promise<Workspace | null> {
    const rows = await getDb()
      .select()
      .from(workspaces)
      .where(eq(workspaces.id, id))
      .limit(1);
    const row = rows[0];
    if (!row) return null;
    return {
      id: row.id,
      createdAt: row.createdAt,
      lastSeenAt: row.lastSeenAt,
    };
  }

  async insert(workspace: Workspace): Promise<void> {
    await getDb().insert(workspaces).values({
      id: workspace.id,
      createdAt: workspace.createdAt,
      lastSeenAt: workspace.lastSeenAt,
    });
  }

  async touch(id: string, lastSeenAt: Date): Promise<void> {
    await getDb()
      .update(workspaces)
      .set({ lastSeenAt })
      .where(eq(workspaces.id, id));
  }
}
