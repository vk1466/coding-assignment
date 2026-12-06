import { describe, expect, it } from "vitest";

import { resolveTeamsTurn } from "@/features/teams/resolve-teams-turn";
import type { TeamsListedSheet } from "@/features/teams/teams-replies";
import type {
  TeamsConversationLink,
  TeamsConversationRepository,
  TeamsConversationTarget,
} from "@/features/teams/types";

const WORKSPACE_ID = "V1StGXR8_Z5jdHi6B-myT";
const OTHER_ID = "Abcdefghij1234567890_";
const NOW = new Date("2026-12-05T20:00:00.000Z");
const APP_ORIGIN = "https://coding-assignment-topaz.vercel.app";

const SHEETS: TeamsListedSheet[] = [
  {
    fileName: "sales.csv",
    sheetName: "sales",
    rowCount: 1200,
    columnCount: 8,
  },
];

const conversation: TeamsConversationTarget = {
  serviceUrl: "https://smba.trafficmanager.net/teams/",
  conversationId: "19:abc@thread.tacv2",
  tenantId: "tenant-1",
  botId: "28:bot",
};

class MemoryLinks implements TeamsConversationRepository {
  row: TeamsConversationLink | null = null;

  findByConversationId(): Promise<TeamsConversationLink | null> {
    return Promise.resolve(this.row);
  }

  link(link: TeamsConversationLink): Promise<void> {
    this.row = link;
    return Promise.resolve();
  }

  unlink(): Promise<boolean> {
    const had = this.row !== null;
    this.row = null;
    return Promise.resolve(had);
  }
}

function input(
  teamsConversations: MemoryLinks,
  text: string,
  extras?: { sheets?: TeamsListedSheet[]; knownIds?: string[] },
) {
  const known = new Set(extras?.knownIds ?? [WORKSPACE_ID]);
  return {
    text,
    existing: teamsConversations.row,
    conversation,
    workspaces: {
      findById: (id: string) => Promise.resolve(known.has(id) ? { id } : null),
    },
    sheets: () => Promise.resolve(extras?.sheets ?? SHEETS),
    teamsConversations,
    createWorkspace: (): Promise<{ id: string }> =>
      Promise.reject(new Error("createWorkspace was not expected")),
    now: NOW,
  };
}

describe("resolveTeamsTurn", () => {
  it("explains how to start when the conversation has no workspace", async () => {
    const teamsConversations = new MemoryLinks();
    const turn = await resolveTeamsTurn(
      input(teamsConversations, "what were sales?"),
    );
    expect(turn.action).toBe("reply");
    if (turn.action === "reply") {
      expect(turn.text).toContain("not linked");
      expect(turn.text).toContain("new");
      expect(turn.text).toContain("open");
      expect(turn.command).toBeUndefined();
    }
    expect(teamsConversations.row).toBeNull();
  });

  it("creates a workspace with new and keeps the previous share link", async () => {
    const teamsConversations = new MemoryLinks();
    const created = await resolveTeamsTurn({
      ...input(teamsConversations, "<at>Bubblegum</at> NEW"),
      createWorkspace: () => Promise.resolve({ id: "created-workspace-1" }),
    });
    expect(created).toMatchObject({
      action: "reply",
      command: { name: "new", outcome: "ok" },
    });
    if (created.action === "reply") {
      expect(created.text).toContain("Started a fresh workspace");
      expect(created.text).toContain(`${APP_ORIGIN}/w/created-workspace-1`);
      expect(created.text).not.toContain("Previous workspace");
      expect(created.text).not.toContain("Workspace id:");
    }
    expect(teamsConversations.row).toMatchObject({
      ...conversation,
      workspaceId: "created-workspace-1",
      linkedAt: NOW,
    });

    const switched = await resolveTeamsTurn({
      ...input(teamsConversations, "new"),
      createWorkspace: () => Promise.resolve({ id: "created-workspace-2" }),
    });
    expect(switched.action).toBe("reply");
    if (switched.action === "reply") {
      expect(switched.text).toContain("Started a fresh workspace");
      expect(switched.text).toContain(`${APP_ORIGIN}/w/created-workspace-1`);
      expect(switched.text).toContain("Scheduled reminders stay");
      expect(switched.text).not.toContain("Workspace id:");
    }
    expect(teamsConversations.row?.workspaceId).toBe("created-workspace-2");
  });

  it("lists files and says how to attach a spreadsheet when there are none", async () => {
    const teamsConversations = new MemoryLinks();
    teamsConversations.row = {
      ...conversation,
      workspaceId: WORKSPACE_ID,
      linkedAt: NOW,
    };
    const listed = await resolveTeamsTurn(
      input(teamsConversations, "files", { sheets: SHEETS }),
    );
    expect(listed).toMatchObject({
      action: "reply",
      command: { name: "files", outcome: "ok" },
    });
    if (listed.action === "reply") {
      expect(listed.text).toContain("sales.csv / sales: 1,200 rows, 8 columns");
      expect(listed.text).not.toContain(WORKSPACE_ID);
    }

    const empty = await resolveTeamsTurn(
      input(teamsConversations, "<at>Bubblegum</at> FILES", { sheets: [] }),
    );
    expect(empty.action).toBe("reply");
    if (empty.action === "reply") {
      expect(empty.text).toContain("No files");
      expect(empty.text).toContain("CSV");
      expect(empty.text).toContain("XLSX");
    }

    const unlinked = new MemoryLinks();
    const missing = await resolveTeamsTurn(input(unlinked, "files"));
    expect(missing).toMatchObject({
      action: "reply",
      command: { name: "files", outcome: "unlinked" },
    });
  });

  it("opens a share link or token and rejects an invalid link", async () => {
    const teamsConversations = new MemoryLinks();
    teamsConversations.row = {
      ...conversation,
      workspaceId: "previous-workspace",
      linkedAt: NOW,
    };

    const invalid = await resolveTeamsTurn(
      input(teamsConversations, "open not-a-workspace"),
    );
    expect(invalid).toMatchObject({
      action: "reply",
      command: { name: "open", outcome: "invalid" },
    });
    if (invalid.action === "reply") {
      expect(invalid.text).toContain("doesn't match a workspace");
      expect(invalid.text).not.toContain("not-a-workspace");
    }
    expect(teamsConversations.row).toMatchObject({
      workspaceId: "previous-workspace",
    });

    const unknown = await resolveTeamsTurn(
      input(teamsConversations, `open ${OTHER_ID}`),
    );
    expect(unknown).toMatchObject({
      action: "reply",
      command: { name: "open", outcome: "invalid" },
    });
    if (unknown.action === "reply" && invalid.action === "reply") {
      expect(unknown.text).toBe(invalid.text);
    }
    expect(teamsConversations.row).toMatchObject({
      workspaceId: "previous-workspace",
    });

    const opened = await resolveTeamsTurn(
      input(
        teamsConversations,
        `<at>Bubblegum</at> open ${APP_ORIGIN}/w/${WORKSPACE_ID}`,
        { sheets: SHEETS },
      ),
    );
    expect(opened).toMatchObject({
      action: "reply",
      command: { name: "open", outcome: "ok" },
    });
    if (opened.action === "reply") {
      expect(opened.text).toContain("Switched this chat");
      expect(opened.text).toContain("sales.csv / sales: 1,200 rows, 8 columns");
      expect(opened.text).not.toContain("Workspace id:");
    }
    expect(teamsConversations.row).toMatchObject({
      ...conversation,
      workspaceId: WORKSPACE_ID,
      linkedAt: NOW,
    });
  });

  it("lists commands for help and still sends other text to the agent", async () => {
    const teamsConversations = new MemoryLinks();
    teamsConversations.row = {
      ...conversation,
      workspaceId: WORKSPACE_ID,
      linkedAt: NOW,
    };
    const help = await resolveTeamsTurn(input(teamsConversations, "HELP"));
    expect(help).toMatchObject({
      action: "reply",
      command: { name: "help", outcome: "ok" },
    });
    if (help.action === "reply") {
      expect(help.text).toContain("new");
      expect(help.text).toContain("files");
      expect(help.text).toContain("open <link>");
    }

    const agent = await resolveTeamsTurn(
      input(teamsConversations, "total sales by region"),
    );
    expect(agent).toEqual({
      action: "agent",
      workspaceId: WORKSPACE_ID,
      text: "total sales by region",
    });

    const mentioned = await resolveTeamsTurn(
      input(teamsConversations, "<at>Bubblegum</at> help me total the sales"),
    );
    expect(mentioned).toEqual({
      action: "agent",
      workspaceId: WORKSPACE_ID,
      text: "help me total the sales",
    });
  });
});
