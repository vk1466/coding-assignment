import { DefaultChatTransport, type UIMessage } from "ai";

export interface WebChatTransportHandlers {
  onResponse: (response: Response) => void;
}

/**
 * Browser-only chat transport. Kept out of the server client module so the
 * web UI does not pull env parsing or the gateway singleton into the client
 * bundle. The server singleton lives in `./ai-gateway-client`.
 */
export function createWebChatTransport(
  handlers: WebChatTransportHandlers,
): DefaultChatTransport<UIMessage> {
  return new DefaultChatTransport({
    api: "/api/chat",
    body: {
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    },
    fetch: async (input, init) => {
      const response = await fetch(input, init);
      handlers.onResponse(response);
      return response;
    },
  });
}
