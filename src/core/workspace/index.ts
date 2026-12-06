export {
  type Actor,
  isWorkspaceId,
  type Workspace,
  WORKSPACE_COOKIE,
  WORKSPACE_ID_PATTERN,
  type WorkspaceAccess,
  WorkspaceAccessError,
  WorkspaceCookieRequiredError,
  type WorkspaceCookieWriter,
} from "./types";
export {
  readJoinTarget,
  readWorkspaceCookie,
  readWorkspaceCookieState,
  type WorkspaceCookieState,
  workspaceIdFromInput,
} from "./workspace-id";
