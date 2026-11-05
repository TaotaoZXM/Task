import fs from "node:fs";
import path from "node:path";
import Fastify, { type FastifyReply, type FastifyRequest } from "fastify";
import fastifyStatic from "@fastify/static";
import { catalogStats } from "./catalog.js";
import { handleChat } from "./chat.js";
import { initDb } from "./db.js";
import { env } from "./env.js";
import { KNOWLEDGE } from "./knowledge.js";
import {
  addExercise,
  addManualDrink,
  addSleep,
  applyWaterSuggestion,
  bearer,
  completeOnboarding,
  createRobotToken,
  daySummary,
  deleteAccount,
  deleteEntry,
  destroySession,
  exportUser,
  HttpError,
  listMessages,
  listRobotTokens,
  login,
  metrics,
  monthMarks,
  publicUser,
  readCookie,
  register,
  requireOnboarded,
  revokeRobotToken,
  setConsent,
  setDayWaterGoal,
  updateFoodGrams,
  updateProfile,
  userFromToken,
  weekDays,
} from "./service.js";
import { isYmd, todayShanghai } from "./time.js";
import type { UserRow } from "./db.js";

const ACTIVITIES: Record<string, { name: string; met: number; unclassified?: boolean }> = {
  散步: { name: "散步／快走", met: 3.5 },
  快走: { name: "散步／快走", met: 3.5 },
  跑步: { name: "慢跑／跑步", met: 7 },
  慢跑: { name: "慢跑／跑步", met: 7 },
  力量: { name: "力量训练", met: 5 },
  骑行: { name: "骑行", met: 6 },
  瑜伽: { name: "瑜伽／拉伸", met: 2.5 },
  攀岩: { name: "攀岩", met: 8 },
  运动: { name: "运动", met: 4, unclassified: true },
};

const PHYSIOLOGY_STUB = {
  ok: true,
  connected: false,
  ingest: false,
  used_for_recommendations: false,
  note: "血氧、心率、压力只预留字段。本期不接可穿戴，也不进入喝水或运动建议。",
  fields: { heart_rate_bpm: null, spo2_pct: null, stress: null },
  readings: [] as unknown[],
};

function cookieHeader(token: string) {
  const secure = env.cookieSecure ? "; Secure" : "";
  return `c02_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${30 * 24 * 3600}${secure}`;
}

function sendError(reply: FastifyReply, error: unknown) {
  if (error instanceof HttpError) {
    return reply.code(error.status).send({ error: error.code, message: error.message });
  }
  console.error(error);
  return reply.code(500).send({ error: "server", message: "服务器出错了" });
}

function authUser(request: FastifyRequest) {
  const cookie = readCookie(request.headers.cookie, "c02_session");
  const token = cookie || bearer(request.headers.authorization);
  return userFromToken(token);
}

function requireUser(request: FastifyRequest, reply: FastifyReply) {
  const user = authUser(request);
  if (!user) {
    reply.code(401).send({ error: "unauthorized", message: "请先登录" });
    return null;
  }
  return user;
}

function dayOf(input: unknown) {
  const day = typeof input === "string" && isYmd(input) ? input : todayShanghai();
  return day;
}

export async function createApp() {
  initDb();
  const app = Fastify({ logger: false, bodyLimit: 1_000_000 });
  app.setErrorHandler((error, _request, reply) => {
    sendError(reply, error);
  });

  app.addHook("onRequest", async (request, reply) => {
    if (request.url.startsWith("/v1/")) {
      reply.header("Access-Control-Allow-Origin", "*");
      reply.header("Access-Control-Allow-Headers", "Authorization, Content-Type");
      reply.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    }
  });
  app.options("/v1/*", async (_request, reply) => reply.code(204).send());

  app.get("/api/health", async () => ({
    ok: true,
    service: "c02-fitness-helper",
    product: "Wellness",
    ...catalogStats(),
    knowledge: KNOWLEDGE.length,
    model: env.deepseekModel,
  }));
  app.get("/api/physiology", async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    return PHYSIOLOGY_STUB;
  });
  app.get("/v1/physiology", async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    return PHYSIOLOGY_STUB;
  });
  app.post("/api/physiology", async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    return reply.code(501).send({
      error: "not_connected",
      message: "生理数据本期只预留接口，不接收可穿戴数据。",
      fields: PHYSIOLOGY_STUB.fields,
    });
  });
  app.get("/v1/health", async () => ({ ok: true, service: "c02-chat", model: env.deepseekModel }));

  app.post("/api/auth/register", async (request, reply) => {
    try {
      const body = request.body as { email?: string; password?: string };
      const { token, user } = register(String(body.email || ""), String(body.password || ""));
      reply.header("Set-Cookie", cookieHeader(token));
      return { user: publicUser(user) };
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/auth/login", async (request, reply) => {
    try {
      const body = request.body as { email?: string; password?: string };
      const { token, user } = login(String(body.email || ""), String(body.password || ""));
      reply.header("Set-Cookie", cookieHeader(token));
      return { user: publicUser(user) };
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/auth/logout", async (request, reply) => {
    destroySession(readCookie(request.headers.cookie, "c02_session"));
    reply.header("Set-Cookie", "c02_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0");
    return { ok: true };
  });

  app.get("/api/me", async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    return { user: publicUser(user) };
  });

  app.post("/api/onboarding", async (request, reply) => {
    try {
      const user = requireUser(request, reply);
      if (!user) return;
      const saved = completeOnboarding(user, (request.body || {}) as Record<string, unknown>);
      return { user: publicUser(saved) };
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/consent", async (request, reply) => {
    try {
      const user = requireUser(request, reply);
      if (!user) return;
      requireOnboarded(user);
      const body = request.body as { cloud_consent?: boolean };
      if (typeof body.cloud_consent !== "boolean") throw new HttpError(400, "consent", "请明确是否同意");
      return { user: publicUser(setConsent(user.id, body.cloud_consent)) };
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.patch("/api/profile", async (request, reply) => {
    try {
      const user = requireUser(request, reply);
      if (!user) return;
      requireOnboarded(user);
      return { user: publicUser(updateProfile(user, (request.body || {}) as Record<string, unknown>)) };
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.get("/api/bootstrap", async (request, reply) => {
    try {
      const user = requireUser(request, reply);
      if (!user) return;
      requireOnboarded(user);
      const query = request.query as { day?: string };
      const day = dayOf(query.day);
      return { ...daySummary(user, day), week: weekDays(day), user: publicUser(user), today: todayShanghai() };
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.get("/api/month", async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const query = request.query as { month?: string };
    const month = query.month && /^\d{4}-\d{2}$/.test(query.month) ? query.month : todayShanghai().slice(0, 7);
    return { month, days: monthMarks(user.id, month) };
  });

  app.post("/api/entries", async (request, reply) => {
    try {
      const user = requireUser(request, reply);
      if (!user) return;
      requireOnboarded(user);
      if (monthUsageBlocked(user)) throw new HttpError(403, "quota", "本月额度已用完，对话已暂停");
      const body = request.body as Record<string, unknown>;
      const day = dayOf(body.day);
      const kind = String(body.kind || "");
      if (kind === "water") {
        const saved = addManualDrink(user.id, day, Number(body.ml), String(body.beverage || "白水"));
        return { entry_id: saved.id, summary: daySummary(user, day).summary };
      }
      if (kind === "sleep") {
        const hasMinutes = body.minutes !== undefined && body.minutes !== null && body.minutes !== "";
        const saved = addSleep(user.id, day, {
          minutes: hasMinutes ? Number(body.minutes) : null,
          bedtime: body.bedtime ? String(body.bedtime) : null,
          wake: body.wake ? String(body.wake) : null,
        });
        return { entry_id: saved.id, minutes: saved.minutes, bedtime: saved.bedtime, wake: saved.wake, summary: daySummary(user, day).summary };
      }
      if (kind === "exercise") {
        const key = String(body.activity || "运动");
        const meta = ACTIVITIES[key];
        const kcal = body.kcal === undefined || body.kcal === null || body.kcal === "" ? null : Number(body.kcal);
        const saved = addExercise({
          user,
          day,
          activity: meta?.name || key.slice(0, 24) || "未分类运动",
          met: meta?.met ?? 4,
          minutes: Number(body.minutes),
          kcal,
          unclassified: meta ? Boolean(meta.unclassified) : true,
          weightKg: body.weight_kg ? Number(body.weight_kg) : undefined,
          skipWeight: body.skip_weight === true,
        });
        if (saved.need_weight) return reply.code(409).send({ error: "need_weight", message: "估算消耗需要体重（公斤），也可以跳过并按 58 公斤。" });
        return { entry_id: saved.id, summary: daySummary(saved.user, day).summary, estimated: saved.estimated, kcal: saved.kcal };
      }
      throw new HttpError(400, "kind", "记录类型不对");
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/entries/:id/grams", async (request, reply) => {
    try {
      const user = requireUser(request, reply);
      if (!user) return;
      requireOnboarded(user);
      const params = request.params as { id: string };
      const body = request.body as { index?: number; grams?: number };
      const saved = updateFoodGrams(user.id, params.id, Number(body.index), Number(body.grams));
      return { ...saved, summary_hint: true };
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.delete("/api/entries/:id", async (request, reply) => {
    try {
      const user = requireUser(request, reply);
      if (!user) return;
      const params = request.params as { id: string };
      deleteEntry(user.id, params.id);
      return { ok: true };
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/days/:day/water-goal", async (request, reply) => {
    try {
      const user = requireUser(request, reply);
      if (!user) return;
      requireOnboarded(user);
      const params = request.params as { day: string };
      const body = request.body as { ml?: number; apply_suggestion?: boolean };
      if (!isYmd(params.day)) throw new HttpError(400, "day", "日期不对");
      if (body.apply_suggestion) {
        const ml = applyWaterSuggestion(user, params.day);
        return { water_goal_ml: ml };
      }
      setDayWaterGoal(user.id, params.day, Number(body.ml));
      return { water_goal_ml: Number(body.ml) };
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.post("/api/chat", async (request, reply) => {
    try {
      const user = requireUser(request, reply);
      if (!user) return;
      const body = request.body as { text?: string; day?: string };
      const result = await handleChat(user, String(body.text || ""), body.day && isYmd(body.day) ? body.day : todayShanghai());
      return result;
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.get("/api/messages", async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    return { messages: listMessages(user.id) };
  });

  app.get("/api/usage", async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const { monthUsage } = await import("./service.js");
    return { usage: monthUsage(user.id), metrics: metrics(user.id) };
  });

  app.get("/api/export", async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const payload = exportUser(user);
    reply.header("Content-Disposition", `attachment; filename="c02-${todayShanghai()}.json"`);
    return payload;
  });

  app.delete("/api/account", async (request, reply) => {
    try {
      const user = requireUser(request, reply);
      if (!user) return;
      const body = request.body as { confirm?: string };
      if (body.confirm !== "删除") throw new HttpError(400, "confirm", "请确认删除");
      deleteAccount(user.id);
      destroySession(readCookie(request.headers.cookie, "c02_session"));
      reply.header("Set-Cookie", "c02_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0");
      return { ok: true };
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.get("/api/robot-tokens", async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    return { tokens: listRobotTokens(user.id) };
  });

  app.post("/api/robot-tokens", async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    requireOnboarded(user);
    const body = request.body as { label?: string };
    return createRobotToken(user.id, String(body.label || "机器人"));
  });

  app.delete("/api/robot-tokens/:id", async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const params = request.params as { id: string };
    revokeRobotToken(user.id, params.id);
    return { ok: true };
  });

  app.post("/v1/chat", async (request, reply) => {
    try {
      const user = requireUser(request, reply);
      if (!user) return;
      const body = request.body as { text?: string; message?: string; day?: string };
      const text = String(body.text || body.message || "");
      const result = await handleChat(user, text, body.day && isYmd(body.day) ? body.day : todayShanghai());
      return result;
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.get("/v1/summary", async (request, reply) => {
    try {
      const user = requireUser(request, reply);
      if (!user) return;
      requireOnboarded(user);
      const query = request.query as { day?: string };
      const day = dayOf(query.day);
      const summary = daySummary(user, day);
      return { day, summary: summary.summary, suggestion: summary.suggestion, entries: summary.entries, usage: summary.usage };
    } catch (error) {
      return sendError(reply, error);
    }
  });

  app.get("/v1/usage", async (request, reply) => {
    const user = requireUser(request, reply);
    if (!user) return;
    const { monthUsage } = await import("./service.js");
    return { usage: monthUsage(user.id) };
  });

  const dist = path.join(process.cwd(), "web", "dist");
  if (fs.existsSync(path.join(dist, "index.html"))) {
    await app.register(fastifyStatic, { root: dist });
  }
  app.setNotFoundHandler((request, reply) => {
    if (request.url.startsWith("/api") || request.url.startsWith("/v1")) {
      return reply.code(404).send({ error: "not_found", message: "没有这个接口" });
    }
    const index = path.join(dist, "index.html");
    if (fs.existsSync(index)) return reply.type("text/html").send(fs.readFileSync(index));
    return reply.code(404).send({ error: "not_found", message: "页面还没构建。开发时请打开 Vite 端口。" });
  });

  return app;
}

function monthUsageBlocked(user: UserRow) {
  return false && user.id;
}
