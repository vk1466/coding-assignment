import "server-only";

import { DrizzleTeamsConversationRepository } from "./data/teams-conversation-repository";
import type { TeamsConversationRepository } from "./types";

let links: TeamsConversationRepository | undefined;

export function getTeamsConversationRepository(): TeamsConversationRepository {
  links ??= new DrizzleTeamsConversationRepository();
  return links;
}
