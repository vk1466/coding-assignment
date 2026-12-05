const SAFE_SQL_NAME = /^[a-z_][a-z0-9_]{0,62}$/;
const SAFE_TABLE_NAME = /^s_[a-z0-9]{16}$/;

export function assertSqlName(value: string): string {
  if (!SAFE_SQL_NAME.test(value)) {
    throw new Error("Refusing to use an unsafe column name.");
  }
  return value;
}

export function assertTableName(value: string): string {
  if (!SAFE_TABLE_NAME.test(value)) {
    throw new Error("Refusing to use an unsafe table name.");
  }
  return value;
}
