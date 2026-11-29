import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const directory = resolve(process.env.MY_LIFE_HUB_DATA_DIR || ".hub-data");
const attempts = new Map();
const empty = () => ({ records: {}, versions: {} });
const windowMs = 15 * 60_000;
const limit = 30;

function file(kind, id) {
  return join(directory, kind + "-" + id + ".json");
}

function read(kind, id) {
  const path = file(kind, id);
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null;
}

function write(kind, id, value) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const path = file(kind, id);
  const temp = path + ".tmp";
  writeFileSync(temp, JSON.stringify(value), { mode: 0o600 });
  renameSync(temp, path);
}

const local = {
  credential: (id) => read("account", id),
  findEmail(email) {
    if (!existsSync(directory)) return null;
    for (const name of readdirSync(directory)) {
      const id = name.match(/^account-([a-f0-9]{64})\.json$/)?.[1];
      if (!id) continue;
      const account = this.credential(id);
      if (account.email === email) return { ...account, id };
    }
    return null;
  },
  register(id, value) {
    if (this.findEmail(value.email)) return false;
    write("account", id, value);
    return true;
  },
  editAccount(id, apply) {
    const account = this.credential(id);
    if (!account) return null;
    const result = apply(account);
    if (result.account) {
      if (result.account.email !== account.email && this.findEmail(result.account.email)) return { conflict: true };
      write("account", id, result.account);
    }
    return result;
  },
  session(token) {
    const session = token && read("session", token);
    return session?.expires > Date.now() ? session.account : null;
  },
  saveSession: (token, value) => write("session", token, value),
  revoke(token) { if (token) rmSync(file("session", token), { force: true }); },
  load: (id) => read("data", id) || empty(),
  update(id, token, apply) {
    if (this.session(token) !== id) return { status: 401, error: "Entre na sua conta." };
    const result = apply(this.load(id));
    if (result.snapshot) write("data", id, result.snapshot);
    return result;
  },
  allowAttempt(address, now) {
    for (const [key, rate] of attempts) if (rate.expires <= now) attempts.delete(key);
    const rate = attempts.get(address) || { hits: 0, expires: now + windowMs };
    attempts.set(address, rate);
    return ++rate.hits <= limit;
  }
};

let connection;
async function postgresStore() {
  const { default: postgres } = await import("postgres");
  const sql = postgres(process.env.DATABASE_URL, { max: 4, idle_timeout: 20, connect_timeout: 10, prepare: false });

  return {
    async credential(id) {
      const [row] = await sql`SELECT id, email, salt, hash, profile FROM life_hub.hub_accounts WHERE id = ${id}`;
      return row;
    },
    async findEmail(email) {
      const [row] = await sql`SELECT id, email, salt, hash, profile FROM life_hub.hub_accounts WHERE email = ${email}`;
      return row;
    },
    async register(id, { email, salt, hash, profile }) {
      const rows = await sql`INSERT INTO life_hub.hub_accounts (id, email, salt, hash, profile)
        VALUES (${id}, ${email}, ${salt}, ${hash}, ${sql.json(profile)}) ON CONFLICT DO NOTHING RETURNING id`;
      return rows.length > 0;
    },
    async editAccount(id, apply) {
      try {
        return await sql.begin(async (db) => {
          const [account] = await db`SELECT id, email, salt, hash, profile FROM life_hub.hub_accounts WHERE id = ${id} FOR UPDATE`;
          if (!account) return null;
          const result = apply(account);
          if (result.account) await db`UPDATE life_hub.hub_accounts SET email = ${result.account.email},
            profile = ${db.json(result.account.profile)} WHERE id = ${id}`;
          return result;
        });
      } catch (error) {
        if (error.code === "23505") return { conflict: true };
        throw error;
      }
    },
    async session(token) {
      if (!token) return null;
      const [row] = await sql`SELECT account_id FROM life_hub.hub_sessions WHERE token = ${token} AND expires > ${Date.now()}`;
      return row?.account_id ?? null;
    },
    async saveSession(token, { account, expires }) {
      await sql.begin(async (db) => {
        await db`DELETE FROM life_hub.hub_sessions WHERE expires <= ${Date.now()}`;
        await db`INSERT INTO life_hub.hub_sessions (token, account_id, expires) VALUES (${token}, ${account}, ${expires})`;
      });
    },
    async revoke(token) {
      if (token) await sql`DELETE FROM life_hub.hub_sessions WHERE token = ${token}`;
    },
    async load(id) {
      const [row] = await sql`SELECT snapshot FROM life_hub.hub_data WHERE account_id = ${id}`;
      return row?.snapshot ?? empty();
    },
    async update(id, token, apply) {
      return sql.begin(async (db) => {
        await db`SELECT id FROM life_hub.hub_accounts WHERE id = ${id} FOR UPDATE`;
        const [session] = await db`SELECT token FROM life_hub.hub_sessions WHERE token = ${token} AND account_id = ${id}
          AND expires > ${Date.now()} FOR SHARE`;
        if (!session) return { status: 401, error: "Entre na sua conta." };
        const [row] = await db`SELECT snapshot FROM life_hub.hub_data WHERE account_id = ${id}`;
        const result = apply(row?.snapshot ?? empty());
        if (result.snapshot) {
          await db`INSERT INTO life_hub.hub_data (account_id, snapshot) VALUES (${id}, ${db.json(result.snapshot)})
            ON CONFLICT (account_id) DO UPDATE SET snapshot = EXCLUDED.snapshot`;
        }
        return result;
      });
    },
    async allowAttempt(address, now) {
      await sql`DELETE FROM life_hub.hub_auth_attempts WHERE expires <= ${now}`;
      const [row] = await sql`INSERT INTO life_hub.hub_auth_attempts (address, hits, expires) VALUES (${address}, 1, ${now + windowMs})
        ON CONFLICT (address) DO UPDATE SET hits = CASE
          WHEN hub_auth_attempts.expires <= ${now} THEN 1 ELSE LEAST(hub_auth_attempts.hits + 1, ${limit + 1}) END,
          expires = GREATEST(hub_auth_attempts.expires, CASE
            WHEN hub_auth_attempts.expires <= ${now} THEN EXCLUDED.expires ELSE hub_auth_attempts.expires END)
        RETURNING hits`;
      return row.hits <= limit;
    }
  };
}

export function getStore(hosted = false) {
  if (process.env.DATABASE_URL) return connection ??= postgresStore();
  if (hosted) {
    throw Object.assign(new Error("DATABASE_URL ausente."), { status: 503 });
  }
  return local;
}
