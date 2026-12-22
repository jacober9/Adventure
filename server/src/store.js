/** Bound query adapter shared by the Node server and the Cloudflare Worker. */

let current = null;

export function bindDb(next) {
  current = next;
}

export function getDb() {
  if (!current) {
    const err = new Error('The ledger database is not configured.');
    err.status = 500;
    throw err;
  }
  return current;
}

/** Lazy proxy so modules can import `db` before the runtime binds an adapter. */
export const db = {
  prepare(sql) {
    return getDb().prepare(sql);
  },
};
