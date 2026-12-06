import { previewSheetResponse } from "@/features/spreadsheet";
import { withObservability } from "@/lib/observability";

export const GET = withObservability<{
  params: Promise<{ sheetId: string }>;
}>("spreadsheets.preview", async (request, { params }) => {
  const { sheetId } = await params;
  return previewSheetResponse(request, sheetId);
});
