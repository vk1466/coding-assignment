import { deleteSpreadsheetResponse } from "@/features/spreadsheet";
import { withObservability } from "@/lib/observability";

export function DELETE(
  request: Request,
  context: { params: Promise<{ spreadsheetId: string }> },
): Promise<Response> {
  return Promise.resolve(
    withObservability("spreadsheets.delete", async (observed) => {
      const { spreadsheetId } = await context.params;
      return deleteSpreadsheetResponse(observed, spreadsheetId);
    })(request),
  );
}
