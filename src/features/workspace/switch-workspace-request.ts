import { readApiError } from "@/lib/http/read-api-error";

export async function requestWorkspaceSwitch(
  workspaceId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const response = await fetch("/api/workspace/switch", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ workspaceId }),
    });
    if (!response.ok) {
      return {
        ok: false,
        error: await readApiError(response, "Could not switch workspace."),
      };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not switch workspace." };
  }
}
