import { previewSheetResponse } from "@/features/spreadsheet";
import { withObservability } from "@/lib/observability";

export function GET(
  request: Request,
  context: { params: Promise<{ sheetId: string }> },
): Promise<Response> {
  return Promise.resolve(
    withObservability("spreadsheets.preview", async (observed) => {
      const { sheetId } = await context.params;
      return previewSheetResponse(observed, sheetId);
    })(request),
  );
}
