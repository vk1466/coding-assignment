import { describe, expect, it } from "vitest";

import { resolveTeamsTurn } from "./resolve-teams-turn";
import type {
  TeamsConversationLink,
  TeamsConversationRepository,
  TeamsConversationTarget,
} from "./types";

const WORKSPACE_ID = "V1StGXR8_Z5jdHi6B-myT";
const NOW = new Date("2026-12-05T20:00:00.000Z");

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
  links: MemoryLinks,
  text: string,
  extras?: { hasFiles?: boolean; sheets?: string[] },
) {
  return {
    text,
    hasFiles: extras?.hasFiles ?? false,
    existing: links.row,
    conversation,
    workspaces: {
      findById: (id: string) =>
        Promise.resolve(id === WORKSPACE_ID ? { id } : null),
    },
    sheetNames: () => Promise.resolve(extras?.sheets ?? ["sales", "inventory"]),
    links,
    now: NOW,
  };
}

describe("resolveTeamsTurn", () => {
  it("explains how to link when the conversation has no workspace", async () => {
    const links = new MemoryLinks();
    const turn = await resolveTeamsTurn(input(links, "what were sales?"));
    expect(turn.action).toBe("reply");
    if (turn.action === "reply") {
      expect(turn.text).toContain("not linked");
      expect(turn.text).toContain("/w/<id>");
      expect(turn.text).toContain("coding-assignment-topaz.vercel.app");
    }
    expect(links.row).toBeNull();
  });

  it("links a workspace id or share link and replaces an existing link", async () => {
    const links = new MemoryLinks();
    const missing = await resolveTeamsTurn(
      input(links, "link not-a-workspace"),
    );
    expect(missing).toMatchObject({ action: "reply" });
    if (missing.action === "reply") {
      expect(missing.text).toContain("not a workspace id");
    }

    const unknown = await resolveTeamsTurn(
      input(links, "link Abcdefghij1234567890_"),
    );
    expect(unknown.action).toBe("reply");
    if (unknown.action === "reply") {
      expect(unknown.text).toContain("No workspace exists");
    }

    const linked = await resolveTeamsTurn(
      input(links, `link https://example.com/w/${WORKSPACE_ID}`, {
        sheets: ["sales"],
      }),
    );
    expect(linked).toMatchObject({ action: "reply" });
    if (linked.action === "reply") {
      expect(linked.text).toContain(WORKSPACE_ID);
      expect(linked.text).toContain("Sheets: sales");
    }
    expect(links.row).toMatchObject({
      ...conversation,
      workspaceId: WORKSPACE_ID,
      linkedAt: NOW,
    });
  });

  it("shows status for the linked workspace and unlinks it", async () => {
    const links = new MemoryLinks();
    await resolveTeamsTurn(input(links, `link ${WORKSPACE_ID}`));
    const status = await resolveTeamsTurn(
      input(links, "status", { sheets: ["sales", "inventory"] }),
    );
    expect(status.action).toBe("reply");
    if (status.action === "reply") {
      expect(status.text).toContain(`Linked workspace: ${WORKSPACE_ID}`);
      expect(status.text).toContain("sales, inventory");
    }

    const agent = await resolveTeamsTurn(input(links, "total sales by region"));
    expect(agent).toEqual({
      action: "agent",
      workspaceId: WORKSPACE_ID,
      text: "total sales by region",
    });

    const removed = await resolveTeamsTurn(input(links, "unlink"));
    expect(removed).toMatchObject({ action: "reply" });
    if (removed.action === "reply") {
      expect(removed.text).toContain("Unlinked");
    }
    expect(links.row).toBeNull();

    const again = await resolveTeamsTurn(input(links, "what were sales?"));
    expect(again.action).toBe("reply");
  });

  it("sends file uploads to the website instead of the agent", async () => {
    const links = new MemoryLinks();
    await resolveTeamsTurn(input(links, `link ${WORKSPACE_ID}`));
    const turn = await resolveTeamsTurn(
      input(links, "please add this", { hasFiles: true }),
    );
    expect(turn.action).toBe("reply");
    if (turn.action === "reply") {
      expect(turn.text).toContain("Uploads are done on the website");
      expect(turn.text).toContain(`/w/${WORKSPACE_ID}`);
    }
  });
});
