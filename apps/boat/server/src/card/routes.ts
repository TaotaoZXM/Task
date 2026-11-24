/**
 * Digital card: a small shareable profile assembled from the signed-in account
 * and the user's own task records. The editable part lives in
 * `user_app_state.digitalCard`, so it rides along with the existing state
 * sync, export and delete-account flows without a new migration.
 *
 * GET  /api/card  -> card + counts
 * PATCH /api/card  -> update the editable fields
 */
import { Router } from "express";
import { asyncRoute } from "../http.js";
import { authUser } from "../auth/session.js";
import { HttpError } from "../errors.js";
import { nowMsIso, readJson } from "../db/pool.js";
import { usableState, validateTaskLimits, type AppState } from "../state/routes.js";
import type { AppDeps } from "../types.js";

type Card = {
  name: string;
  title: string;
  bio: string;
  phone: string;
  website: string;
  showEmail: boolean;
};

const LIMITS = { name: 24, title: 40, bio: 140, phone: 30, website: 120 } as const;
const EMPTY: Card = { name: "", title: "", bio: "", phone: "", website: "", showEmail: false };

function readState(row: { state: unknown } | null | undefined): AppState {
  const state = row ? readJson<AppState | null>(row.state, null) : null;
  return usableState(state) ? state : { version: 1 };
}

function text(value: unknown, max: number, field: string): string {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") throw new HttpError(400, field, `${field} 只能是文字`);
  const trimmed = value.trim();
  if (Array.from(trimmed).length > max) throw new HttpError(400, field, `${field} 最多 ${max} 字`);
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) throw new HttpError(400, field, `${field} 含有不支持的字符`);
  return trimmed;
}

function website(value: string) {
  if (!value) return "";
  if (!/^https?:\/\/[^\s.]+\.[^\s]+$/i.test(value) || value.length > LIMITS.website) {
    throw new HttpError(400, "website", "网址请填写完整的 http:// 或 https:// 地址");
  }
  return value;
}

function parseCard(body: Record<string, unknown>, base: Card): Card {
  const next: Card = { ...base };
  for (const field of ["name", "title", "bio", "phone", "website"] as const) {
    if (field in body) next[field] = text(body[field], LIMITS[field], field);
  }
  next.website = website(next.website);
  if ("showEmail" in body) {
    if (typeof body.showEmail !== "boolean") throw new HttpError(400, "showEmail", "邮箱公开选项不正确");
    next.showEmail = body.showEmail;
  }
  return next;
}

function storedCard(raw: unknown): Card {
  if (!raw || typeof raw !== "object") return { ...EMPTY };
  const value = raw as Record<string, unknown>;
  const clean = { ...EMPTY };
  for (const field of ["name", "title", "bio", "phone", "website"] as const) {
    try { clean[field] = text(value[field], LIMITS[field], field); } catch { clean[field] = ""; }
  }
  try { clean.website = website(clean.website); } catch { clean.website = ""; }
  clean.showEmail = value.showEmail === true;
  return clean;
}

/** Only what the owner chose to expose. Email is withheld unless opted in. */
function publicCard(card: Card, email: string, username: string) {
  return {
    name: card.name || username || "UpLoop 用户",
    title: card.title,
    bio: card.bio,
    phone: card.phone,
    website: card.website,
    email: card.showEmail ? email : "",
    showEmail: card.showEmail,
  };
}

function counts(state: AppState) {
  const todo = Array.isArray(state.todo) ? state.todo : [];
  const done = Array.isArray(state.done) ? state.done : [];
  return {
    open: todo.filter(i => i && !Boolean((i as Record<string, unknown>).completed)).length,
    done: done.length,
    ideas: Array.isArray(state.ideas) ? state.ideas.length : 0,
    checklists: Array.isArray(state.routines) ? state.routines.length : 0,
  };
}

export function createCardRouter({ db }: AppDeps) {
  const router = Router();

  router.get("/card", asyncRoute(async (req, res) => {
    const user = authUser(req);
    const row = await db.query<{ state: unknown }>("SELECT state FROM user_app_state WHERE user_id = $1 LIMIT 1", [user.id]);
    const state = readState(row.rows[0]);
    const card = storedCard(state.digitalCard);
    return res.json({ card: publicCard(card, user.email || "", user.username || ""), stats: counts(state) });
  }));

  router.patch("/card", asyncRoute(async (req, res) => {
    const user = authUser(req);
    const body = (req.body || {}) as Record<string, unknown>;
    const saved = await db.tx(async tx => {
      const row = await tx.query<{ state: unknown }>("SELECT state FROM user_app_state WHERE user_id = $1 LIMIT 1 FOR UPDATE", [user.id]);
      const state = readState(row.rows[0]);
      const next = parseCard(body, storedCard(state.digitalCard));
      state.digitalCard = next;
      const limit = validateTaskLimits(state);
      if (limit) throw new HttpError(400, "task_limit", limit);
      await tx.query(
        "INSERT INTO user_app_state (user_id, state, updated_at) VALUES ($1, $2::jsonb, $3::timestamptz) ON CONFLICT (user_id) DO UPDATE SET state = EXCLUDED.state, updated_at = EXCLUDED.updated_at",
        [user.id, JSON.stringify(state), nowMsIso()],
      );
      return next;
    });
    return res.json({ card: publicCard(saved, user.email || "", user.username || "") });
  }));

  return router;
}

export { storedCard, counts };
