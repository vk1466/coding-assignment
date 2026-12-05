/**
 * Workspace access is the only gate for spreadsheets, and later for chats
 * and schedules. Login is not built yet. `Actor` is here so a Microsoft
 * user can slot in without changing callers.
 */
export type Actor = { kind: "anonymous" } | { kind: "user"; userId: string };

export interface Workspace {
  id: string;
  createdAt: Date;
  lastSeenAt: Date;
}

export interface WorkspaceRepository {
  findById(id: string): Promise<Workspace | null>;
  insert(workspace: Workspace): Promise<void>;
  touch(id: string, lastSeenAt: Date): Promise<void>;
}

/**
 * Writes the workspace cookie. Page renders pass a writer that cannot set
 * cookies (Next.js only allows that in a Route Handler or Server Action).
 */
export interface WorkspaceCookieWriter {
  canSet(): boolean;
  setWorkspaceId(workspaceId: string): void;
}

export interface WorkspaceAccess {
  resolveWorkspace(request: Request): Promise<Workspace>;
  canAccess(workspaceId: string, actor: Actor): Promise<boolean>;
}

export class WorkspaceAccessError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "WorkspaceAccessError";
    this.status = status;
  }
}

/** Thrown when resolving a workspace would need to set the cookie. */
export class WorkspaceCookieRequiredError extends Error {
  constructor() {
    super("Workspace cookie is required");
    this.name = "WorkspaceCookieRequiredError";
  }
}

export const WORKSPACE_COOKIE = "workspace_id";

/** nanoid's default size and URL-safe alphabet. */
export const WORKSPACE_ID_PATTERN = /^[A-Za-z0-9_-]{21}$/;

export function isWorkspaceId(value: string): boolean {
  return WORKSPACE_ID_PATTERN.test(value);
}
