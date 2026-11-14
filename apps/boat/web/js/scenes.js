/* Current scene for 轻启动, chat recommendations, and Overview 任务抽卡.
   Missing scenario stays unassigned; it is never rewritten to 生活. */
(function () {
  "use strict";
  const B = (window.Task = window.Task || {});
  const SCENES = ["life", "work", "rest"];
  const SCENE_LABELS = { life: "生活", work: "工作", rest: "休息" };

  function normalizeScene(value) {
    return value === "life" || value === "work" || value === "rest" ? value : null;
  }
  function taskScene(item) {
    return normalizeScene(item && item.scenario);
  }
  function isOpenTask(item) {
    if (!item || item.deleted) return false;
    if (item.done === true) return false;
    if (item.completed) return false;
    return true;
  }
  function eligibleDrawTasks(items, scene) {
    if (!normalizeScene(scene)) return [];
    return (Array.isArray(items) ? items : []).filter((item) => isOpenTask(item) && taskScene(item) === scene);
  }
  function keptPushIds(saved, pool) {
    const open = new Set((Array.isArray(pool) ? pool : []).map((item) => (item && item.id != null && item.id !== "" ? String(item.id) : "")).filter(Boolean));
    if (!Array.isArray(saved)) return [];
    const out = [];
    const seen = new Set();
    for (const id of saved) {
      const key = id == null || id === "" ? "" : String(id);
      if (!key || seen.has(key) || !open.has(key)) continue;
      seen.add(key);
      out.push(key);
    }
    return out;
  }
  function drawFrom(pool, random, avoidId) {
    const items = (Array.isArray(pool) ? pool : []).filter((item) => item && item.id != null && item.id !== "");
    if (!items.length) return null;
    let source = items;
    if (avoidId != null && avoidId !== "" && items.length > 1) {
      const next = items.filter((item) => String(item.id) !== String(avoidId));
      if (next.length) source = next;
    }
    const roll = Number(typeof random === "function" ? random() : Math.random());
    const fraction = Number.isFinite(roll) ? Math.min(0.999999, Math.max(0, roll)) : 0;
    const index = Math.min(source.length - 1, Math.floor(fraction * source.length));
    return source[index] || null;
  }
  function resolveDrawCard(args) {
    const scene = normalizeScene(args && args.scene);
    const pool = eligibleDrawTasks(args && args.items, scene);
    if (!scene) return { status: "need-scene", scene: null, task: null, pool: [] };
    if (args.drawnId != null && args.drawnId !== "") {
      const task = pool.find((item) => String(item.id) === String(args.drawnId)) || null;
      if (!task || normalizeScene(args.drawnScene) !== scene) return { status: "stale", scene, task: null, pool };
      return { status: "card", scene, task, pool };
    }
    if (!pool.length) return { status: "empty", scene, task: null, pool };
    return { status: "ready", scene, task: null, pool };
  }
  function drawStatusCopy(status, scene) {
    if (status === "need-scene") return "先选择当前场景。抽卡只会抽到这个场景里还没完成的任务。";
    if (status === "empty" && scene) return "「" + SCENE_LABELS[scene] + "」里没有未完成的任务可以抽。其他场景和未归类的任务不会混进来。";
    if (status === "stale") return "这张卡已经不能用了。完成、删除或改到别的场景后不会继续显示。";
    if (status === "ready" && scene) return "从「" + SCENE_LABELS[scene] + "」的未完成任务里随机抽一张。";
    return "";
  }

  function paintTray() {
    const tray = document.getElementById && document.getElementById("unassignedTray");
    const list = document.getElementById && document.getElementById("unassignedList");
    if (!tray || !list) return;
    const rows = [...document.querySelectorAll("#todoGroups .task-row")].filter((row) => !normalizeScene(row.dataset.scenario) && !row.classList.contains("is-settled"));
    const seen = new Set();
    const unique = [];
    rows.forEach((row) => {
      const key = row.dataset.repeatId ? "repeat:" + row.dataset.repeatId : (row.querySelector(".todo-check")?.dataset.taskId || "");
      if (!key || seen.has(key)) return;
      seen.add(key);
      unique.push(row);
    });
    const count = document.getElementById("unassignedCount");
    if (count) count.textContent = String(unique.length);
    tray.classList.toggle("hidden", unique.length === 0);
    list.replaceChildren();
    unique.forEach((row) => {
      const item = document.createElement("div");
      item.className = "unassigned-row";
      const title = document.createElement("strong");
      title.textContent = row.querySelector(".task-title")?.textContent.trim() || "";
      const actions = document.createElement("div");
      actions.className = "unassigned-scenes";
      SCENES.forEach((scene) => {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.assign = scene;
        button.dataset.task = row.querySelector(".todo-check")?.dataset.taskId || "";
        if (row.dataset.repeatId) button.dataset.repeat = row.dataset.repeatId;
        button.textContent = SCENE_LABELS[scene];
        actions.appendChild(button);
      });
      item.append(title, actions);
      list.appendChild(item);
    });
  }
  function paint() {
    const scene = window.TaskScenes ? window.TaskScenes.active() : null;
    if (document.querySelectorAll) {
      document.querySelectorAll("#sceneChoices [data-scene]").forEach((button) => {
        const on = button.dataset.scene === scene;
        button.classList.toggle("active", on);
        button.setAttribute("aria-pressed", on ? "true" : "false");
      });
    }
    const hint = document.getElementById && document.getElementById("sceneHint");
    if (hint) {
      hint.textContent = scene
        ? "正在使用「" + SCENE_LABELS[scene] + "」。推送和抽卡都不包含其他场景，也不包含未归类任务。"
        : "先选生活、工作或休息。推送和抽卡都只使用这个场景里的任务。";
    }
    paintTray();
  }
  function init() {
    const choices = document.getElementById && document.getElementById("sceneChoices");
    if (choices) {
      choices.addEventListener("click", (event) => {
        const button = event.target.closest && event.target.closest("[data-scene]");
        if (!button || !window.TaskScenes) return;
        window.TaskScenes.setActive(button.dataset.scene);
      });
    }
    const view = document.getElementById && document.getElementById("todoTasksView");
    if (view && document.getElementById && !document.getElementById("unassignedTray")) {
      const tray = document.createElement("div");
      tray.id = "unassignedTray";
      tray.className = "unassigned-tray hidden";
      const heading = document.createElement("h2");
      heading.append("未归类 ");
      const count = document.createElement("small");
      count.id = "unassignedCount";
      count.textContent = "0";
      heading.append(count);
      const note = document.createElement("p");
      note.textContent = "这些任务还没有场景，不会被推送，也不会被抽到。点一个场景后才会进入。";
      const list = document.createElement("div");
      list.id = "unassignedList";
      tray.append(heading, note, list);
      const groups = document.getElementById("todoGroups");
      view.insertBefore(tray, groups || null);
      tray.addEventListener("click", (event) => {
        const button = event.target.closest && event.target.closest("[data-assign]");
        if (!button || !window.TaskScenes) return;
        const row = [...document.querySelectorAll("#todoTasksView .task-row")].find((item) => button.dataset.repeat ? item.dataset.repeatId === button.dataset.repeat : item.querySelector(".todo-check")?.dataset.taskId === button.dataset.task);
        if (row) window.TaskScenes.assign(row, button.dataset.assign);
        paintTray();
      });
    }
    const groups = document.getElementById && document.getElementById("todoGroups");
    if (groups && typeof MutationObserver === "function") {
      new MutationObserver(() => paintTray()).observe(groups, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-scenario"] });
    }
    if (document.addEventListener) document.addEventListener("task-delivery", paint);
    paint();
  }

  B.scenes = {
    normalizeScene, eligibleDrawTasks, keptPushIds, drawFrom, resolveDrawCard, drawStatusCopy,
    labels: SCENE_LABELS, paint, init,
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
