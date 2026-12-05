# Roadmap

Later features, and the only list of them. The README points here.

Sizes: **S** about a day, **M** a few days, **L** a week or more.

Keyword search already works: `querySheets` can `ILIKE` text columns. Nothing below is built yet.

## 1. Semantic search over free-text columns — M

Find rows by meaning when the question is about notes, comments, or other free text.

Upload already marks columns `text` in `inferColumnType`. A new `Embedder` on the AI Gateway client (today it only streams chat) embeds those cells. Vectors live in a Neon pgvector table `sheet_row_embeddings`, scoped by workspace and sheet, behind the spreadsheet repository. A `searchSheetText` tool next to `listSheets` and `querySheets` returns row numbers; the model then filters them with `querySheets` SQL. Cap about 5,000 rows per column.

## 2. Microsoft Teams channel — L

Answer questions and deliver scheduled messages in a Teams chat with the same agent as the web.

`ChatChannel` is already `"web" | "teams"`. A Teams feature uses the Vercel Chat SDK Teams adapter and an Azure Bot registration, and calls `ChatAgent.respond` with `channel: "teams"`. A `TeamsNotifier` implements `ChannelNotifier` and registers beside `WebInboxNotifier` in `createChannelRegistry`. The conversation reference goes in `scheduled_messages.target` (jsonb; null on the web today). A Teams chat links to a workspace by that workspace id, the same id `/w/<id>` uses.

## 3. Microsoft login (Entra ID) and per-user access — M

Know who opened a workspace. Link sharing stays available.

`Actor` already includes `{ kind: "user", userId }`. A new `WorkspaceAccess` implementation is wired in `createWorkspaceAccess` next to `LinkBasedWorkspaceAccess`. Members live in a `workspace_members` table on the workspace repository. `canAccess` checks that table for a signed-in user. Possession of the link remains a way in.

## 4. Shared workspaces with roles — M

More than one person in a workspace, as owner, editor, or viewer.

Depends on item 3. `workspace_members` gains a role, and `WorkspaceAccess.canAccess` (or a permission method on that same interface) enforces it. Uploads and schedule changes need editor or owner; viewers can chat and read. Callers of `WorkspaceAccess` do not change.

## 5. Recurring schedules — M

Repeat a reminder or a question daily or weekly, in the user's timezone.

`scheduled_messages` already stores `runAt` and `timeZone`. Add an RRULE, or a simple daily/weekly value, on `ScheduleJob` and that table, beside `runAt`. `scheduledMessageWorkflow` sleeps until `runAt`, delivers, computes the next run in `timeZone`, and sleeps again. The system prompt currently says one-time only; that line changes with the tool.

## 6. Saved chat history per workspace — M

A share link or another device shows the same conversation.

The transcript currently stays in the browser tab (`useWebChat`). New `chat_threads` and `chat_messages` tables, with a repository in the chat feature. The web channel, and Teams when it exists, read and write through that repository. `ChatAgent` stays channel-agnostic; the channel feature owns persistence.

## 7. Charts in answers — S

Draw a small chart when a query result is easier to see than a table.

`querySheets` already returns columns and rows, capped at 200. The web message view (`chat-message.tsx`) renders a chart from that payload. No new query path and no new table. Teams would use the same payload.

## 8. Prompt nudge for cross-sheet joins — S

Questions that span two sheets should join them.

`querySheets` already allows `JOIN` and `UNION` across the workspace's `sheet_data` tables. `assertReadOnlySheetQuery` checks every `FROM` and `JOIN` against that workspace. The change is a few lines in `SYSTEM_PROMPT` telling the model to join when `listSheets` shows more than one relevant sheet.

## 9. Stronger read-only SQL guard — M

Replace the hand-written word list that checks chat SQL.

Swap `assertReadOnlySheetQuery` for a Postgres parser library, a dedicated read-only database role, or both. `SpreadsheetRepository.querySheets` stays the only caller. The read-only transaction, statement timeout, and 200-row cap stay.

## 10. Live inbox, plus email and Teams delivery — M

The bell updates when a message arrives, without a timer. Email is an extra way to deliver.

`InboxBell` polls `GET /api/inbox` every 10 seconds. Replace that with server-sent events or a websocket from the scheduler feature. `delivered_messages` stays the store. Email is another `ChannelNotifier` in `createChannelRegistry`, same pattern as Teams (item 2). `DeliveryChannel` is `"web" | "teams"` today and would add `"email"`.

## 11. Bigger files — L

Accept workbooks past the 10 MB and 50,000-row caps without blocking the upload request.

`SPREADSHEET_LIMITS` and synchronous parsing run inside the upload request. Parsing moves to a background workflow step. The spreadsheet service still owns parse, and the repository still writes `sheet_data` tables. The UI shows the sheet as in progress until the step finishes. Row and byte caps rise after parsing leaves the request.

## Also

**Retries around workflow start and delivery — S.** If starting the workflow or posting to a channel fails, retry inside the workflow step. The seams are `scheduledMessageWorkflow` and `ChannelNotifier.deliver`. A failed job already writes one inbox note.
