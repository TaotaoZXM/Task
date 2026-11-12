/**
 * WP2.8 / M01-F5: AI daily report + diary. Q9: generate on first open of the
 * review screen, no in-process setInterval. The model receives only `stats` and
 * a handful of titles — never raw conversation text — and may not give diet,
 * nutrition, weight or training advice. Model failure degrades to a template.
 */
import { Router } from "express";
import { readJson } from "../db/pool.js";
import { asyncRoute, dayOf } from "../http.js";
import { authUser } from "../auth/session.js";
import { HttpError } from "../errors.js";
import { env } from "../env.js";
import { assertCanCall, recordUsage } from "../usage/quota.js";
import { deepseekChat } from "../wellness/logic/llm.js";
import { shanghaiParts, todayShanghai } from "../wellness/logic/time.js";
import { daySummary } from "../wellness/repo.js";
import { isMemoryEnabled } from "../memory/projection.js";
import type { AppDeps } from "../types.js";
import type { AppState } from "../state/routes.js";

export type ReportStats = {
  wellnessIncluded?: boolean;
  day: string;
  doneCount: number;
  doneTitles: string[];
  reviewCount: number;
  ideaCount: number;
  feedbackCount: number;
  focusMinutes: number;
  routineDoneCount: number;
  routineTitles?: string[];
  expenseTotalYuan: string;
  wellness: {
    kcal: number;
    waterMl: number;
    sleepMin: number;
    exerciseMin: number;
  };
  entryCount: number;
  isEmpty: boolean;
};

export function recordDay(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  const raw = typeof value === "number" || /^\d{12,}$/.test(String(value)) ? Number(value) : String(value);
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : todayShanghai(date);
}

export async function computeReportStats(db: NonNullable<AppDeps["db"]>, userId: string, day: string): Promise<ReportStats> {
  const stateRow = await db.one<{ state: unknown }>("SELECT state FROM user_app_state WHERE user_id = $1 LIMIT 1", [userId]);
  const state = readJson<AppState | null>(stateRow?.state, null);
  const done = (Array.isArray(state?.done) ? (state?.done as Array<Record<string, unknown>>) : [])
    .filter(item => recordDay(item.completed) === day);
  const ideas = (Array.isArray(state?.ideas) ? (state!.ideas as Array<Record<string, unknown>>) : [])
    .filter(item => recordDay(item.createdAt) === day);
  // Suspended module: preserve stored records, exclude them from current reports.
  const feedback = env.taskReflectionEnabled && Array.isArray(state?.feedback) ? state!.feedback : [];
  const wellness = env.wellnessEnabled ? await daySummary(db, userId, day) : null;
  const expense = await db.one<{ cents: number }>(
    "SELECT COALESCE(SUM(amount_cents), 0) AS cents FROM expenses WHERE user_id = $1 AND day = $2 AND deleted_at IS NULL AND kind = 'expense'",
    [userId, day],
  );
  const focus = await db.one<{ seconds: number }>(
    `SELECT COALESCE(SUM(elapsed_sec), 0) AS seconds FROM focus_sessions
     WHERE user_id = $1 AND status = 'done' AND (ended_at AT TIME ZONE 'Asia/Shanghai')::date = $2`,
    [userId, day],
  );
  const routine = await db.one<{ count: number }>(
    `SELECT COUNT(*) AS count FROM routine_checks c
     JOIN routines r ON r.id = c.routine_id WHERE r.user_id = $1 AND c.day = $2`,
    [userId, day],
  );
  const routineRows = await db.rows<{ title: string }>(
    `SELECT r.title FROM routine_checks c JOIN routines r ON r.id = c.routine_id
     WHERE r.user_id = $1 AND c.day = $2 ORDER BY c.checked_at ASC`,
    [userId, day],
  );
  const doneTitles = done.map((item) => String(item.title || "")).filter(Boolean).slice(0, 8);
  const entryCount = wellness?.entries.length || 0;
  const isEmpty = done.length === 0 && ideas.length === 0 && feedback.length === 0
    && entryCount === 0 && Number(routine?.count || 0) === 0 && Number(focus?.seconds || 0) === 0;
  return {
    wellnessIncluded: env.wellnessEnabled,
    day,
    doneCount: done.length,
    doneTitles,
    reviewCount: env.taskReflectionEnabled ? done.filter((item) => Boolean(item.reviewNote)).length : 0,
    ideaCount: ideas.length,
    feedbackCount: feedback.length,
    focusMinutes: Math.round(Number(focus?.seconds || 0) / 60),
    routineDoneCount: Number(routine?.count || 0),
    routineTitles: routineRows.map(item => item.title).slice(0, 50),
    expenseTotalYuan: (Number(expense?.cents || 0) / 100).toFixed(2),
    wellness: {
      kcal: wellness?.summary.kcal || 0,
      waterMl: wellness?.summary.water_ml || 0,
      sleepMin: wellness?.summary.sleep_min || 0,
      exerciseMin: wellness?.summary.exercise_min || 0,
    },
    entryCount,
    isEmpty,
  };
}

function templateNarrative(stats: ReportStats) {
  if (stats.isEmpty) return "今天还没有留下记录。没关系，什么时候开始都可以。";
  const parts: string[] = [];
  if (stats.doneCount) parts.push(`今天完成了 ${stats.doneCount} 件事${stats.doneTitles.length ? `：${stats.doneTitles.slice(0, 3).join("、")}` : ""}。`);
  if (stats.focusMinutes) parts.push(`专注了 ${stats.focusMinutes} 分钟。`);
  if (stats.entryCount) parts.push(`也记下了 ${stats.entryCount} 条健康记录。`);
  if (stats.routineDoneCount) parts.push(`Checklist 勾掉了 ${stats.routineDoneCount} 项。`);
  if (stats.ideaCount) parts.push(`还留了 ${stats.ideaCount} 个灵感。`);
  parts.push("慢慢来，已经很好了。想写两句的话，下面可以留一篇短日记。");
  return parts.join("");
}

/** No advice, no judgement, no raw text. Only aggregate stats reach the model. */
async function writeNarrative(db: AppDeps["db"], userId: string, stats: ReportStats) {
  const fallback = templateNarrative(stats);
  const { wellness, entryCount, expenseTotalYuan, ...activeStats } = stats;
  if (!env.deepseekKey || stats.isEmpty) return fallback;
  try {
    await assertCanCall(db, userId);
    const text = await deepseekChat({
      kind: "report",
      messages: [
        {
          role: "system",
          content: "你是陪伴型的记录助手。只用用户给的统计数字写两三句温和的回顾。禁止说教、批评、评价体重或摄入，禁止减脂、营养、训练处方类建议，禁止编造未给出的数字。不要提额度或费用。",
        },
        { role: "user", content: JSON.stringify(env.wellnessEnabled ? stats : activeStats) },
      ],
      onTool: () => "",
      onUsage: (usage, kind, status) => recordUsage(db, userId, kind, usage, status),
    });
    const clean = text.trim().slice(0, 500);
    return clean || fallback;
  } catch {
    return fallback;
  }
}

export async function generateReport(db: AppDeps["db"], userId: string, day: string) {
  const stats = await computeReportStats(db, userId, day);
  const narrative = await writeNarrative(db, userId, stats);
  const rows = await db.rows<{ diary: string | null }>(
    `INSERT INTO daily_reports (user_id, day, stats, narrative) VALUES ($1,$2,$3::jsonb,$4)
     ON CONFLICT (user_id, day) ${env.wellnessEnabled ? "DO UPDATE SET stats = EXCLUDED.stats, narrative = EXCLUDED.narrative" : "DO NOTHING"}
     RETURNING diary`,
    [userId, day, JSON.stringify(stats), narrative],
  );
  const saved = rows[0] || (!env.wellnessEnabled ? await db.one<{ diary: string | null }>("SELECT diary FROM daily_reports WHERE user_id = $1 AND day = $2", [userId, day]) : null);
  return { stats, narrative, diary: saved?.diary || null };
}

export function createReportRouter({ db }: AppDeps) {
  const router = Router();

  router.get(
    "/report",
    asyncRoute(async (req, res) => {
      const user = authUser(req);
      const day = dayOf(req.query.day);
      const row = await db.one<{ stats: unknown; narrative: string | null; diary: string | null }>(
        "SELECT stats, narrative, diary FROM daily_reports WHERE user_id = $1 AND day = $2",
        [user.id, day],
      );
      if (row && env.wellnessEnabled && readJson<ReportStats>(row.stats, {} as ReportStats).wellnessIncluded !== false) {
        return res.json({
          day,
          stats: readJson<ReportStats>(row.stats, {} as ReportStats),
          narrative: row.narrative,
          diary: row.diary,
          generated: true,
          memoryEnabled: isMemoryEnabled(),
        });
      }
      const report = await generateReport(db, user.id, day);
      return res.json({ day, ...report, generated: true });
    }),
  );

  router.post(
    "/report",
    asyncRoute(async (req, res) => {
      const day = dayOf(req.body?.day);
      return res.json({ day, ...(await generateReport(db, authUser(req).id, day)) });
    }),
  );

  router.patch(
    "/report/diary",
    asyncRoute(async (req, res) => {
      const day = dayOf(req.body?.day);
      const diary = String(req.body?.diary || "").slice(0, 500);
      const row = await db.one<{ stats: unknown; narrative: string | null }>(
        "SELECT stats, narrative FROM daily_reports WHERE user_id = $1 AND day = $2",
        [authUser(req).id, day],
      );
      if (!row) throw new HttpError(404, "not_found", "先生成今天的战报");
      await db.query(
        "UPDATE daily_reports SET diary = $3 WHERE user_id = $1 AND day = $2",
        [authUser(req).id, day, diary],
      );
      return res.json({ ok: true, diary });
    }),
  );

  /** M01-F5: in-app reminder only (no push). */
  router.get(
    "/report/reminder",
    asyncRoute(async (req, res) => {
      const user = authUser(req);
      const hour = shanghaiParts().hour;
      const row = await db.one<{ day: string }>(
        "SELECT day FROM daily_reports WHERE user_id = $1 AND day = $2",
        [user.id, todayShanghai()],
      );
      return res.json({ shouldRemind: hour >= 21 && !row });
    }),
  );

  return router;
}
