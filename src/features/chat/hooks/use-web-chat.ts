"use client";

import { useMemo, useState } from "react";

import { createWebChatTransport } from "@/lib/clients/ai-gateway/browser";
import { useChat } from "@/lib/clients/ai-gateway/react";
import { REQUEST_ID_HEADER } from "@/lib/observability/request-id-header";

export function useWebChat() {
  const [requestId, setRequestId] = useState<string | undefined>();

  const transport = useMemo(
    () =>
      createWebChatTransport({
        onResponse(response) {
          const id = response.headers.get(REQUEST_ID_HEADER);
          if (id) setRequestId(id);
        },
      }),
    [],
  );

  const chat = useChat({ transport });

  const sendMessage: typeof chat.sendMessage = (message, options) => {
    setRequestId(undefined);
    return chat.sendMessage(message, options);
  };

  const regenerate: typeof chat.regenerate = (options) => {
    setRequestId(undefined);
    return chat.regenerate(options);
  };

  return { ...chat, sendMessage, regenerate, requestId };
}
