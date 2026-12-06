import { describe, expect, it } from "vitest";

import { parseTeamsCommand, visibleTeamsText } from "@/features/teams/commands";

describe("parseTeamsCommand", () => {
  it("strips a Teams mention and reads new, files, open, and help", () => {
    expect(visibleTeamsText("<at>Bubblegum</at>  files")).toBe("files");
    expect(parseTeamsCommand("<at>Bubblegum</at> new")).toEqual({
      type: "new",
    });
    expect(parseTeamsCommand("NEW")).toEqual({ type: "new" });
    expect(parseTeamsCommand("  Files  ")).toEqual({ type: "files" });
    expect(parseTeamsCommand("<at>Bubblegum</at> FILES")).toEqual({
      type: "files",
    });
    expect(parseTeamsCommand("help")).toEqual({ type: "help" });
    expect(parseTeamsCommand("OPEN")).toEqual({ type: "open", link: "" });
    expect(
      parseTeamsCommand(
        "<at>Bubblegum</at> open https://example.com/w/V1StGXR8_Z5jdHi6B-myT",
      ),
    ).toEqual({
      type: "open",
      link: "https://example.com/w/V1StGXR8_Z5jdHi6B-myT",
    });
    expect(parseTeamsCommand("open V1StGXR8_Z5jdHi6B-myT")).toEqual({
      type: "open",
      link: "V1StGXR8_Z5jdHi6B-myT",
    });
  });

  it("does not treat a sentence as a command", () => {
    expect(parseTeamsCommand("help me total the sales")).toEqual({
      type: "none",
      text: "help me total the sales",
    });
    expect(parseTeamsCommand("new sales report")).toEqual({
      type: "none",
      text: "new sales report",
    });
    expect(parseTeamsCommand("files for last quarter")).toEqual({
      type: "none",
      text: "files for last quarter",
    });
    expect(parseTeamsCommand("<at>Bubblegum</at> what were sales?")).toEqual({
      type: "none",
      text: "what were sales?",
    });
  });
});
