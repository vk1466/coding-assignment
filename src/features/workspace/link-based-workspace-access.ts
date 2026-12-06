import { nanoid } from "nanoid";

import {
  type Actor,
  readJoinTarget,
  readWorkspaceCookieState,
  type Workspace,
  type WorkspaceAccess,
  WorkspaceAccessError,
  WorkspaceCookieRequiredError,
  type WorkspaceCookieWriter,
} from "@/core/workspace";

import { createWorkspace } from "./create-workspace";
import type { WorkspaceRepository } from "./data/workspace-repository";

const ANONYMOUS_ACTOR: Actor = { kind: "anonymous" };

/**
 * Possession of the workspace id is access. The id is an unguessable nanoid
 * stored in an httpOnly cookie. Opening `/w/<id>` or pasting an id switches
 * the cookie to that workspace.
 *
 * A later membership implementation can replace this class. `canAccess`
 * already receives the actor so user/role checks have a place to land.
 * Until then every actor kind is allowed when the workspace exists.
 */
export class LinkBasedWorkspaceAccess implements WorkspaceAccess {
  constructor(
    private readonly workspaces: WorkspaceRepository,
    private readonly cookies: WorkspaceCookieWriter,
    private readonly createId: () => string = () => nanoid(),
    private readonly now: () => Date = () => new Date(),
  ) {}

  async canAccess(workspaceId: string, actor: Actor): Promise<boolean> {
    const workspace = await this.workspaces.findById(workspaceId);
    if (!workspace) return false;
    switch (actor.kind) {
      case "anonymous":
      case "user":
        return true;
      default:
        return false;
    }
  }

  async resolveWorkspace(request: Request): Promise<Workspace> {
    const join = readJoinTarget(request.url);
    if (join.status === "invalid") {
      throw new WorkspaceAccessError("This workspace link is not valid.", 404);
    }
    if (join.status === "id") {
      return this.join(join.id);
    }

    const cookie = readWorkspaceCookieState(request);
    if (cookie.status === "invalid") {
      throw new WorkspaceAccessError("That workspace link is invalid.", 400);
    }
    if (cookie.status === "id") {
      const existing = await this.workspaces.findById(cookie.id);
      if (existing && (await this.canAccess(existing.id, ANONYMOUS_ACTOR))) {
        return this.touch(existing);
      }
      throw new WorkspaceAccessError("That workspace link is invalid.", 400);
    }

    if (!this.cookies.canSet()) {
      throw new WorkspaceCookieRequiredError();
    }

    const created = await createWorkspace(this.workspaces, {
      createId: this.createId,
      now: this.now,
    });
    this.cookies.setWorkspaceId(created.id);
    return created;
  }

  private async join(workspaceId: string): Promise<Workspace> {
    const existing = await this.workspaces.findById(workspaceId);
    if (!existing || !(await this.canAccess(existing.id, ANONYMOUS_ACTOR))) {
      throw new WorkspaceAccessError("This workspace link is not valid.", 404);
    }
    this.writeCookie(workspaceId);
    return this.touch(existing);
  }

  private writeCookie(workspaceId: string): void {
    if (!this.cookies.canSet()) {
      throw new WorkspaceCookieRequiredError();
    }
    this.cookies.setWorkspaceId(workspaceId);
  }

  private async touch(workspace: Workspace): Promise<Workspace> {
    const lastSeenAt = this.now();
    await this.workspaces.touch(workspace.id, lastSeenAt);
    return { ...workspace, lastSeenAt };
  }
}
