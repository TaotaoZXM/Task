/* Plan 页：五个入口卡片（新建周任务 / 新建任务 / 记录完成 / 任务排期 / 任务拆解）。
   卡片复用 index.html 里已有的 .module-grid / .module-card 样式。 */
(function () {
  "use strict";
  var B = (window.Task = window.Task || {});
  var tr = function (key, fallback) {
    return (window.UpLoopI18n && window.UpLoopI18n.t) ? window.UpLoopI18n.t(key, fallback) : fallback;
  };

  if (window.UpLoopI18n && window.UpLoopI18n.register) {
    window.UpLoopI18n.register({
      zh: {
        "plan.card.weekly": "新建周任务",
        "plan.card.weeklySub": "每周重复的事，一次建好",
        "plan.card.task": "新建任务",
        "plan.card.taskSub": "说一句，AI 帮你理清",
        "plan.card.done": "记录完成",
        "plan.card.doneSub": "做完的事，补一笔",
        "plan.card.schedule": "任务排期",
        "plan.card.scheduleSub": "看时间线，安排到哪天",
        "plan.card.decompose": "任务拆解",
        "plan.card.decomposeSub": "把大任务拆成小步",
        "plan.gridLabel": "计划入口"
      },
      en: {
        "plan.card.weekly": "New weekly task",
        "plan.card.weeklySub": "Set a task that repeats weekly",
        "plan.card.task": "New task",
        "plan.card.taskSub": "Say it, AI helps you sort it out",
        "plan.card.done": "Log a win",
        "plan.card.doneSub": "Note something you finished",
        "plan.card.schedule": "Schedule",
        "plan.card.scheduleSub": "Open the timeline and pick a day",
        "plan.card.decompose": "Break it down",
        "plan.card.decomposeSub": "Split a big task into small steps",
        "plan.gridLabel": "Plan entry points"
      }
    });
  }

  var CARDS = [
    { key: "weekly", titleKey: "plan.card.weekly", subKey: "plan.card.weeklySub", title: "新建周任务", sub: "每周重复的事，一次建好", num: "01" },
    { key: "task", titleKey: "plan.card.task", subKey: "plan.card.taskSub", title: "新建任务", sub: "说一句，AI 帮你理清", num: "02" },
    { key: "done", titleKey: "plan.card.done", subKey: "plan.card.doneSub", title: "记录完成", sub: "做完的事，补一笔", num: "03" },
    { key: "schedule", titleKey: "plan.card.schedule", subKey: "plan.card.scheduleSub", title: "任务排期", sub: "看时间线，安排到哪天", num: "04" },
    { key: "decompose", titleKey: "plan.card.decompose", subKey: "plan.card.decomposeSub", title: "任务拆解", sub: "把大任务拆成小步", num: "05" }
  ];

  function openWeekly() {
    if (typeof window.openTaskForm !== "function") return;
    window.openTaskForm("");
    if (window.setTaskRepeatChoice) window.setTaskRepeatChoice("newTaskRepeatToggle", true);
    var days = document.getElementById("newTaskRepeatDays");
    if (days) days.value = "7";
  }

  function openTask() {
    if (typeof window.openTaskForm === "function") window.openTaskForm("");
  }

  function openDone() {
    if (B.assistant && B.assistant.open) B.assistant.open({ mode: "done" });
  }

  function openSchedule() {
    if (B.workspace && B.workspace.navigate) B.workspace.navigate("manage", "all");
    else if (typeof window.showScreen === "function") window.showScreen("manage");
  }

  function openDecompose() {
    if (B.assistant && B.assistant.open) B.assistant.open({ mode: "task" });
  }

  var ACTIONS = { weekly: openWeekly, task: openTask, done: openDone, schedule: openSchedule, decompose: openDecompose };

  function render() {
    var screen = document.getElementById("planScreen");
    if (!screen) return;
    var grid = document.getElementById("planGrid");
    if (!grid) {
      grid = document.createElement("div");
      grid.id = "planGrid";
      grid.className = "module-grid";
      grid.setAttribute("role", "group");
      grid.setAttribute("aria-label", tr("plan.gridLabel", "计划入口"));
      screen.appendChild(grid);
    }
    grid.innerHTML = CARDS.map(function (card) {
      return '<button type="button" class="module-card" data-plan="' + card.key + '">' +
        '<span>' + card.num + '</span>' +
        '<strong>' + tr(card.titleKey, card.title) + '</strong>' +
        '<small>' + tr(card.subKey, card.sub) + '</small>' +
        '</button>';
    }).join("");
    Array.prototype.forEach.call(grid.querySelectorAll("[data-plan]"), function (button) {
      button.onclick = function () {
        var fn = ACTIONS[button.getAttribute("data-plan")];
        if (fn) fn();
      };
    });
    grid.setAttribute("aria-label", tr("plan.gridLabel", "计划入口"));
  }

  function followHash() {
    if (window.location.hash === "#plan" && typeof window.showScreen === "function") window.showScreen("plan");
  }

  function init() {
    render();
    // auth 初始化完成后再切页，避免被 initAuth() 的默认页覆盖
    window.addEventListener("load", function () { setTimeout(followHash, 400); });
    window.addEventListener("hashchange", followHash);
    if (window.UpLoopI18n && window.UpLoopI18n.onChange) window.UpLoopI18n.onChange(render);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
