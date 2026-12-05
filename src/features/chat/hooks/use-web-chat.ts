"use client";

import { useChat } from "@ai-sdk/react";
import { useMemo, useState } from "react";

import { createWebChatTransport } from "@/lib/clients/ai-gateway/browser";

export function useWebChat() {
  const [requestId, setRequestId] = useState<string | undefined>();

  const transport = useMemo(
    () =>
      createWebChatTransport({
        onResponse(response) {
          const id = response.headers.get("x-request-id");
          if (id) setRequestId(id);
        },
      }),
    [],
  );

  const chat = useChat({ transport });

  return { ...chat, requestId };
}
