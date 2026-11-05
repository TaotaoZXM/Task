/**
 * WP1.4 / M05-F2: routines + per-day checks. The old `done` boolean had no date,
 * so migration deliberately starts every routine unchecked (§7 WP1.4 step 3).
 */
import { randomUUID } from "node:crypto";
import { Router } from "express";
import { asyncRoute, dayOf, isYmd } from "../http.js";
import { authUser } from "../auth/session.js";
import { HttpError } from "../errors.js";
import type { Db } from "../db/pool.js";
import type { AppDeps } from "../types.js";

/** A routine is an ordered little checklist: step1 / step2 / step3… */
const MAX_STEPS = 10;

function cleanSteps(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  return input
    .map((step) => String(step ?? "").trim().slice(0, 60))
    .filter(Boolean)
    .slice(0, MAX_STEPS);
}

function stepsOf(value: unknown): string[] {
  return Array.isArray(value) ? value.map((step) => String(step)).slice(0, MAX_STEPS) : [];
}

export async function createRoutine(db: Db, userId: string, title: string, steps: string[] = []) {
  const clean = String(title || "").trim().slice(0, 80);
  if (!clean) throw new HttpError(400, "title", "请写一项 Routine");
  const orderedSteps = cleanSteps(steps);
  const row = await db.one<{ max_order: number | null }>(
    "SELECT MAX(sort_order) AS max_order FROM routines WHERE user_id = $1",
    [userId],
  );
  const id = randomUUID();
  await db.query(
    "INSERT INTO routines (id, user_id, title, steps, sort_order) VALUES ($1,$2,$3,$4::jsonb,$5)",
    [id, userId, clean, JSON.stringify(orderedSteps), Number(row?.max_order || 0) + 1],
  );
  return { id, title: clean, steps: orderedSteps };
}

export async function checkRoutine(db: Db, userId: string, routineId: string, day: string, checked: boolean) {
  const owned = await db.one<{ id: string }>(
    "SELECT id FROM routines WHERE id = $1 AND user_id = $2",
    [routineId, userId],
  );
  if (!owned) throw new HttpError(404, "not_found", "没有这一项 Routine");
  if (checked) {
    await db.query(
      `INSERT INTO routine_checks (routine_id, day, checked_at) VALUES ($1,$2,now())
       ON CONFLICT (routine_id, day) DO NOTHING`,
      [routineId, day],
    );
  } else {
    await db.query("DELETE FROM routine_checks WHERE routine_id = $1 AND day = $2", [routineId, day]);
  }
  return { id: routineId, day, checked };
}

/** Used by the chat router for "护肤完成了" style sentences. */
export async function findRoutineByTitle(db: Db, userId: string, title: string) {
  const keyword = String(title || "").trim().slice(0, 20);
  if (!keyword) return null;
  const row = await db.one<{ id: string; title: string }>(
    "SELECT id, title FROM routines WHERE user_id = $1 AND title ILIKE $2 AND archived_at IS NULL LIMIT 1",
    [userId, `%${keyword}%`],
  );
  return row || null;
}

export function createRoutineRouter({ db }: AppDeps) {
  const router = Router();

  router.get(
    "/routines",
    asyncRoute(async (req, res) => {
      const user = authUser(req);
      const day = dayOf(req.query.day);
      const rows = await db.rows<{ id: string; title: string; steps: unknown; sort_order: number; checked: boolean }>(
        `SELECT r.id, r.title, r.steps, r.sort_order,
                EXISTS (SELECT 1 FROM routine_checks c WHERE c.routine_id = r.id AND c.day = $2) AS checked
         FROM routines r WHERE r.user_id = $1 AND r.archived_at IS NULL
         ORDER BY r.sort_order ASC, r.created_at ASC`,
        [user.id, day],
      );
      return res.json({
        day,
        items: rows.map((row) => ({
          id: row.id, title: row.title, steps: stepsOf(row.steps), checked: Boolean(row.checked),
        })),
        doneCount: rows.filter((row) => Boolean(row.checked)).length,
      });
    }),
  );

  router.post(
    "/routines",
    asyncRoute(async (req, res) => {
      const item = await createRoutine(
        db, authUser(req).id, String(req.body?.title || ""), cleanSteps(req.body?.steps),
      );
      return res.status(201).json({ item });
    }),
  );

  router.put(
    "/routines/:id/check",
    asyncRoute(async (req, res) => {
      const day = dayOf(req.body?.day);
      if (!isYmd(day)) throw new HttpError(400, "day", "日期不对");
      const result = await checkRoutine(
        db, authUser(req).id, req.params.id, day, req.body?.checked !== false,
      );
      return res.json(result);
    }),
  );

  router.delete(
    "/routines/:id",
    asyncRoute(async (req, res) => {
      const result = await db.query(
        "UPDATE routines SET archived_at = now() WHERE id = $1 AND user_id = $2 AND archived_at IS NULL",
        [req.params.id, authUser(req).id],
      );
      if (!result.rowCount) throw new HttpError(404, "not_found", "没有这一项 Routine");
      return res.json({ ok: true });
    }),
  );

  return router;
}
