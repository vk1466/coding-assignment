import type { SpreadsheetStore } from "../spreadsheet-store";
import { NeonSpreadsheetStore } from "./neon-spreadsheet-store";

let store: SpreadsheetStore | undefined;

export function getSpreadsheetStore(): SpreadsheetStore {
  store ??= new NeonSpreadsheetStore();
  return store;
}
