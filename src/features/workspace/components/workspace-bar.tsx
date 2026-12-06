"use client";

import { Check, Link } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { workspaceIdFromInput } from "@/core/workspace";

import { requestWorkspaceSwitch } from "../switch-workspace-request";

export function WorkspaceBar({
  workspaceId,
  onError,
}: {
  workspaceId: string;
  /** Receives a switch failure message, or null when a new switch starts. */
  onError: (message: string | null) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const router = useRouter();

  async function switchWorkspace(nextId: string): Promise<void> {
    onError(null);
    setPending(true);
    const result = await requestWorkspaceSwitch(nextId);
    setPending(false);
    if (result.ok) router.refresh();
    else onError(result.error);
  }

  async function copyLink(): Promise<void> {
    const url = `${window.location.origin}/w/${workspaceId}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      return;
    }
    setCopied(true);
    window.setTimeout(() => {
      setCopied(false);
    }, 2000);
  }

  return (
    <div className="flex flex-col gap-3 border-b px-3 py-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-muted-foreground text-xs">Workspace</p>
          <p className="truncate font-mono text-xs" title={workspaceId}>
            {workspaceId}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void copyLink();
            }}
          >
            {copied ? <Check /> : <Link />}
            {copied ? "Copied" : "Copy share link"}
          </Button>
        </div>
      </div>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const next = workspaceIdFromInput(draft);
          if (!next || pending) return;
          void switchWorkspace(next);
        }}
      >
        <label className="sr-only" htmlFor="workspace-id">
          Switch workspace
        </label>
        <Input
          id="workspace-id"
          value={draft}
          placeholder="Paste id or share link"
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => {
            setDraft(event.target.value);
          }}
        />
        <Button type="submit" variant="secondary" size="sm" disabled={pending}>
          Switch
        </Button>
      </form>
    </div>
  );
}
