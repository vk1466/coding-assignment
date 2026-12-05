const MAX_LENGTH = 60;

export interface SanitizedColumn {
  name: string;
  sqlName: string;
}

/**
 * Turns a header into a safe snake_case SQL identifier. The original header
 * is kept on `name`. Empty headers and names that start with a digit get a
 * `col` prefix. Duplicates gain a numeric suffix.
 */
export function sanitizeColumnNames(
  headers: readonly string[],
): SanitizedColumn[] {
  const used = new Set<string>();
  return headers.map((header) => {
    const name = header.trim();
    let base = name
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .replace(/_+/g, "_");

    if (base.length === 0 || /^[0-9]/.test(base)) {
      base = `col_${base}`.replace(/_+$/g, "");
    }
    if (base === "row_number") base = "row_number_value";
    base = base.slice(0, MAX_LENGTH);

    let sqlName = base;
    let suffix = 2;
    while (used.has(sqlName)) {
      const tail = `_${String(suffix)}`;
      sqlName = `${base.slice(0, MAX_LENGTH - tail.length)}${tail}`;
      suffix += 1;
    }
    used.add(sqlName);
    return { name, sqlName };
  });
}
