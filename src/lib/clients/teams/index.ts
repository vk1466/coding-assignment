export {
  readTeamsBotConfig,
  receiveTeamsWebhook,
  sendTeamsMarkdown,
  setTeamsIncomingHandler,
  type TeamsBotConfig,
  type TeamsConversationAddress,
  type TeamsIncomingHandler,
  type TeamsReplySession,
} from "./teams-client";
export {
  downloadTeamsFile,
  type TeamsChatScope,
  TeamsFileDownloadError,
  TeamsFileTooLargeError,
  type TeamsInboundFile,
} from "./teams-files";
