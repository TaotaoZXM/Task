/* Plan 页：五个入口卡片（新建长任务 / 新建任务 / 记录完成 / 任务排期 / 任务拆解）。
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
        "plan.card.weekly": "新建长任务",
        "plan.card.weeklySub": "把一件大事分到接下来的几天里",
        "plan.card.task": "新建任务",
        "plan.card.taskSub": "说一句，AI 帮你理清",
        "plan.card.done": "记录完成",
        "plan.card.doneSub": "做完的事，补一笔",
        "plan.card.schedule": "任务排期",
        "plan.card.scheduleSub": "看时间线，安排到哪天",
        "plan.card.decompose": "任务拆解",
        "plan.card.decomposeSub": "把大任务拆成小步",
        "plan.card.pull": "抽三件事",
        "plan.card.pullSub": "抽三张牌，选出先做的三件",
        "plan.gridLabel": "计划入口",
        "plan.pick.title": "选一个任务来拆解",
        "plan.pick.lede": "拆成可以一步步完成的小任务。",
        "plan.pick.empty": "还没有任务",
        "plan.pick.emptyHint": "先新建一个任务，再回来拆解。",
        "plan.pick.done": "已拆解",
        "plan.pick.open": "去拆解",
        "plan.pick.close": "关闭"
      },
      en: {
        "plan.card.weekly": "New long task",
        "plan.card.weeklySub": "Spread a bigger piece of work across several days",
        "plan.card.task": "New task",
        "plan.card.taskSub": "Say it, AI helps you sort it out",
        "plan.card.done": "Log a win",
        "plan.card.doneSub": "Note something you finished",
        "plan.card.schedule": "Schedule",
        "plan.card.scheduleSub": "Open the timeline and pick a day",
        "plan.card.decompose": "Break it down",
        "plan.card.decomposeSub": "Split a big task into small steps",
        "plan.card.pull": "Draw three",
        "plan.card.pullSub": "Pick three from your tasks and start",
        "plan.gridLabel": "Plan entry points",
        "plan.pick.title": "Pick a task to break down",
        "plan.pick.lede": "Turn it into small steps you can finish.",
        "plan.pick.empty": "No tasks yet",
        "plan.pick.emptyHint": "Create a task first, then come back.",
        "plan.pick.done": "Already broken down",
        "plan.pick.open": "Break down",
        "plan.pick.close": "Close"
      }
    });
  }

  var CARDS = [
    { key: "weekly", titleKey: "plan.card.weekly", subKey: "plan.card.weeklySub", title: "新建长任务", sub: "把一件大事分到接下来的几天里", num: "01" },
    { key: "task", titleKey: "plan.card.task", subKey: "plan.card.taskSub", title: "新建任务", sub: "说一句，AI 帮你理清", num: "02" },
    { key: "done", titleKey: "plan.card.done", subKey: "plan.card.doneSub", title: "记录完成", sub: "做完的事，补一笔", num: "03" },
    { key: "schedule", titleKey: "plan.card.schedule", subKey: "plan.card.scheduleSub", title: "任务排期", sub: "看时间线，安排到哪天", num: "04" },
    { key: "decompose", titleKey: "plan.card.decompose", subKey: "plan.card.decomposeSub", title: "任务拆解", sub: "把大任务拆成小步", num: "05" },
    { key: "pull", titleKey: "plan.card.pull", subKey: "plan.card.pullSub", title: "抽三件事", sub: "抽三张牌，选出先做的三件", num: "06" }
  ];

  var ICONS = {
    weekly: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="14" rx="2.5"/><path d="M8 3.5v4M16 3.5v4M3.5 10.5h17"/><path d="M8 14.5h3"/></svg>',
    task: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4.5" y="3.5" width="15" height="17" rx="2.5"/><path d="M8.5 8.5h7M8.5 12.5h7M8.5 16.5h3.5"/></svg>',
    done: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M8 12l2.7 2.7 5.3-5.6"/></svg>',
    schedule: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4.5" y="4.5" width="15" height="15" rx="2.5"/><path d="M4.5 9.5h15M9 4.5v3M15 4.5v3"/><path d="M8.5 13h.01M12 13h.01M15.5 13h.01M8.5 16.5h.01M12 16.5h.01"/></svg>',
    decompose: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M5 12h9M5 17h6"/></svg>'
  };

  function wantPlanHome() { B.planReturn = true; }
  function goPlanHome() {
    B.planReturn = false;
    if (typeof window.showScreen === "function") window.showScreen("plan");
  }
  B.goPlanHomeIfNeeded = function () {
    if (!B.planReturn) return false;
    goPlanHome();
    return true;
  };

  function openWeekly() {
    wantPlanHome();
    if (B.weekPlan && typeof B.weekPlan.openCreate === "function") B.weekPlan.openCreate({ from: "plan" });
    else if (B.weekPlan && typeof B.weekPlan.open === "function") B.weekPlan.open();
  }

  function openTask() {
    wantPlanHome();
    if (typeof window.openTaskForm === "function") window.openTaskForm("");
  }

  function openDone() {
    wantPlanHome();
    if (typeof window.openDoneForm === "function") window.openDoneForm();
  }

  function openSchedule() {
    if (typeof window.showScreen === "function") window.showScreen("schedule");
  }

  var picker = null;

  function taskRows() {
    return Array.prototype.slice.call(document.querySelectorAll("#todoGroups .task-row"));
  }

  function ensurePicker() {
    if (picker) return picker;
    var phone = document.querySelector(".phone");
    if (!phone) return null;
    picker = document.createElement("div");
    picker.id = "planPickDialog";
    picker.className = "review-dialog hidden";
    picker.innerHTML =
      '<div class="review-card">' +
        '<div class="sheet-head"><div>' +
          '<div class="eyebrow">BREAK DOWN</div>' +
          '<h2 data-pick-title></h2>' +
        '</div><button class="close" type="button" data-pick-close aria-label="×">×</button></div>' +
        '<p data-pick-lede></p>' +
        '<div data-pick-list></div>' +
      '</div>';
    phone.appendChild(picker);
    picker.querySelector("[data-pick-close]").onclick = closePicker;
    picker.addEventListener("click", function (event) {
      if (event.target === picker) closePicker();
    });
    return picker;
  }

  function closePicker() {
    if (picker) picker.classList.add("hidden");
  }

  function openPicker() {
    var dialog = ensurePicker();
    if (!dialog) return;
    var rows = taskRows();
    dialog.querySelector("[data-pick-title]").textContent = tr("plan.pick.title", "选一个任务来拆解");
    dialog.querySelector("[data-pick-lede]").textContent = tr("plan.pick.lede", "拆成可以一步步完成的小任务。");
    dialog.querySelector("[data-pick-close]").setAttribute("aria-label", tr("plan.pick.close", "关闭"));

    var list = dialog.querySelector("[data-pick-list]");
    if (!rows.length) {
      list.innerHTML = '<div class="task-empty-state"><strong>' + tr("plan.pick.empty", "还没有任务") +
        '</strong><p>' + tr("plan.pick.emptyHint", "先新建一个任务，再回来拆解。") + '</p></div>';
    } else {
      list.innerHTML = rows.map(function (row, index) {
        var title = row.querySelector(".task-title");
        var name = title ? title.textContent.trim() : "";
        var hasPlan = row.classList.contains("has-task-plan");
        return '<button type="button" class="review-row" data-pick="' + index + '">' +
          '<div class="review-copy"><strong>' + name + '</strong>' +
          '<small>' + (hasPlan ? tr("plan.pick.done", "已拆解") : tr("plan.pick.open", "去拆解")) + '</small></div>' +
          '<span class="review-arrow">→</span></button>';
      }).join("");
      Array.prototype.forEach.call(list.querySelectorAll("[data-pick]"), function (button) {
        button.onclick = function () {
          var row = rows[Number(button.getAttribute("data-pick"))];
          closePicker();
          if (!row || !B.decomposition) return;
          // 已有拆解方案 → 直接打开；没有 → 调用 decomposeTask 生成（它会自己判断）
          if (typeof B.decomposition.decomposeTask === "function") B.decomposition.decomposeTask(row);
          else if (typeof B.decomposition.open === "function") B.decomposition.open(row);
        };
      });
    }
    dialog.classList.remove("hidden");
    var first = list.querySelector("button");
    if (first) first.focus();
  }

  function openPull() {
    if (B.workspace && typeof B.workspace.navigate === "function") B.workspace.navigate("overview");
    else if (typeof window.showScreen === "function") window.showScreen("overview");
  }

  var ACTIONS = { weekly: openWeekly, task: openTask, done: openDone, schedule: openSchedule, decompose: openPicker, pull: openPull };

  function render() {
    var screen = document.getElementById("planScreen");
    if (!screen) return;
    var grid = document.getElementById("planGrid");
    if (!grid) {
      grid = document.createElement("div");
      grid.id = "planGrid";
      grid.className = "as-modes";
      grid.setAttribute("role", "group");
      grid.setAttribute("aria-label", tr("plan.gridLabel", "计划入口"));
      screen.appendChild(grid);
    }
    grid.className = "as-modes";
    grid.innerHTML = CARDS.map(function (card, index) {
      return '<button type="button" class="as-mode' + (index === 0 ? " is-primary" : "") + '" data-plan="' + card.key + '">' +
        ICONS[card.key] +
        '<b>' + tr(card.titleKey, card.title) + '</b>' +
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
    if (window.location.hash === "#schedule" && typeof window.showScreen === "function") window.showScreen("schedule");
    else if (window.location.hash === "#plan" && typeof window.showScreen === "function") window.showScreen("plan");
  }

  function init() {
    render();
    if (B.planCal && typeof B.planCal.mount === "function") B.planCal.mount();
    // auth 初始化完成后再切页，避免被 initAuth() 的默认页覆盖
    window.addEventListener("load", function () { setTimeout(followHash, 400); });
    window.addEventListener("hashchange", followHash);
    if (window.UpLoopI18n && window.UpLoopI18n.onChange) window.UpLoopI18n.onChange(render);
    ["todoSheet", "eventSheet"].forEach(function (id) {
      var close = document.querySelector('[data-close="' + id + '"]');
      if (close) close.addEventListener("click", function () { B.planReturn = false; });
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
