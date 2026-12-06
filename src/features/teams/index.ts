import "server-only";

import { sendTeamsMarkdown } from "@/lib/clients/teams";

import { handleTeamsWebhook } from "./handle-teams-webhook";
import {
  type TeamsDeliveryRecord,
  type TeamsMessageSender,
  TeamsNotifier,
} from "./teams-notifier";

export function createTeamsNotifier(
  messages: TeamsDeliveryRecord,
  sender: TeamsMessageSender = {
    sendMarkdown: sendTeamsMarkdown,
  },
): TeamsNotifier {
  return new TeamsNotifier(messages, sender);
}

export { handleTeamsWebhook };
