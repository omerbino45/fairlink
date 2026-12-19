/** Turns database rows (snake_case) into the app's objects (camelCase) and back. JSON columns are left as they are. */
const JSON_COLUMNS = new Set(['blocks', 'questions', 'answers', 'layout', 'data', 'manual', 'changes']);

export function fromRow<T>(value: unknown): T {
  if (Array.isArray(value)) return value.map((v) => fromRow(v)) as T;
  if (value === null || typeof value !== 'object') return value as T;
  return Object.fromEntries(
    Object.entries(value).map(([k, v]) => [k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase()), JSON_COLUMNS.has(k) ? v : fromRow(v)]),
  ) as T;
}

export function toRow(value: object): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`), v]),
  );
}
