/**
 * WP2.6: server-side replica of chooseRecommendationIdsFrom (index.html L1412).
 * Same rule version `difficulty-priority-v6`, same priority ranking, same injected
 * random function, so a test can compare front-end and back-end on identical input.
 * PRD P1: this function must never read spo2 / heartRate / stress (it has no such input).
 */
import { readJson, type Db } from "../db/pool.js";
import type { AppState } from "../state/routes.js";

export const RECOMMENDATION_RULE_VERSION = "difficulty-priority-v6";

export const RECOMMENDATION_RULES: Record<string, { target: string; order: string[] }> = {
  low: { target: "easy", order: ["easy", "medium"] },
  some: { target: "medium", order: ["medium", "easy", "hard"] },
  ready: { target: "hard", order: ["hard", "medium", "easy"] },
};

export const PRIORITY_RANK: Record<string, number> = {
  "urgent-important": 4,
  important: 3,
  urgent: 2,
  other: 1,
};

export type RecommendItem = {
  id: string | number;
  difficulty: string;
  priority?: string;
  title?: string;
  done?: boolean;
};

export type RecommendOptions = {
  exclude?: Set<string> | null;
  limit?: number;
  random?: () => number;
};

export function chooseRecommendationIdsFrom(
  items: RecommendItem[],
  state: string,
  options: RecommendOptions = {},
): Array<string | number> {
  const rule = RECOMMENDATION_RULES[state] || RECOMMENDATION_RULES.some;
  const exclude = options.exclude || null;
  const limit = Number.isInteger(options.limit) ? (options.limit as number) : 3;
  const random = typeof options.random === "function" ? options.random : Math.random;
  const pools: Record<string, RecommendItem[]> = { easy: [], medium: [], hard: [] };

  (Array.isArray(items) ? items : []).forEach((item) => {
    if (!item || item.id == null || item.id === "") return;
    if (item.done === true) return;
    if (exclude && (exclude.has(item.id as string) || exclude.has(String(item.id)))) return;
    if (!pools[item.difficulty]) return;
    pools[item.difficulty].push(item);
  });

  Object.keys(pools).forEach((level) => {
    const priorityGroups: Record<string, RecommendItem[]> = {};
    pools[level].forEach((item) => {
      const key = item.priority || "other";
      (priorityGroups[key] || (priorityGroups[key] = [])).push(item);
    });
    pools[level] = Object.entries(priorityGroups)
      .sort(([a], [b]) => (PRIORITY_RANK[b] || 0) - (PRIORITY_RANK[a] || 0))
      .flatMap(([, group]) => {
        for (let i = group.length - 1; i > 0; i -= 1) {
          const j = Math.floor(random() * (i + 1));
          [group[i], group[j]] = [group[j], group[i]];
        }
        return group;
      });
  });

  const chosen: RecommendItem[] = [];
  const levels = [rule.target, ...rule.order.filter((level) => level !== rule.target)];
  for (const level of levels) {
    const remaining = limit - chosen.length;
    if (remaining <= 0) break;
    chosen.push(...pools[level].slice(0, remaining));
  }
  return chosen.map((item) => item.id);
}

/** Reads todo from the JSON document. No physiology columns are ever queried. */
export async function recommendTasks(
  db: Db,
  userId: string,
  energy = "some",
  random: () => number = Math.random,
) {
  const row = await db.one<{ state: unknown }>(
    "SELECT state FROM user_app_state WHERE user_id = $1 LIMIT 1",
    [userId],
  );
  const state = readJson<AppState | null>(row?.state, null);
  const todo = Array.isArray(state?.todo) ? (state?.todo as RecommendItem[]) : [];
  const ids = chooseRecommendationIdsFrom(todo, energy, { random, limit: 3 });
  const byId = new Map(todo.map((item) => [String(item.id), item]));
  return ids.map((id) => byId.get(String(id))).filter((item): item is RecommendItem => Boolean(item));
}
