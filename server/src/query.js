/** Async query adapters for better-sqlite3 (local) and Cloudflare D1. */

function normalizeParams(params) {
  return params.map((value) => (value === undefined ? null : value));
}

export function wrapSqlite(raw) {
  return {
    kind: 'sqlite',
    prepare(sql) {
      const stmt = raw.prepare(sql);
      return {
        async get(...params) {
          return stmt.get(...normalizeParams(params)) ?? null;
        },
        async all(...params) {
          return stmt.all(...normalizeParams(params));
        },
        async run(...params) {
          const info = stmt.run(...normalizeParams(params));
          return {
            changes: Number(info.changes ?? 0),
            lastInsertRowid: Number(info.lastInsertRowid ?? 0),
          };
        },
      };
    },
    async exec(sql) {
      raw.exec(sql);
    },
  };
}

export function wrapD1(d1) {
  return {
    kind: 'd1',
    prepare(sql) {
      return {
        async get(...params) {
          return (await d1.prepare(sql).bind(...normalizeParams(params)).first()) ?? null;
        },
        async all(...params) {
          const result = await d1.prepare(sql).bind(...normalizeParams(params)).all();
          return result.results ?? [];
        },
        async run(...params) {
          const result = await d1.prepare(sql).bind(...normalizeParams(params)).run();
          return {
            changes: Number(result.meta?.changes ?? 0),
            lastInsertRowid: Number(result.meta?.last_row_id ?? 0),
          };
        },
      };
    },
    async exec(sql) {
      await d1.exec(sql);
    },
  };
}
