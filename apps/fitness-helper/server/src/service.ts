import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { catalogStats } from "./catalog.js";
import { one, rowsOf, run, transaction, type UserRow } from "./db.js";
import { env, LIMIT_YUAN, WARN_YUAN } from "./env.js";
import { FOOD_BY_ID } from "./catalog.js";
import { recalcItem, sumItems, type ResolvedItem } from "./food.js";
import { KNOWLEDGE } from "./knowledge.js";
import { costLi, liToYuan } from "./pricing.js";
import { addDays, monthShanghai, nowIso, shanghaiParts, shortDay, todayShanghai, weekdayLabel } from "./time.js";
import type { TokenUsage } from "./llm.js";

export class HttpError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function publicUser(user: UserRow) {
  return {
    id: user.id,
    email: user.email,
    onboarding_completed: Boolean(user.onboarding_completed),
    cloud_consent: user.cloud_consent === null ? null : Boolean(user.cloud_consent),
    gender: user.gender,
    birth_year: user.birth_year,
    age_band: user.age_band,
    goals: user.goals_json ? (JSON.parse(user.goals_json) as string[]) : [],
    water_goal_ml: user.water_goal_ml,
    weight_kg: user.weight_kg,
    weight_skipped: Boolean(user.weight_skipped),
    created_at: user.created_at,
  };
}

export function hashSecret(value: string) {
  return createHash("sha256").update(`${env.secret}:${value}`).digest("hex");
}

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 32).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string) {
  const [algo, salt, hex] = stored.split("$");
  if (algo !== "scrypt" || !salt || !hex) return false;
  const actual = scryptSync(password, salt, 32);
  const expected = Buffer.from(hex, "hex");
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(actual, expected);
}

export function getUser(id: string) {
  return one<UserRow>("SELECT * FROM users WHERE id = ?", id);
}

export function createSession(userId: string) {
  const token = randomBytes(32).toString("hex");
  const now = nowIso();
  const expires = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
  run(
    "INSERT INTO sessions (id, user_id, token_hash, created_at, expires_at) VALUES (?,?,?,?,?)",
    randomBytes(16).toString("hex"),
    userId,
    hashSecret(token),
    now,
    expires,
  );
  return token;
}

export function userFromToken(token: string | null | undefined) {
  if (!token) return undefined;
  const hash = hashSecret(token);
  const now = nowIso();
  const session = one<{ user_id: string }>("SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > ?", hash, now);
  if (session) return getUser(session.user_id);
  const robot = one<{ id: string; user_id: string }>(
    "SELECT id, user_id FROM robot_tokens WHERE token_hash = ? AND revoked = 0",
    hash,
  );
  if (!robot) return undefined;
  run("UPDATE robot_tokens SET last_used_at = ? WHERE id = ?", now, robot.id);
  return getUser(robot.user_id);
}

export function destroySession(token: string | null | undefined) {
  if (!token) return;
  run("DELETE FROM sessions WHERE token_hash = ?", hashSecret(token));
}

export function register(email: string, password: string) {
  const normalized = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) throw new HttpError(400, "bad_email", "邮箱格式不对");
  if (password.length < 8 || password.length > 72) throw new HttpError(400, "bad_password", "密码至少 8 位");
  if (one("SELECT id FROM users WHERE email = ?", normalized)) throw new HttpError(409, "exists", "这个邮箱已经注册，请直接登录");
  const id = randomBytes(16).toString("hex");
  run(
    "INSERT INTO users (id, email, password_hash, created_at) VALUES (?,?,?,?)",
    id,
    normalized,
    hashPassword(password),
    nowIso(),
  );
  const token = createSession(id);
  return { token, user: getUser(id)! };
}

export function login(email: string, password: string) {
  const normalized = email.trim().toLowerCase();
  const user = one<UserRow>("SELECT * FROM users WHERE email = ?", normalized);
  if (!user || !verifyPassword(password, user.password_hash)) {
    throw new HttpError(401, "bad_login", "邮箱或密码不正确");
  }
  return { token: createSession(user.id), user };
}

const GOALS = ["增肌", "减脂", "维持", "睡眠"];
const BANDS = ["18岁以下", "18–25", "26–35", "36–45", "46–55", "56岁以上"];

export function completeOnboarding(user: UserRow, body: Record<string, unknown>) {
  if ("medical_history" in body || "medications" in body || "病史" in body || "用药" in body) {
    throw new HttpError(400, "medical_field", "不会记录病史或用药");
  }
  const gender = String(body.gender || "");
  if (!["female", "male", "custom"].includes(gender)) throw new HttpError(400, "gender", "请选择性别或自选水量");
  let water = gender === "female" ? 1500 : gender === "male" ? 1700 : Number(body.water_goal_ml);
  if (!Number.isFinite(water) || water < 500 || water > 6000) throw new HttpError(400, "water", "喝水目标请填 500 到 6000 毫升");
  const birthYear = body.birth_year === undefined || body.birth_year === null || body.birth_year === "" ? null : Number(body.birth_year);
  const ageBand = body.age_band ? String(body.age_band) : null;
  const yearNow = Number(todayShanghai().slice(0, 4));
  if (birthYear !== null && (!Number.isInteger(birthYear) || birthYear < 1920 || birthYear > yearNow)) {
    throw new HttpError(400, "age", "出生年份不合理");
  }
  if (ageBand && !BANDS.includes(ageBand)) throw new HttpError(400, "age", "年龄段不在选项里");
  if (birthYear === null && !ageBand) throw new HttpError(400, "age", "请填写出生年份或年龄段");
  const goals = Array.isArray(body.goals) ? body.goals.map(String) : [];
  if (goals.some((goal) => !GOALS.includes(goal))) throw new HttpError(400, "goals", "目标不在选项里");
  if (typeof body.cloud_consent !== "boolean") throw new HttpError(400, "consent", "请明确是否同意云端处理");
  run(
    `UPDATE users SET onboarding_completed = 1, cloud_consent = ?, gender = ?, birth_year = ?, age_band = ?, goals_json = ?, water_goal_ml = ? WHERE id = ?`,
    body.cloud_consent ? 1 : 0,
    gender,
    birthYear,
    ageBand,
    JSON.stringify(goals),
    Math.round(water),
    user.id,
  );
  return getUser(user.id)!;
}

export function setConsent(userId: string, consent: boolean) {
  run("UPDATE users SET cloud_consent = ? WHERE id = ?", consent ? 1 : 0, userId);
  return getUser(userId)!;
}

export function updateProfile(user: UserRow, body: Record<string, unknown>) {
  if ("medical_history" in body || "medications" in body) throw new HttpError(400, "medical_field", "不会记录病史或用药");
  const next = { ...user };
  if (body.water_goal_ml !== undefined) {
    const water = Number(body.water_goal_ml);
    if (!Number.isFinite(water) || water < 500 || water > 6000) throw new HttpError(400, "water", "喝水目标请填 500 到 6000 毫升");
    next.water_goal_ml = Math.round(water);
  }
  if (body.weight_kg !== undefined && body.weight_kg !== null && body.weight_kg !== "") {
    const weight = Number(body.weight_kg);
    if (!Number.isFinite(weight) || weight < 30 || weight > 250) throw new HttpError(400, "weight", "体重请填 30 到 250 公斤");
    next.weight_kg = Math.round(weight * 10) / 10;
    next.weight_skipped = 0;
  }
  if (body.weight_skip === true) {
    next.weight_skipped = 1;
  }
  if (body.gender) {
    const gender = String(body.gender);
    if (!["female", "male", "custom"].includes(gender)) throw new HttpError(400, "gender", "性别选项无效");
    next.gender = gender;
    if (gender === "female" && body.keep_water !== true) next.water_goal_ml = 1500;
    if (gender === "male" && body.keep_water !== true) next.water_goal_ml = 1700;
  }
  if (Array.isArray(body.goals)) {
    const goals = body.goals.map(String);
    if (goals.some((goal) => !GOALS.includes(goal))) throw new HttpError(400, "goals", "目标不在选项里");
    next.goals_json = JSON.stringify(goals);
  }
  run(
    "UPDATE users SET water_goal_ml = ?, weight_kg = ?, weight_skipped = ?, gender = ?, goals_json = ? WHERE id = ?",
    next.water_goal_ml,
    next.weight_kg,
    next.weight_skipped,
    next.gender,
    next.goals_json,
    user.id,
  );
  return getUser(user.id)!;
}

export function requireOnboarded(user: UserRow) {
  if (!user.onboarding_completed) throw new HttpError(403, "onboarding_required", "先完成开始之前的几件事");
}

export function requireConsent(user: UserRow) {
  requireOnboarded(user);
  if (user.cloud_consent !== 1) throw new HttpError(403, "cloud_consent_required", "还没有同意云端处理，对话先不能用");
}

export function recordEvent(userId: string, kind: string) {
  run("INSERT INTO events (user_id, created_at, day, kind) VALUES (?,?,?,?)", userId, nowIso(), todayShanghai(), kind);
}

export function monthUsage(userId: string, month = monthShanghai()) {
  const row = one<{ li: number; tokens: number; calls: number }>(
    `SELECT COALESCE(SUM(cost_li),0) AS li,
            COALESCE(SUM(prompt_tokens + completion_tokens),0) AS tokens,
            COALESCE(SUM(CASE WHEN status = 'ok' THEN 1 ELSE 0 END),0) AS calls
     FROM usage_calls WHERE user_id = ? AND month = ?`,
    userId,
    month,
  );
  const li = Number(row?.li || 0);
  const yuan = liToYuan(li);
  return {
    month,
    li,
    yuan,
    yuan_text: yuan.toFixed(2),
    tokens: Number(row?.tokens || 0),
    calls: Number(row?.calls || 0),
    limit: LIMIT_YUAN,
    warn_at: WARN_YUAN,
    warn: yuan >= WARN_YUAN && yuan < LIMIT_YUAN,
    blocked: yuan >= LIMIT_YUAN,
  };
}

export function estimateNextLi(userId: string) {
  try {
    const recent = rowsOf<{ cost_li: number }>(
      "SELECT cost_li FROM usage_calls WHERE user_id = ? AND status = 'ok' ORDER BY created_at DESC LIMIT 10",
      userId,
    );
    if (!recent.length) return 80;
    const avg = recent.reduce((sum, row) => sum + Number(row.cost_li), 0) / recent.length;
    return Math.min(300, Math.max(20, Math.round(avg)));
  } catch {
    return 500;
  }
}

export function assertCanCall(userId: string) {
  const usage = monthUsage(userId);
  const estimate = estimateNextLi(userId);
  if (usage.li >= LIMIT_YUAN * 1000 || usage.li + estimate >= LIMIT_YUAN * 1000) {
    recordEvent(userId, "quota_block");
    throw new HttpError(403, "quota", "本月额度已用完，对话已暂停");
  }
}

export function recordUsage(userId: string, kind: string, usage: TokenUsage, status: "ok" | "error" | "timeout") {
  const at = new Date();
  const cost = status === "ok" ? costLi({ cached: usage.cached, miss: usage.miss, completion: usage.completion, at }) : 0;
  run(
    `INSERT INTO usage_calls (id, user_id, created_at, month, day, kind, model, prompt_tokens, completion_tokens, cached_tokens, miss_tokens, peak, cost_li, status)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    randomBytes(16).toString("hex"),
    userId,
    nowIso(),
    monthShanghai(at),
    todayShanghai(at),
    kind,
    env.deepseekModel,
    usage.prompt,
    usage.completion,
    usage.cached,
    usage.miss,
    usage.peak ? 1 : 0,
    cost,
    status,
  );
}

export function cacheGet<T>(key: string): T | undefined {
  const row = one<{ result_json: string }>("SELECT result_json FROM parse_cache WHERE cache_key = ?", key);
  if (!row) return undefined;
  return JSON.parse(row.result_json) as T;
}

export function cacheSet(key: string, value: unknown) {
  run(
    "INSERT INTO parse_cache (cache_key, result_json, created_at) VALUES (?,?,?) ON CONFLICT(cache_key) DO UPDATE SET result_json = excluded.result_json",
    key,
    JSON.stringify(value),
    nowIso(),
  );
}

export type EntryRow = {
  id: string;
  user_id: string;
  day: string;
  kind: string;
  created_at: string;
  source_text: string | null;
  estimated: number;
  kcal: number;
  protein_g: number;
  carb_g: number;
  fat_g: number;
  water_ml: number;
  sleep_min: number;
  exercise_min: number;
  detail_json: string;
};

export function listEntries(userId: string, day: string) {
  return rowsOf<EntryRow>("SELECT * FROM entries WHERE user_id = ? AND day = ? ORDER BY created_at ASC", userId, day).map((entry) => ({
    ...entry,
    detail: JSON.parse(entry.detail_json),
  }));
}

export function waterSuggestion(base: number, exerciseMin: number) {
  // 只看运动分钟。不读心率、血氧、压力。
  if (exerciseMin <= 0 || base <= 0) return null;
  const add = Math.min(Math.ceil(exerciseMin / 30) * 300, base * 0.5);
  return { add_ml: Math.round(add), target_ml: Math.round(base + add), label: "建议，可改" };
}

export function daySummary(user: UserRow, day: string) {
  const entries = listEntries(user.id, day);
  const totals = entries.reduce(
    (acc, entry) => {
      acc.kcal += Number(entry.kcal);
      acc.protein_g += Number(entry.protein_g);
      acc.carb_g += Number(entry.carb_g);
      acc.fat_g += Number(entry.fat_g);
      acc.water_ml += Number(entry.water_ml);
      acc.sleep_min += Number(entry.sleep_min);
      acc.exercise_min += Number(entry.exercise_min);
      acc.exercise_kcal += entry.kind === "exercise" ? Number(entry.kcal) : 0;
      if (entry.kind === "food") acc.food_estimated = true;
      if (entry.kind === "exercise" && entry.estimated) acc.exercise_estimated = true;
      return acc;
    },
    {
      kcal: 0,
      protein_g: 0,
      carb_g: 0,
      fat_g: 0,
      water_ml: 0,
      sleep_min: 0,
      exercise_min: 0,
      exercise_kcal: 0,
      food_estimated: false,
      exercise_estimated: false,
    },
  );
  const sleepEntry = [...entries].reverse().find((entry) => entry.kind === "sleep");
  const sleepDetail = (sleepEntry?.detail || {}) as { bedtime?: string | null; wake?: string | null };
  totals.protein_g = Math.round(totals.protein_g * 10) / 10;
  totals.carb_g = Math.round(totals.carb_g * 10) / 10;
  totals.fat_g = Math.round(totals.fat_g * 10) / 10;
  totals.kcal = Math.round(totals.kcal);
  const base = user.water_goal_ml || 1500;
  const setting = one<{ water_goal_ml: number | null; suggestion_applied: number }>(
    "SELECT water_goal_ml, suggestion_applied FROM day_settings WHERE user_id = ? AND day = ?",
    user.id,
    day,
  );
  const goal = setting?.water_goal_ml || base;
  const suggestion = waterSuggestion(base, totals.exercise_min);
  const showSuggestion = Boolean(suggestion && goal < suggestion.target_ml);
  return {
    day,
    label: shortDay(day),
    weekday: weekdayLabel(day),
    is_today: day === todayShanghai(),
    base_water_ml: base,
    summary: {
      ...totals,
      water_goal_ml: goal,
      water_ratio: goal ? Math.round((totals.water_ml / goal) * 100) : 0,
      sleep_bedtime: sleepDetail.bedtime || null,
      sleep_wake: sleepDetail.wake || null,
    },
    suggestion: showSuggestion ? suggestion : null,
    entries,
    usage: monthUsage(user.id),
  };
}

export function insertEntry(input: {
  userId: string;
  day: string;
  kind: string;
  sourceText?: string | null;
  estimated?: boolean;
  kcal?: number;
  protein_g?: number;
  carb_g?: number;
  fat_g?: number;
  water_ml?: number;
  sleep_min?: number;
  exercise_min?: number;
  detail: unknown;
}) {
  const id = randomBytes(16).toString("hex");
  run(
    `INSERT INTO entries (id, user_id, day, kind, created_at, source_text, estimated, kcal, protein_g, carb_g, fat_g, water_ml, sleep_min, exercise_min, detail_json)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    id,
    input.userId,
    input.day,
    input.kind,
    nowIso(),
    input.sourceText || null,
    input.estimated ? 1 : 0,
    input.kcal || 0,
    input.protein_g || 0,
    input.carb_g || 0,
    input.fat_g || 0,
    input.water_ml || 0,
    input.sleep_min || 0,
    input.exercise_min || 0,
    JSON.stringify(input.detail),
  );
  recordEvent(input.userId, "log");
  return id;
}

export function saveFoodEntry(userId: string, day: string, source: string, items: ResolvedItem[]) {
  const totals = sumItems(items);
  for (const item of items) recordEvent(userId, item.lookup === "table" ? "lookup_hit" : "lookup_miss");
  const id = insertEntry({
    userId,
    day,
    kind: "food",
    sourceText: source,
    estimated: true,
    ...totals,
    detail: { items },
  });
  return { id, totals, items };
}

export function replaceFoodItems(userId: string, entryId: string, items: ResolvedItem[]) {
  const entry = one<EntryRow>("SELECT * FROM entries WHERE id = ? AND user_id = ?", entryId, userId);
  if (!entry || entry.kind !== "food") throw new HttpError(404, "not_found", "没有这条饮食");
  const totals = sumItems(items);
  run(
    "UPDATE entries SET kcal = ?, protein_g = ?, carb_g = ?, fat_g = ?, water_ml = ?, detail_json = ?, estimated = 1 WHERE id = ?",
    totals.kcal,
    totals.protein_g,
    totals.carb_g,
    totals.fat_g,
    totals.water_ml,
    JSON.stringify({ items }),
    entryId,
  );
  return { id: entryId, totals, items };
}

export function updateFoodGrams(userId: string, entryId: string, index: number, grams: number) {
  const entry = one<EntryRow>("SELECT * FROM entries WHERE id = ? AND user_id = ?", entryId, userId);
  if (!entry || entry.kind !== "food") throw new HttpError(404, "not_found", "没有这条饮食");
  if (!Number.isFinite(grams) || grams <= 0 || grams > 5000) throw new HttpError(400, "grams", "克重不合理");
  const detail = JSON.parse(entry.detail_json) as { items: ResolvedItem[] };
  if (!detail.items[index]) throw new HttpError(400, "grams", "没有这味食材");
  detail.items[index] = recalcItem(detail.items[index], grams);
  detail.items[index].grams_estimated = false;
  return replaceFoodItems(userId, entryId, detail.items);
}

export function deleteEntry(userId: string, entryId: string) {
  const result = run("DELETE FROM entries WHERE id = ? AND user_id = ?", entryId, userId);
  if (!result.changes) throw new HttpError(404, "not_found", "没有这条记录");
}

export function setDayWaterGoal(userId: string, day: string, ml: number) {
  if (!Number.isFinite(ml) || ml < 500 || ml > 8000) throw new HttpError(400, "water", "喝水目标请填 500 到 8000 毫升");
  run(
    `INSERT INTO day_settings (user_id, day, water_goal_ml, suggestion_applied) VALUES (?,?,?,0)
     ON CONFLICT(user_id, day) DO UPDATE SET water_goal_ml = excluded.water_goal_ml`,
    userId,
    day,
    Math.round(ml),
  );
}

export function applyWaterSuggestion(user: UserRow, day: string) {
  const summary = daySummary(user, day);
  if (!summary.suggestion) throw new HttpError(400, "suggestion", "今天没有可应用的运动补水建议");
  run(
    `INSERT INTO day_settings (user_id, day, water_goal_ml, suggestion_applied) VALUES (?,?,?,1)
     ON CONFLICT(user_id, day) DO UPDATE SET water_goal_ml = excluded.water_goal_ml, suggestion_applied = 1`,
    user.id,
    day,
    summary.suggestion.target_ml,
  );
  return summary.suggestion.target_ml;
}

const DRINK_IDS: Record<string, string> = {
  白水: "water",
  茶: "tea",
  咖啡: "amer",
  无糖汽水: "diet-cola",
  含糖饮料: "sugary",
  酒: "generic-alcohol",
};

export function addManualDrink(userId: string, day: string, ml: number, beverage: string) {
  const id = DRINK_IDS[beverage];
  const food = id ? FOOD_BY_ID.get(id) : undefined;
  if (!food) throw new HttpError(400, "drink", "饮料类型不在选项里");
  if (!Number.isFinite(ml) || ml <= 0 || ml > 5000) throw new HttpError(400, "ml", "毫升数不合理");
  const { resolveTableItem } = requireFood();
  const item = resolveTableItem({ food, grams: ml, gramsEstimated: false, portion: `${ml} ml`, state: "饮品" });
  if (food.flag === "alcohol" || item.kcal > 0) {
    return saveFoodEntry(userId, day, `${beverage}${ml}ml`, [item]);
  }
  const entryId = insertEntry({
    userId,
    day,
    kind: "water",
    sourceText: `${beverage}${ml}ml`,
    water_ml: ml,
    detail: { ml, beverage, counts: true },
  });
  return { id: entryId, totals: { kcal: 0, protein_g: 0, carb_g: 0, fat_g: 0, water_ml: ml }, items: [item] };
}

function requireFood() {
  return { resolveTableItem } as { resolveTableItem: typeof import("./food.js").resolveTableItem };
}

import { resolveTableItem } from "./food.js";

function isHm(value: string) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function shanghaiClock(date = new Date()) {
  const parts = shanghaiParts(date);
  return `${String(parts.hour).padStart(2, "0")}:${String(parts.minute).padStart(2, "0")}`;
}

function minutesBetween(bed: string, wake: string) {
  const [bh, bm] = bed.split(":").map(Number);
  const [wh, wm] = wake.split(":").map(Number);
  let diff = wh * 60 + wm - (bh * 60 + bm);
  if (diff < 0) diff += 24 * 60;
  return diff > 0 ? diff : null;
}

function findOpenSleep(userId: string) {
  const rows = rowsOf<EntryRow>("SELECT * FROM entries WHERE user_id = ? AND kind = 'sleep' ORDER BY created_at DESC LIMIT 8", userId);
  return rows.find((row) => {
    const detail = JSON.parse(row.detail_json) as { bedtime?: string | null; wake?: string | null };
    return Boolean(detail.bedtime) && !detail.wake;
  });
}

export function addSleep(
  userId: string,
  day: string,
  input: { minutes?: number | null; bedtime?: string | null; wake?: string | null },
) {
  const bedtime = input.bedtime === "now" ? shanghaiClock() : input.bedtime || null;
  const wake = input.wake === "now" ? shanghaiClock() : input.wake || null;
  let minutes = input.minutes ?? null;
  if (bedtime && !isHm(bedtime)) throw new HttpError(400, "sleep", "入睡时间请用 23:10 这种格式");
  if (wake && !isHm(wake)) throw new HttpError(400, "sleep", "起床时间请用 07:10 这种格式");
  if (wake && !bedtime && minutes == null) {
    const open = findOpenSleep(userId);
    if (open) {
      const detail = JSON.parse(open.detail_json) as { bedtime?: string | null; wake?: string | null; minutes?: number | null };
      const span = detail.bedtime ? minutesBetween(detail.bedtime, wake) : null;
      if (span != null && span > 20 * 60) throw new HttpError(400, "sleep", "睡眠时长不合理");
      run(
        "UPDATE entries SET sleep_min = ?, day = ?, detail_json = ? WHERE id = ?",
        span || 0,
        day,
        JSON.stringify({ ...detail, wake, minutes: span }),
        open.id,
      );
      return { id: open.id, minutes: span, bedtime: detail.bedtime || null, wake };
    }
  }
  if (bedtime && wake && minutes == null) minutes = minutesBetween(bedtime, wake);
  if (minutes != null && (!Number.isFinite(minutes) || minutes <= 0 || minutes > 20 * 60)) {
    throw new HttpError(400, "sleep", "睡眠时长不合理");
  }
  if (minutes == null && !bedtime && !wake) throw new HttpError(400, "sleep", "请写下睡眠时长，或入睡、起床时间");
  const rounded = minutes ? Math.round(minutes) : null;
  const id = insertEntry({
    userId,
    day,
    kind: "sleep",
    sleep_min: rounded || 0,
    detail: { minutes: rounded, bedtime, wake },
  });
  return { id, minutes: rounded, bedtime, wake };
}

export function exerciseKcal(met: number, kg: number, minutes: number) {
  return Math.round(met * kg * (minutes / 60));
}

export function effectiveWeight(user: UserRow) {
  if (user.weight_kg) return { kg: user.weight_kg, assumed: false };
  return { kg: 58, assumed: true };
}

export function addExercise(input: {
  user: UserRow;
  day: string;
  activity: string;
  met: number;
  minutes: number;
  kcal: number | null;
  unclassified?: boolean;
  weightKg?: number;
  skipWeight?: boolean;
}) {
  if (!Number.isFinite(input.minutes) || input.minutes <= 0 || input.minutes > 600) {
    throw new HttpError(400, "exercise", "运动时长不合理");
  }
  let estimated = false;
  let kcal = input.kcal;
  let weightNote = input.user.weight_kg;
  if (kcal === null || kcal === undefined || Number.isNaN(kcal)) {
    let user = input.user;
    if (input.weightKg) {
      user = updateProfile(user, { weight_kg: input.weightKg });
    } else if (input.skipWeight) {
      user = updateProfile(user, { weight_skip: true });
    } else if (!user.weight_kg && !user.weight_skipped) {
      return { need_weight: true as const, user };
    }
    const weight = effectiveWeight(user);
    kcal = exerciseKcal(input.met, weight.kg, input.minutes);
    estimated = true;
    weightNote = weight.kg;
    input = { ...input, user };
  }
  const id = insertEntry({
    userId: input.user.id,
    day: input.day,
    kind: "exercise",
    estimated,
    kcal: Math.round(kcal),
    exercise_min: Math.round(input.minutes),
    detail: {
      activity: input.activity,
      minutes: Math.round(input.minutes),
      kcal: Math.round(kcal),
      met: input.met,
      weight_kg: weightNote,
      estimated,
      unclassified: Boolean(input.unclassified),
      user_provided: !estimated,
    },
  });
  return { need_weight: false as const, id, kcal: Math.round(kcal), estimated, user: getUser(input.user.id)! };
}

export function setPending(userId: string, pending: unknown) {
  run("UPDATE users SET pending_json = ? WHERE id = ?", pending ? JSON.stringify(pending) : null, userId);
}

export function setTopics(userId: string, ids: string[]) {
  run("UPDATE users SET last_topic_json = ? WHERE id = ?", JSON.stringify(ids), userId);
}

export function saveMessage(userId: string, role: string, content: string, day: string, meta: unknown) {
  const id = randomBytes(12).toString("hex");
  run(
    "INSERT INTO messages (id, user_id, role, content, day, created_at, meta_json) VALUES (?,?,?,?,?,?,?)",
    id,
    userId,
    role,
    content,
    day,
    nowIso(),
    JSON.stringify(meta || {}),
  );
  return id;
}

export function listMessages(userId: string, limit = 80) {
  const rows = rowsOf<{ id: string; role: string; content: string; day: string; created_at: string; meta_json: string }>(
    "SELECT * FROM messages WHERE user_id = ? ORDER BY created_at DESC LIMIT ?",
    userId,
    limit,
  );
  return rows.reverse().map((row) => ({ ...row, meta: JSON.parse(row.meta_json || "{}") }));
}

export function weekDays(day: string) {
  const index = new Date(`${day}T00:00:00Z`).getUTCDay();
  const mondayOffset = index === 0 ? -6 : 1 - index;
  const monday = addDays(day, mondayOffset);
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(monday, i);
    return { day: date, weekday: weekdayLabel(date), date: Number(date.slice(-2)), selected: date === day };
  });
}

export function monthMarks(userId: string, month: string) {
  const rows = rowsOf<{ day: string }>(
    "SELECT DISTINCT day FROM entries WHERE user_id = ? AND day LIKE ?",
    userId,
    `${month}-%`,
  );
  return rows.map((row) => row.day);
}

export function exportUser(user: UserRow) {
  const { password_hash: _hidden, ...rest } = user;
  return {
    exported_at: nowIso(),
    account: publicUser(rest as UserRow),
    entries: rowsOf("SELECT id, day, kind, created_at, source_text, estimated, kcal, protein_g, carb_g, fat_g, water_ml, sleep_min, exercise_min, detail_json FROM entries WHERE user_id = ? ORDER BY created_at", user.id),
    messages: rowsOf("SELECT id, role, content, day, created_at, meta_json FROM messages WHERE user_id = ? ORDER BY created_at", user.id),
    usage: rowsOf("SELECT month, day, kind, model, prompt_tokens, completion_tokens, cached_tokens, miss_tokens, peak, cost_li, status, created_at FROM usage_calls WHERE user_id = ?", user.id),
    day_settings: rowsOf("SELECT day, water_goal_ml, suggestion_applied FROM day_settings WHERE user_id = ?", user.id),
  };
}

export function deleteAccount(userId: string) {
  transaction(() => {
    for (const table of ["sessions", "robot_tokens", "entries", "messages", "usage_calls", "events", "day_settings"]) {
      run(`DELETE FROM ${table} WHERE user_id = ?`, userId);
    }
    run("DELETE FROM users WHERE id = ?", userId);
  });
}

export function createRobotToken(userId: string, label: string) {
  const secret = `c02r_${randomBytes(24).toString("hex")}`;
  const id = randomBytes(8).toString("hex");
  run(
    "INSERT INTO robot_tokens (id, user_id, token_hash, label, token_prefix, created_at) VALUES (?,?,?,?,?,?)",
    id,
    userId,
    hashSecret(secret),
    label || "机器人",
    secret.slice(0, 12),
    nowIso(),
  );
  return { id, token: secret, prefix: secret.slice(0, 12) };
}

export function listRobotTokens(userId: string) {
  return rowsOf("SELECT id, label, token_prefix, created_at, last_used_at, revoked FROM robot_tokens WHERE user_id = ? ORDER BY created_at DESC", userId);
}

export function revokeRobotToken(userId: string, id: string) {
  run("UPDATE robot_tokens SET revoked = 1 WHERE user_id = ? AND id = ?", userId, id);
}

export function metrics(userId: string) {
  const month = monthShanghai();
  const refusals = rowsOf<{ kind: string; n: number }>(
    "SELECT kind, COUNT(*) AS n FROM events WHERE user_id = ? AND day LIKE ? GROUP BY kind",
    userId,
    `${month}-%`,
  );
  const hits = Number(refusals.find((row) => row.kind === "lookup_hit")?.n || 0);
  const misses = Number(refusals.find((row) => row.kind === "lookup_miss")?.n || 0);
  return {
    catalog: catalogStats(),
    knowledge: KNOWLEDGE.length,
    month: Object.fromEntries(refusals.map((row) => [row.kind, row.n])),
    lookup_rate: hits + misses ? hits / (hits + misses) : null,
  };
}

export function readCookie(header: string | undefined, name: string) {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

export function bearer(header: string | undefined) {
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}
