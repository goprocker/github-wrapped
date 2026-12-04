import { mkdir } from "node:fs/promises";
import path from "node:path";

import postgres from "postgres";

import { createCliToken, decrypt, encrypt, sha256 } from "@/lib/crypto";
import { databaseRequested, readEnv } from "@/lib/env";
import type { PeriodStats, UploadPayload } from "@/lib/ai-payload";

type Row = Record<string, unknown>;

type Sql = {
  query<T = Row>(text: string, params?: unknown[]): Promise<T[]>;
};

const globalSql = globalThis as unknown as { __ghWrappedSql?: Promise<Sql> };

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  github_id TEXT PRIMARY KEY,
  login TEXT NOT NULL UNIQUE,
  name TEXT,
  email TEXT,
  avatar_url TEXT,
  access_token_cipher TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS cli_tokens (
  user_github_id TEXT PRIMARY KEY REFERENCES users(github_id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  token_cipher TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_used_at TIMESTAMPTZ
);
CREATE TABLE IF NOT EXISTS ai_stats (
  user_github_id TEXT NOT NULL REFERENCES users(github_id) ON DELETE CASCADE,
  tool TEXT NOT NULL,
  is_public BOOLEAN NOT NULL DEFAULT TRUE,
  year_json JSONB NOT NULL,
  days30_json JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_github_id, tool)
);
CREATE TABLE IF NOT EXISTS wrapped_snapshots (
  user_github_id TEXT NOT NULL REFERENCES users(github_id) ON DELETE CASCADE,
  range_key TEXT NOT NULL,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_github_id, range_key)
);
`;

export function dbConfigured(): boolean {
  return databaseRequested();
}

async function createSql(): Promise<Sql> {
  const databaseUrl = readEnv("DATABASE_URL");
  if (databaseUrl) {
    const local = /localhost|127\.0\.0\.1/.test(databaseUrl);
    const client = postgres(databaseUrl, {
      max: 3,
      prepare: false,
      ssl: local ? false : "require",
      idle_timeout: 20,
    });
    for (const statement of SCHEMA.split(";")) {
      const sqlText = statement.trim();
      if (sqlText) await client.unsafe(sqlText);
    }
    return {
      async query<T>(text: string, params: unknown[] = []) {
        const rows = await client.unsafe(text, params as never[]);
        return [...rows] as T[];
      },
    };
  }

  if (readEnv("VERCEL")) {
    throw new Error("DATABASE_URL is not configured.");
  }

  const dir =
    readEnv("GH_WRAPPED_DATA_DIR") ?? path.join(process.cwd(), ".data", "pglite");
  await mkdir(dir, { recursive: true });
  const { PGlite } = await import("@electric-sql/pglite");
  const client = new PGlite(dir);
  await client.exec(SCHEMA);
  return {
    async query<T>(text: string, params: unknown[] = []) {
      const result = await client.query<T>(text, params);
      return result.rows;
    },
  };
}

export function getSql(): Promise<Sql> {
  if (!globalSql.__ghWrappedSql) {
    globalSql.__ghWrappedSql = createSql().catch((error) => {
      globalSql.__ghWrappedSql = undefined;
      throw error;
    });
  }
  return globalSql.__ghWrappedSql;
}

export type SavedUser = {
  githubId: string;
  login: string;
  name: string | null;
  email: string | null;
  avatarUrl: string | null;
};

export async function upsertUser(input: {
  githubId: string;
  login: string;
  name: string | null;
  email: string | null;
  avatarUrl: string | null;
  accessToken: string;
}): Promise<void> {
  const sql = await getSql();
  await sql.query(
    `INSERT INTO users (github_id, login, name, email, avatar_url, access_token_cipher)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (github_id) DO UPDATE SET
       login = EXCLUDED.login,
       name = EXCLUDED.name,
       email = EXCLUDED.email,
       avatar_url = EXCLUDED.avatar_url,
       access_token_cipher = EXCLUDED.access_token_cipher,
       updated_at = NOW()`,
    [
      input.githubId,
      input.login,
      input.name,
      input.email,
      input.avatarUrl,
      encrypt(input.accessToken),
    ],
  );
}

export async function getUserByLogin(login: string): Promise<SavedUser | null> {
  const sql = await getSql();
  const rows = await sql.query(
    `SELECT github_id, login, name, email, avatar_url
     FROM users WHERE LOWER(login) = LOWER($1)`,
    [login],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    githubId: String(row.github_id),
    login: String(row.login),
    name: row.name ? String(row.name) : null,
    email: row.email ? String(row.email) : null,
    avatarUrl: row.avatar_url ? String(row.avatar_url) : null,
  };
}

export async function getAccessToken(githubId: string): Promise<string | null> {
  const sql = await getSql();
  const rows = await sql.query(
    `SELECT access_token_cipher FROM users WHERE github_id = $1`,
    [githubId],
  );
  const cipher = rows[0]?.access_token_cipher;
  if (!cipher || typeof cipher !== "string") return null;
  try {
    return decrypt(cipher);
  } catch {
    return null;
  }
}

export async function issueCliToken(githubId: string): Promise<string> {
  const token = createCliToken();
  const sql = await getSql();
  await sql.query(
    `INSERT INTO cli_tokens (user_github_id, token_hash, token_cipher)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_github_id) DO UPDATE SET
       token_hash = EXCLUDED.token_hash,
       token_cipher = EXCLUDED.token_cipher,
       created_at = NOW(),
       last_used_at = NULL`,
    [githubId, sha256(token), encrypt(token)],
  );
  return token;
}

export async function revealCliToken(githubId: string): Promise<{
  token: string;
  createdAt: string;
  lastUsedAt: string | null;
} | null> {
  const sql = await getSql();
  const rows = await sql.query(
    `SELECT token_cipher, created_at, last_used_at FROM cli_tokens WHERE user_github_id = $1`,
    [githubId],
  );
  const row = rows[0];
  if (!row || typeof row.token_cipher !== "string") return null;
  return {
    token: decrypt(row.token_cipher),
    createdAt: String(row.created_at),
    lastUsedAt: row.last_used_at ? String(row.last_used_at) : null,
  };
}

export async function authenticateCliToken(
  token: string,
): Promise<{ githubId: string; login: string } | null> {
  const sql = await getSql();
  const rows = await sql.query(
    `SELECT users.github_id, users.login
     FROM cli_tokens
     JOIN users ON users.github_id = cli_tokens.user_github_id
     WHERE cli_tokens.token_hash = $1`,
    [sha256(token)],
  );
  const row = rows[0];
  if (!row?.github_id || !row.login) return null;
  await sql.query(
    `UPDATE cli_tokens SET last_used_at = NOW() WHERE token_hash = $1`,
    [sha256(token)],
  );
  return { githubId: String(row.github_id), login: String(row.login) };
}

function parseJson<T>(value: unknown): T {
  if (typeof value === "string") return JSON.parse(value) as T;
  return value as T;
}

export async function saveAiUpload(
  githubId: string,
  payload: UploadPayload,
): Promise<void> {
  const sql = await getSql();
  for (const tool of payload.tools) {
    await sql.query(
      `INSERT INTO ai_stats (user_github_id, tool, is_public, year_json, days30_json)
       VALUES ($1, $2, TRUE, $3::jsonb, $4::jsonb)
       ON CONFLICT (user_github_id, tool) DO UPDATE SET
         year_json = EXCLUDED.year_json,
         days30_json = EXCLUDED.days30_json,
         updated_at = NOW()`,
      [
        githubId,
        tool.tool,
        JSON.stringify(tool.year),
        JSON.stringify(tool.days30),
      ],
    );
  }
}

export type AiStatRow = {
  tool: string;
  isPublic: boolean;
  year: PeriodStats;
  days30: PeriodStats;
  updatedAt: string;
};

export async function listAiStats(githubId: string): Promise<AiStatRow[]> {
  const sql = await getSql();
  const rows = await sql.query(
    `SELECT tool, is_public, year_json, days30_json, updated_at
     FROM ai_stats WHERE user_github_id = $1 ORDER BY tool`,
    [githubId],
  );
  return rows.map((row) => ({
    tool: String(row.tool),
    isPublic: row.is_public === true || row.is_public === "true" || row.is_public === "t",
    year: parseJson<PeriodStats>(row.year_json),
    days30: parseJson<PeriodStats>(row.days30_json),
    updatedAt: String(row.updated_at),
  }));
}

export async function listAiStatsByLogin(login: string): Promise<{
  user: SavedUser;
  stats: AiStatRow[];
} | null> {
  const user = await getUserByLogin(login);
  if (!user) return null;
  return { user, stats: await listAiStats(user.githubId) };
}

export async function setAiVisibility(
  githubId: string,
  tool: string,
  isPublic: boolean,
): Promise<void> {
  const sql = await getSql();
  await sql.query(
    `UPDATE ai_stats SET is_public = $3, updated_at = NOW()
     WHERE user_github_id = $1 AND tool = $2`,
    [githubId, tool, isPublic],
  );
}

export type Snapshot = {
  rangeKey: string;
  total: number;
  privateIncluded: number | null;
  longestStreak: number;
  persona: string | null;
  topLanguage: string | null;
  pullsOpened: number | null;
  pullsMerged: number | null;
  aiSessions: number | null;
  bro: number | null;
  savedAt: string;
};

export async function saveSnapshot(
  githubId: string,
  rangeKey: string,
  snapshot: Omit<Snapshot, "rangeKey" | "savedAt">,
): Promise<void> {
  const sql = await getSql();
  const payload = { ...snapshot, savedAt: new Date().toISOString() };
  await sql.query(
    `INSERT INTO wrapped_snapshots (user_github_id, range_key, payload)
     VALUES ($1, $2, $3::jsonb)
     ON CONFLICT (user_github_id, range_key) DO UPDATE SET
       payload = EXCLUDED.payload,
       updated_at = NOW()`,
    [githubId, rangeKey, JSON.stringify(payload)],
  );
}

export async function listSnapshots(githubId: string): Promise<Snapshot[]> {
  const sql = await getSql();
  const rows = await sql.query(
    `SELECT range_key, payload, updated_at FROM wrapped_snapshots
     WHERE user_github_id = $1 ORDER BY range_key`,
    [githubId],
  );
  return rows.map((row) => {
    const payload = parseJson<Partial<Snapshot>>(row.payload);
    return {
      rangeKey: String(row.range_key),
      total: Number(payload.total ?? 0),
      privateIncluded:
        payload.privateIncluded == null ? null : Number(payload.privateIncluded),
      longestStreak: Number(payload.longestStreak ?? 0),
      persona: payload.persona ?? null,
      topLanguage: payload.topLanguage ?? null,
      pullsOpened: payload.pullsOpened ?? null,
      pullsMerged: payload.pullsMerged ?? null,
      aiSessions: payload.aiSessions ?? null,
      bro: payload.bro ?? null,
      savedAt: payload.savedAt ?? String(row.updated_at),
    };
  });
}
