import { describe, expect, it } from "vitest";

import { parseTeamsCommand, visibleTeamsText } from "@/features/teams/commands";

describe("parseTeamsCommand", () => {
  it("strips a Teams mention and reads link, unlink, help, and status", () => {
    expect(visibleTeamsText("<at>Bubblegum</at>  link abc")).toBe("link abc");
    expect(parseTeamsCommand("<at>Bubblegum</at> link workspace-1")).toEqual({
      type: "link",
      workspace: "workspace-1",
    });
    expect(parseTeamsCommand("LINK")).toEqual({ type: "link", workspace: "" });
    expect(parseTeamsCommand("Unlink")).toEqual({ type: "unlink" });
    expect(parseTeamsCommand("help")).toEqual({ type: "help" });
    expect(parseTeamsCommand("STATUS")).toEqual({ type: "help" });
    expect(parseTeamsCommand("<at>Bubblegum</at> new Sales")).toEqual({
      type: "new",
      name: "Sales",
    });
    expect(parseTeamsCommand("NEW")).toEqual({ type: "new", name: "" });
    expect(parseTeamsCommand("new Q4 pipeline")).toEqual({
      type: "new",
      name: "Q4 pipeline",
    });
  });

  it("keeps a share link and does not treat a sentence as a command", () => {
    expect(
      parseTeamsCommand("link https://example.com/w/V1StGXR8_Z5jdHi6B-myT"),
    ).toEqual({
      type: "link",
      workspace: "https://example.com/w/V1StGXR8_Z5jdHi6B-myT",
    });
    expect(parseTeamsCommand("help me total the sales")).toEqual({
      type: "none",
      text: "help me total the sales",
    });
    expect(parseTeamsCommand("unlink this workspace")).toEqual({
      type: "none",
      text: "unlink this workspace",
    });
  });
});
