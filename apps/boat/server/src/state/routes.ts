/**
 * WP1.4: /api/state keeps the JSON document (todo/done/ideas/feedback/projects).
 * Server-side task-cap validation is added (the front end already enforces it).
 * Legacy `expenses`/`routines` fields are ignored so an old cached PWA cannot
 * overwrite the newly split tables.
 */
import { Router, type Request, type Response } from "express";
import { isoTimestamp, json, nowMsIso, readJson } from "../db/pool.js";
import { asyncRoute } from "../http.js";
import { authUser } from "../auth/session.js";
import type { AppDeps } from "../types.js";

const STATE_VERSION = 1;
const MAX_STATE_CHARS = 1_000_000;
const MAX_TODO = 10;
const DIFFICULTY_CAPS: Record<string, number> = { easy: 4, medium: 3, hard: 3 };

export type AppState = Record<string, unknown> & { version: number; todo?: unknown[] };

export function usableState(state: unknown): state is AppState {
  return Boolean(state && typeof state === "object" && !Array.isArray(state) && (state as AppState).version === STATE_VERSION);
}

/** Returns a human-readable reason, or null when the document is within limits. */
export function validateTaskLimits(state: AppState): string | null {
  if (state.links !== undefined) {
    if (!Array.isArray(state.links) || state.links.length > 500) return "关联最多 500 条";
    const ids = new Set();
    for (const raw of state.links) {
      const link = raw as Record<string, unknown>;
      if (!link || typeof link.id !== "string" || !link.id || link.id.length > 100 || ids.has(link.id) ||
        typeof link.from !== "string" || typeof link.to !== "string" ||
        link.from.length > 1200 || link.to.length > 1200 || link.from === link.to ||
        !/^(task|idea|routine):.+/.test(link.from) || !/^(task|idea|routine):.+/.test(link.to) ||
        !["related", "inspires", "supports", "precedes"].includes(String(link.kind))) return "关联格式不正确";
      ids.add(link.id);
    }
  }
  const todo = Array.isArray(state.todo) ? state.todo : [];
  if (todo.length > MAX_TODO) return `当天任务最多 ${MAX_TODO} 件`;
  const counts: Record<string, number> = { easy: 0, medium: 0, hard: 0 };
  for (const item of todo) {
    const difficulty = String((item as { difficulty?: unknown })?.difficulty || "easy");
    if (difficulty in counts) counts[difficulty] += 1;
  }
  for (const [difficulty, cap] of Object.entries(DIFFICULTY_CAPS)) {
    if (counts[difficulty] > cap) {
      const labels: Record<string, string> = { easy: "简单", medium: "适中", hard: "困难" };
      return `${labels[difficulty]}任务最多 ${cap} 件`;
    }
  }
  return null;
}

/** WP1.4.4: old clients still send these fields; drop them before persisting. */
export function stripLegacyFields(state: AppState) {
  const clean = { ...state } as Record<string, unknown>;
  const ignoredFields: string[] = [];
  for (const field of ["expenses", "routines"]) {
    if (Object.prototype.hasOwnProperty.call(clean, field)) {
      delete clean[field];
      ignoredFields.push(field);
    }
  }
  return { state: clean as AppState, ignoredFields };
}

export function createStateRouter({ db }: AppDeps) {
  const router = Router();

  router.get(
    "/state",
    asyncRoute(async (req, res) => {
      const user = authUser(req);
      const row = await db.one<{ state: unknown; updated_at: unknown }>(
        "SELECT state, updated_at FROM user_app_state WHERE user_id = $1 LIMIT 1",
        [user.id],
      );
      const state = row ? readJson<AppState | null>(row.state, null) : null;
      return res.json({
        state: usableState(state) ? stripLegacyFields(state).state : null,
        updatedAt: row ? isoTimestamp(row.updated_at) : null,
      });
    }),
  );

  router.put(
    "/state",
    asyncRoute(async (req: Request, res: Response) => {
      const user = authUser(req);
      if (!usableState(req.body?.state)) return res.status(400).json({ error: "invalid_state", message: "数据格式不正确" });
      const { state: clean, ignoredFields } = stripLegacyFields(req.body.state as AppState);
      const limitError = validateTaskLimits(clean);
      if (limitError) return res.status(400).json({ error: "task_limit", message: limitError });
      const payload = JSON.stringify(clean);
      if (payload.length > MAX_STATE_CHARS) return res.status(413).json({ error: "too_large", message: "数据过大" });

      const hasBase = Object.prototype.hasOwnProperty.call(req.body || {}, "baseUpdatedAt");
      const baseRaw = hasBase ? req.body.baseUpdatedAt : null;
      if (baseRaw != null && typeof baseRaw !== "string") {
        return res.status(400).json({ error: "invalid_state", message: "数据格式不正确" });
      }
      const baseUpdatedAt = baseRaw ? isoTimestamp(baseRaw) : null;
      if (baseRaw && !baseUpdatedAt) return res.status(400).json({ error: "invalid_state", message: "数据格式不正确" });

      const writtenAt = nowMsIso();
      try {
        const outcome = await db.tx(async (tx) => {
          const current = (await tx.query<{ state: unknown; updated_at: unknown }>(
            "SELECT state, updated_at FROM user_app_state WHERE user_id = $1 LIMIT 1 FOR UPDATE",
            [user.id],
          )).rows[0];
          const currentUpdatedAt = current ? isoTimestamp(current.updated_at) : null;
          if ((current && currentUpdatedAt !== baseUpdatedAt) || (!current && baseUpdatedAt)) {
            const serverState = current ? readJson<AppState | null>(current.state, null) : null;
            return {
              conflict: {
                error: "云端数据已更新，请合并后再试",
                state: usableState(serverState) ? stripLegacyFields(serverState).state : null,
                updatedAt: currentUpdatedAt,
              },
            };
          }
          if (current) {
            await tx.query(
              "UPDATE user_app_state SET state = $1::jsonb, updated_at = $2::timestamptz WHERE user_id = $3",
              [json(clean), writtenAt, user.id],
            );
          } else {
            await tx.query(
              "INSERT INTO user_app_state (user_id, state, updated_at) VALUES ($1, $2::jsonb, $3::timestamptz)",
              [user.id, json(clean), writtenAt],
            );
          }
          return { conflict: null };
        });
        if (outcome.conflict) return res.status(409).json(outcome.conflict);
        const response: Record<string, unknown> = { state: clean, updatedAt: isoTimestamp(writtenAt) };
        if (ignoredFields.length) response.ignoredFields = ignoredFields;
        return res.json(response);
      } catch (error) {
        if ((error as { code?: string }).code === "23505") {
          return res.status(409).json({ error: "云端数据已更新，请合并后再试", state: null, updatedAt: null });
        }
        throw error;
      }
    }),
  );

  return router;
}
