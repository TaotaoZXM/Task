import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createFakeDb } from "../src/db/pool.js";
import { deliverRecommendations } from "../src/tasks/recommend.js";
import { validateTaskLimits } from "../src/state/routes.js";
import {
  drawFrom, drawStatusCopy, eligibleDrawTasks, keptPushIds, lightstartReply,
  normalizeScene, openRepeatItems, resolveDrawCard, SCENE_LABELS, type SceneTask,
} from "../src/tasks/scene.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

const mixed: SceneTask[] = [
  { id: "life-easy", title: "买菜", scenario: "life", difficulty: "easy", priority: "other" },
  { id: "life-done", title: "浇花", scenario: "life", difficulty: "easy", done: true },
  { id: "work-hard", title: "改架构", scenario: "work", difficulty: "hard", priority: "urgent-important" },
  { id: "work-easy", title: "回邮件", scenario: "work", difficulty: "easy", priority: "other" },
  { id: "work-done", title: "开会", scenario: "work", difficulty: "medium", completed: 1 },
  { id: "work-deleted", title: "已删", scenario: "work", difficulty: "easy", deleted: true },
  { id: "rest-easy", title: "散步", scenario: "rest", difficulty: "easy", priority: "important" },
  { id: "old", title: "还没归类", difficulty: "easy", priority: "urgent-important" },
  { id: "blank", title: "空场景", scenario: "", difficulty: "easy" },
];

function clientScenes() {
  const code = readFileSync(join(root, "web", "js", "scenes.js"), "utf8");
  const document = {
    readyState: "complete",
    getElementById: () => null,
    createElement: () => ({ style: {}, classList: { add() {}, toggle() {} }, setAttribute() {}, addEventListener() {}, append() {}, appendChild() {}, querySelector: () => null, querySelectorAll: () => [], remove() {}, innerHTML: "" }),
    addEventListener: () => undefined,
    querySelectorAll: () => [],
  };
  const context: Record<string, unknown> = {
    console, Math, Date, Number, String, Object, Array, JSON, Set, Map, Boolean,
    document,
  };
  context.window = context;
  vm.runInNewContext(code, context);
  return (context.Task as { scenes: {
    normalizeScene: typeof normalizeScene;
    eligibleDrawTasks: typeof eligibleDrawTasks;
    keptPushIds: typeof keptPushIds;
    drawFrom: typeof drawFrom;
    resolveDrawCard: typeof resolveDrawCard;
    drawStatusCopy: typeof drawStatusCopy;
  } }).scenes;
}

describe("scene selection does not reclassify legacy tasks", () => {
  it("accepts a missing scene and a missing task scenario", () => {
    const legacy = { version: 1, todo: [{ id: "old", title: "还没归类", difficulty: "easy" }], done: [] };
    assert.equal(validateTaskLimits(legacy), null);
    assert.equal("scenario" in legacy.todo[0], false);
    assert.equal(validateTaskLimits({ version: 1, activeScene: "rest", todo: [{ id: "t", scenario: "work" }] }), null);
    assert.equal(validateTaskLimits({ version: 1, activeScene: null }), null);
    assert.equal(validateTaskLimits({ version: 1, activeScene: "" }), null);
  });

  it("rejects an unknown current scene without rewriting tasks", () => {
    const state = { version: 1, activeScene: "play", todo: [{ id: "old", title: "旧任务" }] };
    assert.match(validateTaskLimits(state) || "", /当前场景/);
    assert.equal("scenario" in (state.todo[0] as object), false);
    assert.equal(normalizeScene(undefined), null);
    assert.equal(normalizeScene(""), null);
    assert.equal(normalizeScene("life"), "life");
  });
});

describe("task delivery stays inside the selected scene", () => {
  for (const scene of ["life", "work", "rest"] as const) {
    it(`pushes only open ${SCENE_LABELS[scene]} tasks`, () => {
      const pool = eligibleDrawTasks(mixed, scene);
      assert.ok(pool.length > 0);
      assert.ok(pool.every((item) => item.scenario === scene && item.done !== true && !item.completed && !item.deleted));
      assert.equal(pool.some((item) => item.id === "old" || item.id === "blank"), false);
    });
  }

  it("drops saved push ids from another scene", () => {
    const life = eligibleDrawTasks(mixed, "life");
    const rest = eligibleDrawTasks(mixed, "rest");
    assert.deepEqual(keptPushIds(["work-easy", "life-easy", "old"], life), ["life-easy"]);
    assert.deepEqual(keptPushIds(["work-easy", "life-easy", "old"], rest), []);
    assert.deepEqual(keptPushIds(["life-easy"], []), []);
  });

  it("server recommendations follow activeScene and ignore unassigned tasks", async () => {
    const state = {
      version: 1,
      activeScene: "work",
      todo: mixed.filter((item) => !String(item.id).startsWith("repeat")),
      repeatTasks: [
        { id: "r-work", title: "写日报", scenario: "work", priority: "important", repeatDays: 2, startDay: "2026-11-14" },
        { id: "r-life", title: "遛狗", scenario: "life", priority: "other", repeatDays: 2, startDay: "2026-11-14" },
        { id: "r-old", title: "未归类循环", repeatDays: 2, startDay: "2026-11-14" },
      ],
      done: [{ repeatId: "r-work", occurrenceDay: "2026-11-14" }],
    };
    const db = createFakeDb(() => ({ rows: [{ state }], rowCount: 1 }));
    const work = await deliverRecommendations(db, "user", "low", () => 0, "2026-11-14");
    assert.equal(work.scene, "work");
    assert.ok(work.tasks.length > 0);
    assert.ok(work.tasks.every((task) => task.scenario === "work"));
    assert.equal(work.tasks.some((task) => task.id === "work-hard"), false);
    assert.equal(work.tasks.some((task) => String(task.id).includes("r-life") || task.id === "old" || task.id === "r-old"), false);
    assert.equal(work.tasks.some((task) => task.id === "repeat:r-work:2026-11-14"), false);

    state.activeScene = "life";
    const life = await deliverRecommendations(db, "user", "some", () => 0, "2026-11-14");
    assert.equal(life.scene, "life");
    assert.ok(life.tasks.every((task) => task.scenario === "life"));
    assert.equal(life.tasks.some((task) => task.scenario === "work"), false);

    state.activeScene = "rest";
    const rest = await deliverRecommendations(db, "user", "ready", () => 0.2, "2026-11-14");
    assert.deepEqual(rest.tasks.map((task) => task.id), ["rest-easy"]);

    delete (state as { activeScene?: string }).activeScene;
    const unset = await deliverRecommendations(db, "user", "some", () => 0, "2026-11-14");
    assert.equal(unset.scene, null);
    assert.deepEqual(unset.tasks, []);
    assert.match(lightstartReply(null, ["买菜"]).reply, /先选一个场景/);
    assert.match(lightstartReply("work", []).reply, /未归类/);
    assert.match(lightstartReply("rest", ["散步"]).reply, /休息/);
  });

  it("repeat occurrences keep a missing scenario", () => {
    const rows = openRepeatItems(
      [{ id: "r1", title: "喝水", repeatDays: 2, startDay: "2026-11-14" }],
      [],
      "2026-11-14",
    );
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.scenario, undefined);
    assert.equal(eligibleDrawTasks(rows, "life").length, 0);
  });
});

describe("任务抽卡", () => {
  it("draws only an eligible task in the current scene", () => {
    for (const scene of ["life", "work", "rest"] as const) {
      const pool = eligibleDrawTasks(mixed, scene);
      assert.equal(drawFrom([], () => 0), null);
      assert.equal(drawFrom(eligibleDrawTasks(mixed, null), () => 0.4), null);
      const first = drawFrom(pool, () => 0);
      const last = drawFrom(pool, () => 0.999);
      assert.equal(first && first.scenario, scene);
      assert.equal(last && last.scenario, scene);
      assert.equal(first && first.done, undefined);
      for (let index = 0; index < 12; index += 1) {
        const picked = drawFrom(pool, () => index / 12);
        assert.equal(picked && picked.scenario, scene);
        assert.notEqual(picked && picked.id, "old");
        assert.notEqual(picked && (picked.done === true || picked.completed || picked.deleted), true);
      }
    }
  });

  it("says when the current scene has nothing to draw", () => {
    assert.equal(resolveDrawCard({ scene: "work", items: [] }).status, "empty");
    assert.equal(resolveDrawCard({ scene: null, items: mixed }).status, "need-scene");
    assert.match(drawStatusCopy("empty", "life"), /生活/);
    assert.match(drawStatusCopy("empty", "work"), /不会混进来/);
    assert.match(drawStatusCopy("empty", "rest"), /休息/);
    assert.match(drawStatusCopy("need-scene", null), /先选择当前场景/);
    const onlyDone = [{ id: "d", scenario: "work", done: true, difficulty: "easy" }];
    assert.equal(drawFrom(eligibleDrawTasks(onlyDone, "work"), () => 0), null);
  });

  it("invalidates a card from another scene or an ineligible task", () => {
    const switched = resolveDrawCard({ scene: "life", items: mixed, drawnId: "work-easy", drawnScene: "work" });
    assert.equal(switched.status, "stale");
    assert.equal(switched.task, null);
    const removed = resolveDrawCard({
      scene: "work",
      items: mixed.filter((item) => item.id !== "work-easy"),
      drawnId: "work-easy",
      drawnScene: "work",
    });
    assert.equal(removed.status, "stale");
    const completed = resolveDrawCard({
      scene: "rest",
      items: mixed.map((item) => item.id === "rest-easy" ? { ...item, done: true } : item),
      drawnId: "rest-easy",
      drawnScene: "rest",
    });
    assert.equal(completed.status, "stale");
    const kept = resolveDrawCard({ scene: "work", items: mixed, drawnId: "work-easy", drawnScene: "work" });
    assert.equal(kept.status, "card");
    assert.equal(kept.task && kept.task.id, "work-easy");
    const again = drawFrom(eligibleDrawTasks(mixed, "work"), () => 0, "work-easy");
    assert.notEqual(again && again.id, "work-easy");
    const only = drawFrom(eligibleDrawTasks(mixed, "rest"), () => 0.2, "rest-easy");
    assert.equal(only && only.id, "rest-easy");
  });

  it("matches the browser helper for every scene", () => {
    const scenes = clientScenes();
    for (const scene of ["life", "work", "rest", null] as const) {
      assert.deepEqual(
        Array.from(scenes.eligibleDrawTasks(mixed, scene), (item) => item.id),
        eligibleDrawTasks(mixed, scene).map((item) => item.id),
      );
      assert.equal(scenes.drawStatusCopy("empty", scene), drawStatusCopy("empty", scene));
      const drawn = scene === "work" ? "work-easy" : scene === "life" ? "life-easy" : "rest-easy";
      assert.equal(scenes.resolveDrawCard({ scene, items: mixed, drawnId: drawn, drawnScene: "work" }).status, resolveDrawCard({ scene, items: mixed, drawnId: drawn, drawnScene: "work" }).status);
    }
    assert.deepEqual(Array.from(scenes.keptPushIds(["work-easy", "old"], eligibleDrawTasks(mixed, "rest"))), []);
    assert.equal(scenes.drawFrom(eligibleDrawTasks(mixed, "life"), () => 0)?.id, "life-easy");
  });
});

describe("scene controls are wired into delivery and Overview", () => {
  it("keeps the scene switch and the draw card in the current shell", () => {
    const html = readFileSync(join(root, "web", "index.html"), "utf8");
    const workspace = readFileSync(join(root, "web", "js", "workspace.js"), "utf8");
    const sw = readFileSync(join(root, "web", "sw.js"), "utf8");
    assert.ok(html.includes('id="sceneChoices"'));
    assert.ok(html.includes('data-scene="life"'));
    assert.ok(html.includes('data-scene="work"'));
    assert.ok(html.includes('data-scene="rest"'));
    assert.ok(html.includes("activeScene:knownScene(activeScene)||null"));
    assert.equal(html.includes("scenario:item.scenario||'life'"), false);
    assert.equal(html.includes("scenario:row.dataset.scenario||'life'"), false);
    assert.ok(html.includes('<script defer src="./js/scenes.js"></script>'));
    assert.ok(workspace.includes("任务抽卡"));
    assert.ok(workspace.includes('data-draw="open"'));
    assert.ok(workspace.includes('data-draw="done"'));
    assert.ok(workspace.includes("再抽一张"));
    assert.ok(sw.includes("./js/scenes.js"));
    assert.match(sw, /task-v25/);
  });
});
