/* 周计划板：一周 7 天，任务是真实 todo，带 startDay / spanDays / durationMin。
   每条任务用 7 格条显示它覆盖哪几天，跨天任务一眼可见。 */
(function () {
  "use strict";
  var B = (window.Task = window.Task || {});
  var tr = function (key, fallback) {
    return (window.UpLoopI18n && window.UpLoopI18n.t) ? window.UpLoopI18n.t(key, fallback) : fallback;
  };

  if (window.UpLoopI18n && window.UpLoopI18n.register) {
    window.UpLoopI18n.register({
      zh: {
        "week.title": "周计划",
        "week.back": "返回",
        "week.thisWeek": "本周",
        "week.prev": "上一周",
        "week.next": "下一周",
        "week.col.title": "任务",
        "week.form.title": "加一个任务",
        "week.form.name": "任务名",
        "week.form.namePh": "例如：写季度复盘初稿",
        "week.form.start": "从哪天开始",
        "week.form.span": "跨几天",
        "week.form.duration": "任务耗时",
        "week.form.none": "不填",
        "week.form.add": "加入这一周",
        "week.form.needName": "先写个任务名",
        "week.empty": "这一周还是空的",
        "week.emptyHint": "在上面的表单里加一个，或换成别的周看看。",
        "week.hours": "{n} 小时",
        "week.days": "{n} 天",
        "week.done": "已完成",
        "week.openTask": "在 Task 里打开",
        "week.weekdays": "日,一,二,三,四,五,六"
      },
      en: {
        "week.title": "Week plan",
        "week.back": "Back",
        "week.thisWeek": "This week",
        "week.prev": "Previous week",
        "week.next": "Next week",
        "week.col.title": "Task",
        "week.form.title": "Add a task",
        "week.form.name": "Task name",
        "week.form.namePh": "e.g. Draft the quarterly review",
        "week.form.start": "Starts on",
        "week.form.span": "Spans",
        "week.form.duration": "Time needed",
        "week.form.none": "None",
        "week.form.add": "Add to this week",
        "week.form.needName": "Give it a name first",
        "week.empty": "This week is empty",
        "week.emptyHint": "Add one above, or browse another week.",
        "week.hours": "{n} h",
        "week.days": "{n} day(s)",
        "week.done": "Done",
        "week.openTask": "Open in Task",
        "week.weekdays": "Sun,Mon,Tue,Wed,Thu,Fri,Sat"
      }
    });
  }

  var weekStart = null; // 周日
  var host = null;

  function pad(n) { return String(n).padStart(2, "0"); }
  function key(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function fromKey(value) {
    var parts = String(value || "").split("-").map(Number);
    if (parts.length !== 3 || !parts[0]) return null;
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function startOfWeek(d) { return addDays(d, -d.getDay()); }
  function weekdayNames() { return tr("week.weekdays", "日,一,二,三,四,五,六").split(","); }

  function tasks() {
    return Array.prototype.slice.call(document.querySelectorAll("#todoGroups .task-row")).map(function (row) {
      var check = row.querySelector(".todo-check");
      var titleEl = row.querySelector(".task-title");
      return {
        row: row,
        id: check ? check.dataset.taskId : row.dataset.taskId,
        title: titleEl ? titleEl.textContent.trim() : "",
        startDay: row.dataset.startDay || "",
        spanDays: Number(row.dataset.spanDays) || 1,
        durationMin: Number(row.dataset.durationMin) || 0,
        done: row.classList.contains("is-done")
      };
    }).filter(function (item) { return item.title; });
  }

  function weekTasks() {
    if (!weekStart) return [];
    var days = {};
    for (var i = 0; i < 7; i++) days[key(addDays(weekStart, i))] = i;
    return tasks().filter(function (item) { return item.startDay && days[item.startDay] !== undefined; });
  }

  function cellHtml(item, index) {
    var dayIndex = 0;
    for (var i = 0; i < 7; i++) if (key(addDays(weekStart, i)) === item.startDay) dayIndex = i;
    var cells = "";
    for (var d = 0; d < 7; d++) {
      var covered = d >= dayIndex && d < dayIndex + item.spanDays;
      cells += '<span class="week-cell' + (covered ? " is-on" : "") + (covered && item.done ? " is-done" : "") + '"></span>';
    }
    var meta = [];
    if (item.spanDays > 1) meta.push(tr("week.days", "{n} 天").replace("{n}", String(item.spanDays)));
    if (item.durationMin) meta.push(tr("week.hours", "{n} 小时").replace("{n}", String(item.durationMin / 60)));
    return '<button type="button" class="week-task" data-week-task="' + index + '">' +
      '<span class="week-task-name' + (item.done ? " is-done" : "") + '">' + item.title + "</span>" +
      '<span class="week-task-meta">' + meta.join(" · ") + "</span>" +
      '<span class="week-bar">' + cells + "</span></button>";
  }

  function render() {
    if (!host) return;
    if (!weekStart) weekStart = startOfWeek(new Date());
    var days = [];
    for (var i = 0; i < 7; i++) days.push(addDays(weekStart, i));
    var names = weekdayNames();
    var todayKey = key(new Date());
    var items = weekTasks();

    host.innerHTML =
      '<div class="week-head"><button type="button" class="week-back" data-week-back aria-label="' + tr("week.back", "返回") + '">‹</button>' +
      '<div class="week-title-wrap"><strong>' + tr("week.title", "周计划") + "</strong>" +
      '<span class="week-range">' + (weekStart.getMonth() + 1) + "/" + weekStart.getDate() + " – " + (days[6].getMonth() + 1) + "/" + days[6].getDate() + "</span></div>" +
      '<div class="week-switch"><button type="button" data-week-prev aria-label="' + tr("week.prev", "上一周") + '">‹</button>' +
      '<button type="button" data-week-next aria-label="' + tr("week.next", "下一周") + '">›</button></div></div>' +

      '<div class="week-form">' +
      '<div class="week-form-row"><input id="weekTaskName" type="text" maxlength="60" placeholder="' + tr("week.form.namePh", "例如：写季度复盘初稿") + '" aria-label="' + tr("week.form.name", "任务名") + '"></div>' +
      '<div class="week-form-row week-form-selects">' +
      '<label><span>' + tr("week.form.start", "从哪天开始") + '</span><select id="weekTaskStart">' +
      days.map(function (d, index) {
        return '<option value="' + key(d) + '">' + names[index] + " " + (d.getMonth() + 1) + "/" + d.getDate() + "</option>";
      }).join("") + "</select></label>" +
      '<label><span>' + tr("week.form.span", "跨几天") + '</span><select id="weekTaskSpan">' +
      [1, 2, 3, 4, 5, 6, 7].map(function (n) { return '<option value="' + n + '">' + n + "</option>"; }).join("") + "</select></label>" +
      '<label><span>' + tr("week.form.duration", "任务耗时") + '</span><select id="weekTaskDuration"><option value="">' + tr("week.form.none", "不填") + "</option>" +
      [30, 60, 90, 120, 150, 180, 240, 300, 360, 420, 480].map(function (m) {
        return '<option value="' + m + '">' + (m / 60) + "h</option>";
      }).join("") + "</select></label>" +
      '<button type="button" class="week-add" data-week-add>' + tr("week.form.add", "加入这一周") + "</button>" +
      "</div></div>" +

      '<div class="week-days">' + days.map(function (d, index) {
        return '<div class="week-day-head' + (key(d) === todayKey ? " is-today" : "") + '"><span>' + names[index] + "</span><b>" + d.getDate() + "</b></div>";
      }).join("") + "</div>" +

      (items.length
        ? '<div class="week-list">' + items.map(cellHtml).join("") + "</div>"
        : '<div class="week-empty"><strong>' + tr("week.empty", "这一周还是空的") + "</strong><p>" + tr("week.emptyHint", "在上面的表单里加一个，或换成别的周看看。") + "</p></div>");
  }

  function addTask() {
    var name = host.querySelector("#weekTaskName");
    var start = host.querySelector("#weekTaskStart");
    var span = host.querySelector("#weekTaskSpan");
    var duration = host.querySelector("#weekTaskDuration");
    var title = name ? name.value.trim() : "";
    if (!title) { name.focus(); return; }
    // 一步完成：借用新建任务表单的提交逻辑，直接建卡并带上周计划字段
    window.__weekPending = {
      title: title,
      startDay: start ? start.value : key(new Date()),
      spanDays: Math.max(1, Math.min(7, Number(span && span.value) || 1)),
      durationMin: Number(duration && duration.value) || 0
    };
    if (typeof window.openTaskForm === "function") window.openTaskForm(title);
    var titleInput = document.getElementById("newTaskTitle");
    if (titleInput) titleInput.value = title;
    if (typeof window.addTaskToList === "function") window.addTaskToList();
    var sheet = document.getElementById("todoSheet");
    if (sheet) sheet.classList.add("hidden");
    if (name) name.value = "";
    render();
  }

  function bind() {
    host.addEventListener("click", function (event) {
      var back = event.target.closest("[data-week-back]");
      if (back) { window.showScreen("start"); return; }
      var prev = event.target.closest("[data-week-prev]");
      if (prev) { weekStart = addDays(weekStart, -7); render(); return; }
      var next = event.target.closest("[data-week-next]");
      if (next) { weekStart = addDays(weekStart, 7); render(); return; }
      var add = event.target.closest("[data-week-add]");
      if (add) { addTask(); return; }
      var task = event.target.closest("[data-week-task]");
      if (task) {
        var item = weekTasks()[Number(task.getAttribute("data-week-task"))];
        if (item && item.row) {
          window.showScreen("todo");
          if (typeof window.Task.workspace?.navigate === "function") window.Task.workspace.navigate("manage", "todo");
          item.row.scrollIntoView({ block: "center", behavior: "smooth" });
        }
      }
    });
  }

  function init() {
    host = document.getElementById("weekPlanBody");
    if (!host) return;
    weekStart = startOfWeek(new Date());
    render();
    bind();
    if (window.UpLoopI18n && window.UpLoopI18n.onChange) window.UpLoopI18n.onChange(render);
    // 新建/编辑任务的表单关闭后刷新周计划板
    var sheet = document.getElementById("todoSheet");
    if (sheet) {
      new MutationObserver(function () {
        if (sheet.classList.contains("hidden")) render();
      }).observe(sheet, { attributes: true, attributeFilter: ["class"] });
    }
  }

  B.weekPlan = { render: render, open: function () { weekStart = startOfWeek(new Date()); render(); } };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
