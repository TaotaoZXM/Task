/** WP2.1/WP2.5: /api/chat and /v1/chat share ONE handler and ONE usage account. */
import type { Request, RequestHandler, Response } from "express";
import { asyncRoute, allowRequest, dayOf } from "../http.js";
import { authUser } from "../auth/session.js";
import { env } from "../env.js";
import { daySummary } from "../wellness/repo.js";
import type { AppDeps, AuthedRequest } from "../types.js";
import { handleChat } from "./router.js";

/** Q8: 20 chat requests per minute per account+IP. In-process only (§14). */
export function chatRateLimit(): RequestHandler {
  return (req: Request, res: Response, next) => {
    const userId = (req as AuthedRequest).user?.id || "anonymous";
    const key = `chat:${userId}:${req.ip}`;
    if (!allowRequest(key, env.chatRatePerMinute, 60_000)) {
      res.status(429).json({ error: "rate_limited", message: "请求过于频繁，请稍后再试" });
      return;
    }
    next();
  };
}

export function postChatHandler(deps: AppDeps, source: "web" | "device" = "web") {
  return asyncRoute(async (req, res) => {
    const user = authUser(req);
    const body = (req.body || {}) as { text?: string; message?: string; day?: string };
    const text = String(body.text || body.message || "");
    const result = await handleChat(deps, {
      userId: user.id,
      text,
      day: dayOf(body.day),
      source,
    });
    return res.json(result);
  });
}

export function v1SummaryHandler(deps: AppDeps) {
  return asyncRoute(async (req, res) => {
    const user = authUser(req);
    const day = dayOf(req.query.day);
    const summary = await daySummary(deps.db, user.id, day);
    return res.json({ day, summary: summary.summary, suggestion: summary.suggestion, entries: summary.entries });
  });
}
