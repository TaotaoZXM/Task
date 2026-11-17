/**
 * Current scene (生活 / 工作 / 休息) gates task delivery and 任务抽卡.
 * A missing or unknown scenario stays unassigned. It is not rewritten to 生活.
 */
export const SCENES = ["life", "work", "rest"] as const;
export type Scene = (typeof SCENES)[number];

export const SCENE_LABELS: Record<Scene, string> = {
  life: "生活",
  work: "工作",
  rest: "休息",
};

export type SceneTask = {
  id?: unknown;
  title?: unknown;
  scenario?: unknown;
  done?: boolean;
  completed?: unknown;
  deleted?: boolean;
  difficulty?: unknown;
  priority?: unknown;
};

export function normalizeScene(value: unknown): Scene | null {
  return value === "life" || value === "work" || value === "rest" ? value : null;
}

export function taskScene(item: { scenario?: unknown } | null | undefined): Scene | null {
  return normalizeScene(item?.scenario);
}

/** Open tasks only. Completed, deleted, and unassigned tasks are not eligible. */
export function isOpenTask(item: SceneTask | null | undefined): item is SceneTask {
  if (!item || item.deleted) return false;
  if (item.done === true) return false;
  if (item.completed) return false;
  return true;
}

export function eligibleDrawTasks<T extends SceneTask>(items: T[] | null | undefined, scene: unknown): T[] {
  const current = normalizeScene(scene);
  if (!current) return [];
  return (Array.isArray(items) ? items : []).filter((item) => isOpenTask(item) && taskScene(item) === current);
}

export function keptPushIds(saved: unknown, pool: Array<{ id?: unknown }> | null | undefined): string[] {
  const open = new Set(
    (Array.isArray(pool) ? pool : [])
      .map((item) => (item && item.id != null && item.id !== "" ? String(item.id) : ""))
      .filter(Boolean),
  );
  if (!Array.isArray(saved)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const id of saved) {
    const key = id == null || id === "" ? "" : String(id);
    if (!key || seen.has(key) || !open.has(key)) continue;
    seen.add(key);
    out.push(key);
  }
  return out;
}

/** Pick one eligible task. With more than one choice, a redraw skips the current card. */
export function drawFrom<T extends { id?: unknown }>(
  pool: T[] | null | undefined,
  random: () => number = Math.random,
  avoidId?: unknown,
): T | null {
  const items = Array.isArray(pool) ? pool.filter((item) => item && item.id != null && item.id !== "") : [];
  if (!items.length) return null;
  let source = items;
  if (avoidId != null && avoidId !== "" && items.length > 1) {
    const next = items.filter((item) => String(item.id) !== String(avoidId));
    if (next.length) source = next;
  }
  const roll = Number(random());
  const fraction = Number.isFinite(roll) ? Math.min(0.999999, Math.max(0, roll)) : 0;
  const index = Math.min(source.length - 1, Math.floor(fraction * source.length));
  return source[index] || null;
}

export type DrawStatus = "need-scene" | "empty" | "stale" | "ready" | "card";

export function resolveDrawCard<T extends SceneTask>(args: {
  scene: unknown;
  items: T[] | null | undefined;
  drawnId?: unknown;
  drawnScene?: unknown;
}): { status: DrawStatus; scene: Scene | null; task: T | null; pool: T[] } {
  const scene = normalizeScene(args.scene);
  const pool = eligibleDrawTasks(args.items, scene);
  if (!scene) return { status: "need-scene", scene: null, task: null, pool: [] };
  if (args.drawnId != null && args.drawnId !== "") {
    const task = pool.find((item) => String(item.id) === String(args.drawnId)) || null;
    if (!task || normalizeScene(args.drawnScene) !== scene) return { status: "stale", scene, task: null, pool };
    return { status: "card", scene, task, pool };
  }
  if (!pool.length) return { status: "empty", scene, task: null, pool };
  return { status: "ready", scene, task: null, pool };
}

export function drawStatusCopy(status: DrawStatus, scene: Scene | null): string {
  if (status === "need-scene") return "先选择当前场景。抽卡只会抽到这个场景里还没完成的任务。";
  if (status === "empty" && scene) return `「${SCENE_LABELS[scene]}」里没有未完成的任务可以抽。其他场景和未归类的任务不会混进来。`;
  if (status === "stale") return "这张卡已经不能用了。完成、删除或改到别的场景后不会继续显示。";
  if (status === "ready" && scene) return `从「${SCENE_LABELS[scene]}」的未完成任务里随机抽一张。`;
  return "";
}

export function lightstartReply(scene: Scene | null, titles: string[]): { reply: string; cards: Array<{ type: string; text: string }> } {
  if (!scene) {
    return { reply: "先选一个场景：生活、工作或休息。选好之后，这里只推这个场景里的任务。", cards: [] };
  }
  const label = SCENE_LABELS[scene];
  const clean = titles.map((title) => String(title || "").trim()).filter(Boolean);
  if (!clean.length) {
    return { reply: `「${label}」里现在没有要推的待办。还没归类的任务会留在未归类，不会混进这个场景。`, cards: [] };
  }
  return {
    reply: `「${label}」里先不用排满，从这几件里挑一件就好：\n${clean.map((title, index) => `${index + 1}. ${title}`).join("\n")}`,
    cards: [{ type: "tasks", text: clean.join("、") }],
  };
}

export function shiftDayKey(day: string, offset: number): string {
  const [year, month, date] = String(day || "").split("-").map(Number);
  if (!year || !month || !date) return "";
  return new Date(Date.UTC(year, month - 1, date + offset)).toISOString().slice(0, 10);
}

/** Due repeat occurrences, matching the on-screen list. Missing scenario is preserved. */
export function openRepeatItems(rules: unknown, done: unknown, today: string): SceneTask[] {
  const finished = new Set(
    (Array.isArray(done) ? done : [])
      .filter((item): item is { repeatId?: unknown; occurrenceDay?: unknown } => Boolean(item && typeof item === "object"))
      .map((item) => `${item.repeatId}|${item.occurrenceDay}`),
  );
  const items: SceneTask[] = [];
  for (const raw of Array.isArray(rules) ? rules : []) {
    if (!raw || typeof raw !== "object") continue;
    const rule = raw as Record<string, unknown>;
    const id = typeof rule.id === "string" ? rule.id : "";
    const days = rule.repeatDays;
    const start = typeof rule.startDay === "string" ? rule.startDay : "";
    if (!id || typeof days !== "number" || !Number.isInteger(days) || days < 1 || !/^\d{4}-\d{2}-\d{2}$/.test(start)) continue;
    for (let index = 0; index < days; index += 1) {
      const occurrence = shiftDayKey(start, index);
      if (!occurrence || occurrence > today || finished.has(`${id}|${occurrence}`)) continue;
      items.push({
        id: `repeat:${id}:${occurrence}`,
        title: String(rule.title || ""),
        difficulty: "easy",
        priority: typeof rule.priority === "string" && rule.priority ? rule.priority : "other",
        scenario: rule.scenario,
        done: false,
      });
    }
  }
  return items;
}
