import { deleteSpreadsheetResponse } from "@/features/spreadsheet";
import { withObservability } from "@/lib/observability";

export const DELETE = withObservability<{
  params: Promise<{ spreadsheetId: string }>;
}>("spreadsheets.delete", async (request, { params }) => {
  const { spreadsheetId } = await params;
  return deleteSpreadsheetResponse(request, spreadsheetId);
});
