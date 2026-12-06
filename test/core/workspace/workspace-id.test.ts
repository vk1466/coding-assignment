import { describe, expect, it } from "vitest";

import { workspaceIdFromInput } from "@/core/workspace/workspace-id";

const ID = "abcdefghijklmnopqrstu";

describe("workspaceIdFromInput", () => {
  it("reads an id, a path, or a share URL", () => {
    expect(workspaceIdFromInput(`  ${ID}  `)).toBe(ID);
    expect(workspaceIdFromInput(`/w/${ID}`)).toBe(ID);
    expect(workspaceIdFromInput(`https://example.com/w/${ID}`)).toBe(ID);
  });

  it("leaves an invalid draft for the server to reject", () => {
    expect(workspaceIdFromInput("not an id")).toBe("not an id");
  });
});
