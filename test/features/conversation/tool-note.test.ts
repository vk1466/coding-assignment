import { describe, expect, it } from "vitest";

import { toolNoteFromResults } from "@/features/conversation/tool-note";

describe("toolNoteFromResults", () => {
  it("uses the supplied summary", () => {
    const note = toolNoteFromResults(
      [{ toolName: "a", output: 1 }, { toolName: " " }, { toolName: "b" }],
      (output) => (output === 1 ? "one" : ""),
    );
    expect(note).toBe("Tools: a (one); b");
  });

  it("returns an empty note without tools and truncates long ones", () => {
    expect(toolNoteFromResults([], () => "")).toBe("");
    const long = toolNoteFromResults(
      Array.from({ length: 50 }, (_, index) => ({
        toolName: `tool_${String(index)}`,
      })),
      () => "",
    );
    expect(long.length).toBe(240);
    expect(long.endsWith("…")).toBe(true);
  });
});
