import { createChannelRegistry } from "@/core/channel-notifier";
import { registerDecisionSheetCatalog } from "@/core/decisions";
import {
  registerChannelRegistry,
  registerSchedulerChatTools,
  WebInboxNotifier,
} from "@/features/scheduler";
import {
  loadDecisionSheets,
  registerSpreadsheetChatTools,
} from "@/features/spreadsheet";
import { createTeamsNotifier } from "@/features/teams";

/**
 * The one composition root. Features never import each other to register
 * tools or channels; this file does. Every entry point must load it:
 * the chat and Teams routes import it, and `instrumentation.ts` imports it
 * so the workflow step (which has no route file of ours) is wired too.
 * Safe to run more than once.
 */
export function wireApp(): void {
  registerSpreadsheetChatTools();
  registerSchedulerChatTools();
  registerDecisionSheetCatalog(loadDecisionSheets);
  registerChannelRegistry((messages) =>
    createChannelRegistry({
      web: new WebInboxNotifier(messages),
      teams: createTeamsNotifier(messages),
    }),
  );
}

wireApp();
