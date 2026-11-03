import { createHash } from "node:crypto";
import {
  answerCard,
  answerFromCorpus,
  caffeineCutAnswer,
  fatLossAnswer,
  formatCitations,
  refuseSupplement,
  stripUnaskedCitations,
  supplementAnswer,
  trainingPlanAnswer,
  type LocalAnswer,
} from "./answers.js";
import { CATALOG_VERSION } from "./env.js";
import { matchFood, resolveModelItem, resolveTableItem, type ResolvedItem } from "./food.js";
import { searchKnowledge } from "./knowledge.js";
import { deepseekChat, LlmError, PARSE_TOOL, SEARCH_TOOL } from "./llm.js";
import { looksLikeLog, normalizeText, parseLog, type ExerciseDraft } from "./parse.js";
import { classifySupplement, isMedical, isMinor, isTrainingPlan, medicalReply, wantsCitation } from "./rules.js";
import { FOOD_BY_ID } from "./catalog.js";
import type { UserRow } from "./db.js";
import { env } from "./env.js";
import {
  addExercise,
  addSleep,
  assertCanCall,
  cacheGet,
  cacheSet,
  getUser,
  HttpError,
  insertEntry,
  monthUsage,
  recordEvent,
  recordUsage,
  requireConsent,
  saveFoodEntry,
  saveMessage,
  setPending,
  setTopics,
} from "./service.js";
import { todayShanghai } from "./time.js";

export type ChatCard = {
  type: string;  entry_id?: string;
  estimated?: boolean;
  kcal?: number;
  protein_g?: number;
  carb_g?: number;
  fat_g?: number;
  water_ml?: number;
  minutes?: number;
  items?: ResolvedItem[];
  text?: string;
};

export type ChatResult = {
  reply: string;
  intent: string;
  cards: ChatCard[];
  model: string;
  topic_ids: string[];
  usage: ReturnType<typeof monthUsage>;
  blocked?: boolean;
};

function hashKey(prefix: string, text: string) {
  return createHash("sha256").update(`${prefix}:${CATALOG_VERSION}:${text}`).digest("hex");
}

function goalsOf(user: UserRow) {
  try {
    return JSON.parse(user.goals_json || "[]") as string[];
  } catch {
    return [];
  }
}

function remember(userId: string, ids: string[]) {
  if (ids.length) setTopics(userId, ids);
}

function finish(user: UserRow, day: string, text: string, result: Omit<ChatResult, "usage">): ChatResult {
  saveMessage(user.id, "user", text, day, {});
  saveMessage(user.id, "assistant", result.reply, day, {
    intent: result.intent,
    cards: result.cards,
    topic_ids: result.topic_ids,
    model: result.model,
  });
  if (result.intent === "medical") recordEvent(user.id, result.reply.includes("请尽快就医") ? "emergency_refuse" : "medical_refuse");
  if (result.intent === "supplement_refuse") recordEvent(user.id, "supplement_refuse");
  if (result.intent === "qa" || result.intent === "supplement" || result.intent === "citation") recordEvent(user.id, "chat");
  return { ...result, usage: monthUsage(user.id) };
}

function foodNote(items: ResolvedItem[]) {
  const flags = items.map((item) => (item.food_id ? FOOD_BY_ID.get(item.food_id)?.flag : null));
  const notes: string[] = [];
  if (flags.includes("caloric")) notes.push("含糖或有热量的饮料已同时计入喝水。");
  if (flags.includes("alcohol")) notes.push("酒只记了热量，没有计入喝水。");
  if (flags.includes("water")) notes.push("这一笔也计入了喝水。");
  return notes;
}

function formatMinutes(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h && m) return `${h} 小时 ${m} 分`;
  if (h) return `${h} 小时`;
  return `${m} 分钟`;
}

async function estimatePer100(userId: string, name: string) {
  const key = hashKey("est", normalizeText(name));
  const cached = cacheGet<{ kcal: number; p: number; c: number; f: number }>(key);
  if (cached) return cached;
  assertCanCall(userId);
  const content = await deepseekChat({
    kind: "estimate",
    messages: [
      {
        role: "system",
        content: "只输出 JSON：{\"kcal\":0,\"p\":0,\"c\":0,\"f\":0}，表示每 100 克的能量和蛋白质、碳水、脂肪。不要解释，不要链接。",
      },
      { role: "user", content: name },
    ],
    onTool: () => "",
    onUsage: (usage, kind, status) => recordUsage(userId, kind, usage, status),
  });
  const matched = content.match(/\{[\s\S]*\}/);
  if (!matched) return null;
  const json = JSON.parse(matched[0]) as { kcal?: number; p?: number; c?: number; f?: number };
  if (typeof json.kcal !== "number") return null;
  const per = { kcal: json.kcal, p: Number(json.p || 0), c: Number(json.c || 0), f: Number(json.f || 0) };
  cacheSet(key, per);
  return per;
}

async function modelItems(userId: string, text: string) {
  const key = hashKey("parse", normalizeText(text));
  const cached = cacheGet<Array<{ name: string; grams: number }>>(key);
  if (cached) return cached;
  assertCanCall(userId);
  let parsed: Array<{ name: string; grams: number }> = [];
  await deepseekChat({
    kind: "parse",
    tools: [PARSE_TOOL],
    toolChoice: { type: "function", function: { name: "parse_foods" } },
    messages: [
      { role: "system", content: "调用 parse_foods。只拆名称和克重，不要估计热量，不要写链接。" },
      { role: "user", content: text },
    ],
    onTool: (_name, args) => {
      const items = Array.isArray(args.items) ? args.items : [];
      parsed = items
        .map((item) => {
          const row = item as { name?: string; grams?: number };
          return { name: String(row.name || ""), grams: Number(row.grams || 0) };
        })
        .filter((item) => item.name && item.grams > 0);
      return "ok";
    },
    onUsage: (usage, kind, status) => recordUsage(userId, kind, usage, status),
  });
  cacheSet(key, parsed);
  return parsed;
}

async function resolveNames(userId: string, names: Array<{ name: string; grams: number }>, allowModel: boolean) {
  const items: ResolvedItem[] = [];
  const missing: string[] = [];
  for (const row of names) {
    const hit = matchFood(normalizeText(row.name));
    if (hit) {
      items.push(resolveTableItem({ food: hit.food, grams: row.grams, gramsEstimated: false, portion: null }));
      continue;
    }
    if (!allowModel) {
      missing.push(row.name);
      continue;
    }
    const per = await estimatePer100(userId, row.name);
    if (!per) missing.push(row.name);
    else items.push(resolveModelItem({ name: row.name, grams: row.grams, per100: per }));
  }
  return { items, missing };
}

function exerciseReply(activity: string, minutes: number, kcal: number, estimated: boolean, detail: string) {
  const tag = estimated ? `约 ${kcal} kcal · 估算` : `${kcal} kcal`;
  return `已记入今天运动。\n${activity} ${minutes} 分钟 · ${tag}${detail ? `\n${detail}` : ""}`;
}

async function commitExercise(user: UserRow, day: string, draft: ExerciseDraft, source: string) {
  const saved = addExercise({
    user,
    day,
    activity: draft.activity,
    met: draft.met,
    minutes: draft.minutes,
    kcal: draft.kcal,
    unclassified: draft.unclassified,
  });
  if (saved.need_weight) {
    setPending(user.id, { kind: "exercise", ...draft, day, source });
    return {
      reply: "这次运动没写消耗。估算需要体重（公斤）。回一个数字，或回「跳过」。跳过就按 58 公斤，并标估算。",
      intent: "ask_weight",
      cards: [] as ChatCard[],
      model: "rules",
      topic_ids: [] as string[],
      user: getUser(user.id)!,
    };
  }
  const detail = saved.estimated
    ? `按 ${saved.user.weight_kg || 58} 公斤、MET ${draft.met} 估算。${draft.unclassified ? "这项不在简表里，按未分类 4.0。" : ""}`
    : "";
  return {
    reply: exerciseReply(draft.activity, draft.minutes, saved.kcal, saved.estimated, detail),
    intent: "exercise",
    cards: [
      {
        type: "exercise",
        entry_id: saved.id,
        estimated: saved.estimated,
        kcal: saved.kcal,
        minutes: draft.minutes,
        text: draft.activity,
      },
    ],
    model: "rules",
    topic_ids: [] as string[],
    user: saved.user,
  };
}

export async function handleChat(user: UserRow, text: string, day: string): Promise<ChatResult> {
  const trimmed = text.trim();
  if (!trimmed) throw new HttpError(400, "empty", "先写一句话");
  if (trimmed.length > 2000) throw new HttpError(400, "too_long", "请缩短一点再发");
  const targetDay = day || todayShanghai();

  if (isMedical(trimmed)) {
    return finish(user, targetDay, trimmed, {
      reply: medicalReply(trimmed),
      intent: "medical",
      cards: [],
      model: "rules",
      topic_ids: [],
    });
  }

  requireConsent(user);
  const usage = monthUsage(user.id);
  if (usage.blocked) {
    return finish(user, targetDay, trimmed, {      reply: "本月额度已用完，对话已暂停",
      intent: "quota",
      cards: [],
      model: "rules",
      topic_ids: [],
      blocked: true,
    });
  }

  if (user.pending_json) {
    const pending = JSON.parse(user.pending_json) as ExerciseDraft & { day: string; source?: string };
    const compact = trimmed.replace(/\s+/g, "");
    const skip = /^(跳过|不用了|用默认|不知道)$/.test(compact);
    const kgMatch = compact.match(/^(\d+(?:\.\d+)?)(kg|公斤|千克)?$/);
    if (skip || kgMatch) {
      const kg = kgMatch ? Number(kgMatch[1]) : undefined;
      if (kgMatch && (kg! < 30 || kg! > 250)) throw new HttpError(400, "weight", "体重请填 30 到 250 公斤");
      setPending(user.id, null);
      const saved = addExercise({
        user,
        day: pending.day || targetDay,
        activity: pending.activity,
        met: pending.met,
        minutes: pending.minutes,
        kcal: pending.kcal,
        unclassified: pending.unclassified,
        weightKg: kg,
        skipWeight: skip,
      });
      if (saved.need_weight) throw new HttpError(400, "weight", "还是缺体重");
      const who = saved.user;
      const detail = saved.estimated ? `按 ${kg || 58} 公斤、MET ${pending.met} 估算。` : "";
      return finish(who, pending.day || targetDay, trimmed, {
        reply: exerciseReply(pending.activity, pending.minutes, saved.kcal, saved.estimated, detail),
        intent: "exercise",
        cards: [{ type: "exercise", entry_id: saved.id, estimated: saved.estimated, kcal: saved.kcal, minutes: pending.minutes, text: pending.activity }],
        model: "rules",
        topic_ids: [],
      });
    }
  }

  if (wantsCitation(trimmed)) {
    const stripped = trimmed.replace(/出处|依据|参考文献|哪篇|文献|链接|来源|是什么|有哪些|给我/g, "").trim();
    let ids: string[] = [];
    if (stripped.length >= 2) {
      const card = answerCard(stripped);
      ids = card?.topicIds?.length ? card.topicIds : searchKnowledge(stripped, 3).map((hit) => hit.item.id);
      remember(user.id, ids);
    } else {
      ids = user.last_topic_json ? (JSON.parse(user.last_topic_json) as string[]) : [];
    }
    return finish(user, targetDay, trimmed, {
      reply: formatCitations(ids),
      intent: "citation",
      cards: [],
      model: "rules",
      topic_ids: ids,
    });
  }

  if (isTrainingPlan(trimmed)) {
    const answer = trainingPlanAnswer();
    remember(user.id, answer.topicIds);
    return finish(user, targetDay, trimmed, { reply: answer.text, intent: answer.intent, cards: [], model: "rules", topic_ids: answer.topicIds });
  }

  const supplement = classifySupplement(trimmed);
  if (supplement.kind !== "none") {
    const minor = isMinor({ age_band: user.age_band, birth_year: user.birth_year, nowYear: Number(todayShanghai().slice(0, 4)) });
    let answer: LocalAnswer;
    if (supplement.kind === "fatloss") answer = fatLossAnswer();
    else if (supplement.kind === "caffeine-cut") answer = caffeineCutAnswer();
    else if (supplement.kind === "refuse") answer = refuseSupplement(supplement.extra);
    else answer = supplementAnswer(supplement.name, minor);
    remember(user.id, answer.topicIds);
    return finish(user, targetDay, trimmed, { reply: answer.text, intent: answer.intent, cards: [], model: "rules", topic_ids: answer.topicIds });
  }

  const parsed = parseLog(trimmed);
  const logging = parsed.kind !== "none" && (looksLikeLog(trimmed) || parsed.kind === "clarify");
  if (logging) {
    requireConsent(user);
    const cards: ChatCard[] = [];    const replies: string[] = [];    let current = user;
    if (parsed.kind === "clarify") {
      return finish(user, targetDay, trimmed, { reply: parsed.text, intent: "clarify", cards: [], model: "rules", topic_ids: [] });
    }
    if (parsed.kind === "sleep" || (parsed.kind === "intake" && parsed.sleep)) {
      const minutes = parsed.kind === "sleep" ? parsed.sleep.minutes : parsed.sleep!.minutes;
      const id = addSleep(user.id, targetDay, minutes);
      cards.push({ type: "sleep", entry_id: id, minutes });
      replies.push(`已记入今天睡眠。\n${formatMinutes(minutes)}`);
    }
    if (parsed.kind === "exercise" || (parsed.kind === "intake" && parsed.exercise)) {
      const draft = parsed.kind === "exercise" ? parsed.exercise : parsed.exercise!;
      const saved = await commitExercise(current, targetDay, draft, trimmed);
      current = saved.user;
      if (saved.intent === "ask_weight") {
        return finish(current, targetDay, trimmed, { reply: saved.reply, intent: saved.intent, cards: saved.cards, model: "rules", topic_ids: [] });
      }
      replies.push(saved.reply);
      cards.push(...saved.cards);
    }
    if (parsed.kind === "intake") {
      let items = parsed.intake.items;
      let missing = parsed.intake.unknown;
      if ((!items.length && missing.length) || missing.length) {
        if (env.deepseekKey) {
          try {
            if (!items.length) {
              const fromModel = await modelItems(user.id, trimmed);
              const resolved = await resolveNames(user.id, fromModel, true);
              items = resolved.items;
              missing = resolved.missing;
            } else {
              const resolved = await resolveNames(
                user.id,
                missing.map((name) => ({ name, grams: 100 })),
                true,
              );
              items = items.concat(resolved.items);
              missing = resolved.missing;
            }
          } catch (error) {
            if (error instanceof HttpError) throw error;
            if (error instanceof LlmError) missing = missing.length ? missing : parsed.intake.unknown;
            else throw error;
          }
        }
      }
      if (items.length) {
        const plainWater = items.every((item) => item.food_id && FOOD_BY_ID.get(item.food_id)?.flag === "water" && item.kcal === 0);
        if (plainWater) {
          const ml = items.reduce((sum, item) => sum + item.water_ml, 0);
          const id = insertEntry({
            userId: user.id,
            day: targetDay,
            kind: "water",
            sourceText: trimmed,
            water_ml: ml,
            detail: { ml, beverage: items.map((item) => item.name).join("、"), counts: true },
          });
          replies.push(`已记入今天喝水。\n${items.map((item) => `${item.name} ${item.water_ml} ml`).join("、")}`);
          cards.push({ type: "water", entry_id: id, water_ml: ml });
        } else {
        const saved = saveFoodEntry(user.id, targetDay, trimmed, items);
        const lines = items.map((item) => {
          const how = item.lookup === "table" ? "查表" : "模型估算";          const gram = item.grams_estimated ? `约 ${item.grams} g` : `${item.grams} g`;
          return `${item.name} ${gram} · ${how}`;
        });
        replies.push(
          [`已记入今天饮食。`, ...lines, `合计约 ${saved.totals.kcal} kcal · 估算`, `蛋白质 ${saved.totals.protein_g} g · 碳水 ${saved.totals.carb_g} g · 脂肪 ${saved.totals.fat_g} g`, ...foodNote(items)]
            .filter(Boolean)
            .join("\n"),
        );
        cards.push({
          type: "food",
          entry_id: saved.id,
          estimated: true,
          kcal: saved.totals.kcal,
          protein_g: saved.totals.protein_g,
          carb_g: saved.totals.carb_g,
          fat_g: saved.totals.fat_g,
          water_ml: saved.totals.water_ml,
          items,
        });
      }
      if (missing.length) {
        replies.push(`这些没在表里对上，也没有估成热量：${missing.join("、")}。可以说得更具体，或直接写克重。`);
      }
      if (parsed.intake.clarify) replies.push(parsed.intake.clarify);
    }
    if (replies.length) {
      return finish(current, targetDay, trimmed, { reply: replies.join("\n\n"), intent: "log", cards, model: env.deepseekKey ? "deepseek" : "rules", topic_ids: [] });
    }
  }

  const card = answerCard(trimmed);
  if (card) {
    remember(user.id, card.topicIds);
    return finish(user, targetDay, trimmed, { reply: card.text, intent: card.intent, cards: [], model: "local", topic_ids: card.topicIds });
  }

  if (!env.deepseekKey) {
    const local = answerFromCorpus(trimmed);
    remember(user.id, local.topicIds);
    return finish(user, targetDay, trimmed, { reply: local.text, intent: local.intent, cards: [], model: "local", topic_ids: local.topicIds });
  }

  requireConsent(user);
  assertCanCall(user.id);
  const found = new Set<string>();
  try {
    const content = await deepseekChat({
      kind: "qa",
      tools: [SEARCH_TOOL],
      messages: [
        {
          role: "system",
          content: `你是健身助手，只讲证据。用户目标：${goalsOf(user).join("、") || "未填"}。这只影响侧重点，不要追问病史或用药。
证据优先级：指南／立场声明／共识 > 系统综述／荟萃分析 > 随机对照 > 观察性 > 叙述性综述。数值结论不能只靠叙述性资料。
默认不要出处、不要链接。资料不够就说不够，不要编文献。谈到皮质醇和减脂时要写「目前多为相关性研究，缺少干预证据」。
不要排训练计划，不要推荐减脂补剂，不要自己编补剂剂量。用简体中文，先给结论。先调用 search_knowledge。`,
        },
        { role: "user", content: trimmed },
      ],
      onTool: (name, args) => {
        if (name !== "search_knowledge") return "未知工具";
        const hits = searchKnowledge(String(args.query || trimmed), 4);
        hits.forEach((hit) => found.add(hit.item.id));
        return JSON.stringify(
          hits.map((hit) => ({
            id: hit.item.id,
            title: hit.item.title,
            year: hit.item.year,
            grade: hit.item.grade,
            summary: hit.item.summary,
          })),
        );
      },
      onUsage: (usage, kind, status) => recordUsage(user.id, kind, usage, status),
    });
    const topicIds = [...found];
    remember(user.id, topicIds);
    const reply = stripUnaskedCitations(content) || answerFromCorpus(trimmed).text;
    return finish(user, targetDay, trimmed, { reply, intent: "qa", cards: [], model: "deepseek", topic_ids: topicIds });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    const local = answerFromCorpus(trimmed);
    remember(user.id, local.topicIds);
    const extra = error instanceof LlmError ? error.message : "模型没有回应";
    return finish(user, targetDay, trimmed, {
      reply: `${extra}\n\n${local.text}`,
      intent: local.intent,
      cards: [],
      model: "local",
      topic_ids: local.topicIds,
    });
  }
}

