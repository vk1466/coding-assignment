/**
 * Sheet queries may call ordinary SQL, including percentile_cont, mode,
 * stddev, and variance. Only system and admin functions are rejected
 * before the database sees them. A read-only transaction, statement
 * timeout, row cap, and EXPLAIN check still apply.
 */

/** Readable without parentheses, so the bare word is blocked too. */
const SESSION_INFO = new Set([
  "current_catalog",
  "current_database",
  "current_query",
  "current_role",
  "current_schema",
  "current_user",
  "inet_client_addr",
  "inet_client_port",
  "inet_server_addr",
  "inet_server_port",
  "session_user",
  "system_user",
  "user",
]);

function isBlockedCall(name: string): boolean {
  return (
    name.startsWith("pg_") ||
    name.startsWith("lo_") ||
    name.startsWith("dblink") ||
    name === "version" ||
    name === "current_setting" ||
    name === "set_config"
  );
}

/** Null when the word is safe. `called` is true when the next token is `(`. */
export function sqlCallProblem(name: string, called: boolean): string | null {
  if (SESSION_INFO.has(name)) {
    return `Session information ("${name}") is not allowed in a query.`;
  }
  if (name === "version" || (called && isBlockedCall(name))) {
    return `The function "${name}" is not allowed.`;
  }
  return null;
}
