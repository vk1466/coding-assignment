# Roadmap

Later features, and the only list of them. The README points here.

Sizes: **S** about a day, **M** a few days, **L** a week or more.

Keyword search already works: `querySheets` can `ILIKE` text columns. Microsoft Teams is built. Nothing else below is built yet.

## 1. Semantic search over free-text columns — M

Find rows by meaning when the question is about notes, comments, or other free text.

Upload already marks columns `text` in `inferColumnType`. A new `Embedder` on the AI Gateway client (today it only streams chat) embeds those cells. Vectors live in a Neon pgvector table `sheet_row_embeddings`, scoped by workspace and sheet, behind the spreadsheet repository. A `searchSheetText` tool next to `listSheets` and `querySheets` returns row numbers; the model then filters them with `querySheets` SQL. Cap about 5,000 rows per column.

## 2. Microsoft Teams channel — shipped

Built. See the Microsoft Teams section in the README. A personal chat can create a workspace with `new`, link an existing one, upload a CSV, and receive scheduled messages. Group and channel file links are not downloaded yet (see item 11).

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

The website transcript still stays in the browser tab (`useWebChat`). Teams now stores the last 20 messages per conversation in `conversation_messages` (channel + conversation id) so a follow-up can use them. Shared history across devices is still this item: a repository the web channel would read and write, with `ChatAgent` staying channel-agnostic.

## 7. Charts in answers — S

Draw a small chart when a query result is easier to see than a table.

`querySheets` already returns columns and rows, capped at 200. The web message view (`chat-message.tsx`) renders a chart from that payload. No new query path and no new table. Teams would use the same payload.

## 8. Restricted read-only database role — S

Run sheet queries as a role that can only `SELECT` from `sheet_data`.

The query path already uses a function denylist, a read-only transaction, a 5 second statement timeout, an outer `LIMIT`, and an `EXPLAIN` cost check. Known edge cases accepted: expensive regular expressions, very large chat prompts, and further query-guard hardening. A Postgres parser library was not added: the tokenizer already handles comments, strings, and table names, and a parser does not estimate cardinality. The remaining upgrade is a Neon role with `GRANT SELECT` on `sheet_data` and default privileges for tables created on upload, plus a second connection string. That credential is separate from the app role, so it is not a small change. `SpreadsheetRepository.querySheets` stays the only caller.

## 9. Live inbox, plus email and Teams delivery — M

The bell updates when a message arrives, without a timer. Email is an extra way to deliver.

`InboxBell` polls `GET /api/inbox` every 10 seconds. Replace that with server-sent events or a websocket from the scheduler feature. `delivered_messages` stays the store. Email is another `ChannelNotifier` in `createChannelRegistry`, same pattern as `TeamsNotifier`. `DeliveryChannel` is `"web" | "teams"` today and would add `"email"`.

## 10. Bigger files — L

Accept workbooks past the 4 MB request cap and the per-sheet row cap without blocking the upload request.

The browser uploads the file directly to Blob. A background workflow step parses it. The spreadsheet service still owns parse, and the repository still writes `sheet_data` tables. The UI shows the sheet as in progress until the step finishes. `SPREADSHEET_LIMITS` stay on the request path until that ships; the byte and row caps rise once parsing leaves the request.

## 11. Group and channel CSV uploads — S

A file in a group chat or channel arrives as a Microsoft Graph link, not the personal-chat `file.download.info` URL. Download it through the Teams client's Graph file fetch, then call the same `SpreadsheetService.upload`. Personal chats already upload CSV.

## Also

**Retries around workflow start and delivery — S.** If starting the workflow or posting to a channel fails, retry inside the workflow step. The seams are `scheduledMessageWorkflow` and `ChannelNotifier.deliver`. A failed job already writes one inbox note.
