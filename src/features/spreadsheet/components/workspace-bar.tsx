"use client";

import { Check, Link } from "lucide-react";
import { type ReactNode, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { workspaceIdFromInput } from "@/core/workspace";

export function WorkspaceBar({
  workspaceId,
  pending,
  onSwitch,
  actions,
}: {
  workspaceId: string;
  pending: boolean;
  onSwitch: (workspaceId: string) => Promise<void>;
  actions?: ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const [draft, setDraft] = useState("");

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
          {actions}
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
          void onSwitch(next);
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
