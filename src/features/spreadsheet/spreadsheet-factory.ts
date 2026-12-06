import "server-only";

import { DrizzleSpreadsheetRepository } from "./data/spreadsheet-repository";
import { SpreadsheetService } from "./spreadsheet-service";

let service: SpreadsheetService | undefined;

export function getSpreadsheetService(): SpreadsheetService {
  service ??= new SpreadsheetService(new DrizzleSpreadsheetRepository());
  return service;
}
