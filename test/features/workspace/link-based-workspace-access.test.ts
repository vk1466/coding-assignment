import { describe, expect, it } from "vitest";

import {
  type Workspace,
  WORKSPACE_COOKIE,
  WorkspaceAccessError,
  WorkspaceCookieRequiredError,
  type WorkspaceCookieWriter,
} from "@/core/workspace";
import type { WorkspaceRepository } from "@/features/workspace/data/workspace-repository";
import { LinkBasedWorkspaceAccess } from "@/features/workspace/link-based-workspace-access";

function workspaceId(n: number): string {
  return `w${String(n).padStart(20, "0")}`;
}

class MemoryWorkspaces implements WorkspaceRepository {
  readonly rows = new Map<string, Workspace>();

  findById(id: string): Promise<Workspace | null> {
    return Promise.resolve(this.rows.get(id) ?? null);
  }

  insert(workspace: Workspace): Promise<void> {
    this.rows.set(workspace.id, workspace);
    return Promise.resolve();
  }

  touch(id: string, lastSeenAt: Date): Promise<void> {
    const row = this.rows.get(id);
    if (!row) throw new Error(`missing workspace ${id}`);
    this.rows.set(id, { ...row, lastSeenAt });
    return Promise.resolve();
  }
}

function writer(canSet: boolean): WorkspaceCookieWriter & { ids: string[] } {
  const ids: string[] = [];
  return {
    ids,
    canSet: () => canSet,
    setWorkspaceId: (id: string) => {
      ids.push(id);
    },
  };
}

function request(url: string, cookie?: string): Request {
  return new Request(url, {
    headers: cookie ? { cookie: `${WORKSPACE_COOKIE}=${cookie}` } : {},
  });
}

describe("LinkBasedWorkspaceAccess", () => {
  it("creates a workspace and sets the cookie when the browser has none", async () => {
    const store = new MemoryWorkspaces();
    const cookies = writer(true);
    const access = new LinkBasedWorkspaceAccess(
      store,
      cookies,
      () => workspaceId(0),
      () => new Date("2024-01-01T00:00:00Z"),
    );

    const workspace = await access.resolveWorkspace(
      request("https://app.example/"),
    );

    expect(workspace.id).toBe(workspaceId(0));
    expect(cookies.ids).toEqual([workspaceId(0)]);
    expect(store.rows.size).toBe(1);
    expect(await access.canAccess(workspace.id, { kind: "anonymous" })).toBe(
      true,
    );
    expect(
      await access.canAccess(workspace.id, {
        kind: "user",
        userId: "user_1",
      }),
    ).toBe(true);
  });

  it("reuses the cookie workspace and updates last seen", async () => {
    const store = new MemoryWorkspaces();
    const existing: Workspace = {
      id: workspaceId(7),
      createdAt: new Date("2024-01-01T00:00:00Z"),
      lastSeenAt: new Date("2024-01-01T00:00:00Z"),
    };
    await store.insert(existing);
    const seen = new Date("2024-06-01T00:00:00Z");
    const cookies = writer(false);
    const access = new LinkBasedWorkspaceAccess(
      store,
      cookies,
      () => workspaceId(99),
      () => seen,
    );

    const workspace = await access.resolveWorkspace(
      request("https://app.example/", existing.id),
    );

    expect(workspace.id).toBe(existing.id);
    expect(workspace.lastSeenAt).toEqual(seen);
    expect(cookies.ids).toEqual([]);
    expect(store.rows.size).toBe(1);
  });

  it("does not create a workspace during render when the cookie cannot be set", async () => {
    const store = new MemoryWorkspaces();
    const access = new LinkBasedWorkspaceAccess(store, writer(false), () =>
      workspaceId(1),
    );

    await expect(
      access.resolveWorkspace(request("https://app.example/")),
    ).rejects.toBeInstanceOf(WorkspaceCookieRequiredError);
    expect(store.rows.size).toBe(0);
  });

  it("joins an existing workspace from /w/<id> and replaces the cookie", async () => {
    const store = new MemoryWorkspaces();
    const shared = workspaceId(3);
    await store.insert({
      id: shared,
      createdAt: new Date("2024-01-01T00:00:00Z"),
      lastSeenAt: new Date("2024-01-01T00:00:00Z"),
    });
    const cookies = writer(true);
    const access = new LinkBasedWorkspaceAccess(
      store,
      cookies,
      () => workspaceId(8),
      () => new Date("2024-07-01T00:00:00Z"),
    );

    const workspace = await access.resolveWorkspace(
      request(`https://app.example/w/${shared}`, workspaceId(1)),
    );

    expect(workspace.id).toBe(shared);
    expect(cookies.ids).toEqual([shared]);
    expect(store.rows.size).toBe(1);
  });

  it("does not mint a workspace for an invalid cookie", async () => {
    const store = new MemoryWorkspaces();
    const cookies = writer(true);
    const access = new LinkBasedWorkspaceAccess(store, cookies, () =>
      workspaceId(1),
    );

    await expect(
      access.resolveWorkspace(request("https://app.example/", "not-valid")),
    ).rejects.toMatchObject({
      status: 400,
      message: "That workspace link is invalid.",
    });
    await expect(
      access.resolveWorkspace(request("https://app.example/", workspaceId(4))),
    ).rejects.toMatchObject({ status: 400 });
    expect(store.rows.size).toBe(0);
    expect(cookies.ids).toEqual([]);
  });

  it("rejects an unknown or malformed share link", async () => {
    const store = new MemoryWorkspaces();
    const access = new LinkBasedWorkspaceAccess(store, writer(true), () =>
      workspaceId(1),
    );

    await expect(
      access.resolveWorkspace(
        request(`https://app.example/w/${workspaceId(4)}`),
      ),
    ).rejects.toBeInstanceOf(WorkspaceAccessError);
    await expect(
      access.resolveWorkspace(request("https://app.example/w/not-an-id")),
    ).rejects.toBeInstanceOf(WorkspaceAccessError);
    expect(store.rows.size).toBe(0);
    expect(await access.canAccess(workspaceId(4), { kind: "anonymous" })).toBe(
      false,
    );
  });
});
