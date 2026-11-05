import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { loadCatalogExtras } from "./catalog.js";
import { env } from "./env.js";
import { loadKnowledgeExtras } from "./knowledge.js";

export type UserRow = {
  id: string;
  email: string;
  password_hash: string;
  created_at: string;
  onboarding_completed: number;
  cloud_consent: number | null;
  gender: string | null;
  birth_year: number | null;
  age_band: string | null;
  goals_json: string | null;
  water_goal_ml: number | null;
  weight_kg: number | null;
  weight_skipped: number;
  pending_json: string | null;
  last_topic_json: string | null;
};

let database: DatabaseSync | null = null;

export function getDb() {
  if (!database) throw new Error("database not ready");
  return database;
}

export function initDb(dataDir = env.dataDir) {
  if (database) return database;
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(path.join(dataDir, "extra"), { recursive: true });
  loadCatalogExtras(dataDir);
  loadKnowledgeExtras(dataDir);
  database = new DatabaseSync(path.join(dataDir, "c02.sqlite"));
  database.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      onboarding_completed INTEGER NOT NULL DEFAULT 0,
      cloud_consent INTEGER,
      gender TEXT,
      birth_year INTEGER,
      age_band TEXT,
      goals_json TEXT,
      water_goal_ml INTEGER,
      weight_kg REAL,
      weight_skipped INTEGER NOT NULL DEFAULT 0,
      pending_json TEXT,
      last_topic_json TEXT
    );
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS robot_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL,
      token_prefix TEXT NOT NULL,
      created_at TEXT NOT NULL,
      last_used_at TEXT,
      revoked INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS entries (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      day TEXT NOT NULL,
      kind TEXT NOT NULL,
      created_at TEXT NOT NULL,
      source_text TEXT,
      estimated INTEGER NOT NULL DEFAULT 0,
      kcal REAL NOT NULL DEFAULT 0,
      protein_g REAL NOT NULL DEFAULT 0,
      carb_g REAL NOT NULL DEFAULT 0,
      fat_g REAL NOT NULL DEFAULT 0,
      water_ml REAL NOT NULL DEFAULT 0,
      sleep_min INTEGER NOT NULL DEFAULT 0,
      exercise_min INTEGER NOT NULL DEFAULT 0,
      detail_json TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_entries_user_day ON entries(user_id, day);
    CREATE TABLE IF NOT EXISTS day_settings (
      user_id TEXT NOT NULL,
      day TEXT NOT NULL,
      water_goal_ml INTEGER,
      suggestion_applied INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, day)
    );
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      day TEXT,
      created_at TEXT NOT NULL,
      meta_json TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_messages_user ON messages(user_id, created_at);
    CREATE TABLE IF NOT EXISTS usage_calls (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      month TEXT NOT NULL,
      day TEXT NOT NULL,
      kind TEXT NOT NULL,
      model TEXT NOT NULL,
      prompt_tokens INTEGER NOT NULL,
      completion_tokens INTEGER NOT NULL,
      cached_tokens INTEGER NOT NULL,
      miss_tokens INTEGER NOT NULL,
      peak INTEGER NOT NULL,
      cost_li INTEGER NOT NULL,
      status TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_usage_user_month ON usage_calls(user_id, month);
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT,
      created_at TEXT NOT NULL,
      day TEXT NOT NULL,
      kind TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS parse_cache (
      cache_key TEXT PRIMARY KEY,
      result_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
  return database;
}

type SqlParam = string | number | bigint | null | Uint8Array;

export function rowsOf<T>(sql: string, ...params: SqlParam[]): T[] {
  return getDb()
    .prepare(sql)
    .all(...params)
    .map((row) => ({ ...row }) as T);
}

export function one<T>(sql: string, ...params: SqlParam[]): T | undefined {
  const row = getDb().prepare(sql).get(...params);
  return row ? ({ ...row } as T) : undefined;
}

export function run(sql: string, ...params: SqlParam[]) {
  return getDb().prepare(sql).run(...params);
}
export function transaction<T>(fn: () => T): T {
  const db = getDb();
  db.exec("BEGIN");
  try {
    const value = fn();
    db.exec("COMMIT");
    return value;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
