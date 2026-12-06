import { WorkspaceHome } from "@/features/spreadsheet";

const INVALID_WORKSPACE_NOTICE =
  "That workspace link is invalid. Started a fresh workspace.";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const notice = params.notice;
  const invalid =
    notice === "invalid-workspace" ||
    (Array.isArray(notice) && notice.includes("invalid-workspace"));
  return <WorkspaceHome notice={invalid ? INVALID_WORKSPACE_NOTICE : null} />;
}
