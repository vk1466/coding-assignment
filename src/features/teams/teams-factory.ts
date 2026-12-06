import "server-only";

import { sendTeamsMarkdown } from "@/lib/clients/teams";

import { DrizzleTeamsConversationRepository } from "./data/teams-conversation-repository";
import {
  type TeamsDeliveryRecord,
  type TeamsMessageSender,
  TeamsNotifier,
} from "./teams-notifier";
import type { TeamsConversationRepository } from "./types";

let conversations: TeamsConversationRepository | undefined;

export function getTeamsConversationRepository(): TeamsConversationRepository {
  conversations ??= new DrizzleTeamsConversationRepository();
  return conversations;
}

export function createTeamsNotifier(
  messages: TeamsDeliveryRecord,
  sender: TeamsMessageSender = {
    sendMarkdown: sendTeamsMarkdown,
  },
): TeamsNotifier {
  return new TeamsNotifier(messages, sender);
}
