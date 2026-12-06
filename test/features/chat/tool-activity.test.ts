import { describe, expect, it } from "vitest";

import { toolActivityFromPart } from "@/features/chat/tool-activity";

describe("toolActivityFromPart", () => {
  it("does not show raw tool error text", () => {
    const activity = toolActivityFromPart({
      type: "tool-querySheets",
      toolCallId: "call-1",
      state: "output-error",
      errorText:
        'Error: column "Order ID" does not exist Do not state numbers from this rejected query.',
      input: { sql: 'select "Order ID" from sheet_data.sales' },
    });
    const rendered = JSON.stringify(activity);
    expect(activity?.label).toBe("Couldn't run that query, trying again");
    expect(rendered).not.toMatch(/does not exist|Do not state numbers|select /);
    expect(activity).not.toHaveProperty("error");
  });
});
