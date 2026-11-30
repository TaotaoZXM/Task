/* Plan 首页日历 · 方案 B：迷你月历 + 本周宽舞台。只读，数据来自现有 state。 */
(function () {
  "use strict";
  var B = (window.Task = window.Task || {});
  var WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];
  var PLUS_SVG = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 2.2v7.6M2.2 6h7.6" fill="none" stroke="#1e2a12" stroke-width="1.8" stroke-linecap="round"/></svg>';
  var CHECK_SVG = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.3 6.2l2.4 2.5 5-5.3" fill="none" stroke="#fcfdf8" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  var host = null;
  var selected = "";
  var view = { year: 0, month: 0 };
  var wired = false;
  var queued = false;
  var index = null;

  function esc(text) {
    return String(text || "").replace(/[&<>"']/g, function (ch) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch];
    });
  }
  function pad(n) { return String(n).padStart(2, "0"); }
  function key(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function todayKey() {
    if (typeof window.dateKey === "function") return window.dateKey(new Date());
    return key(new Date());
  }
  function fromKey(value) {
    var p = String(value || "").split("-").map(Number);
    if (p.length !== 3 || !p[0]) return null;
    return new Date(p[0], p[1] - 1, p[2], 12, 0, 0);
  }
  function addDays(d, n) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12, 0, 0);
  }
  function shiftKey(value, n) {
    var d = fromKey(value);
    return d ? key(addDays(d, n)) : "";
  }
  function dayKeyOf(iso) {
    if (!iso && iso !== 0) return "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(iso))) return String(iso);
    var raw = iso;
    if (typeof iso === "string" && /^\d+$/.test(iso)) raw = Number(iso);
    var d = new Date(raw);
    if (Number.isNaN(d.getTime())) return "";
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(d);
  }
  function daysIn(start, end) {
    var a = fromKey(start), b = fromKey(end), out = [];
    if (!a || !b || end < start) return out;
    for (var d = a; key(d) <= end; d = addDays(d, 1)) out.push(key(d));
    return out;
  }
  function sundayOf(value) {
    var d = fromKey(value);
    return d ? key(addDays(d, -d.getDay())) : "";
  }
  function weekKeys(startKey) {
    return Array.from({ length: 7 }, function (_, i) { return shiftKey(startKey, i); });
  }
  function monthLabel(year, month) {
    return year + "年" + (month + 1) + "月";
  }
  function prettyDay(value) {
    var d = fromKey(value);
    if (!d) return value;
    var label = (d.getMonth() + 1) + "月" + d.getDate() + "日 · 周" + WEEKDAYS[d.getDay()];
    if (value === todayKey()) label += " · 今天";
    return label;
  }
  function monthCells(year, month) {
    var first = new Date(year, month, 1, 12, 0, 0);
    var start = addDays(first, -first.getDay());
    var last = new Date(year, month + 1, 0, 12, 0, 0);
    var weeksNeeded = Math.ceil((first.getDay() + last.getDate()) / 7);
    var cells = [];
    var today = todayKey();
    for (var i = 0; i < weeksNeeded * 7; i++) {
      var d = addDays(start, i);
      var k = key(d);
      cells.push({
        key: k,
        date: d.getDate(),
        inMonth: d.getMonth() === month,
        isToday: k === today,
        weekday: d.getDay()
      });
    }
    return cells;
  }
  function cssDay(day) {
    return typeof CSS !== "undefined" && CSS.escape ? CSS.escape(day) : String(day).replace(/[^a-zA-Z0-9_-]/g, "\\$&");
  }

  function rawWeekTasks() {
    var list = window.weekTasks;
    if (!Array.isArray(list)) list = [];
    return list;
  }
  function pushIndex(map, day, item) {
    if (!day) return;
    if (!map[day]) map[day] = [];
    map[day].push(item);
  }
  function isChecked(block, day) {
    return !!(block && block.checks && block.checks[day]);
  }
  function rebuildIndex() {
    var longs = {}, created = {}, completed = {};
    rawWeekTasks().forEach(function (task) {
      var scenario = task.scenario === "work" ? "work" : "life";
      if (task.createdAt) {
        pushIndex(created, dayKeyOf(task.createdAt), {
          id: task.id, title: task.title, scenario: scenario, kind: "long", taskId: task.id
        });
      }
      (task.blocks || []).forEach(function (block) {
        if (!block.startDay || !block.endDay) return;
        var days = daysIn(block.startDay, block.endDay);
        days.forEach(function (day, i) {
          var checked = isChecked(block, day);
          pushIndex(longs, day, {
            task: task, block: block, index: i + 1, len: days.length, checked: checked
          });
          if (checked) {
            pushIndex(completed, day, {
              id: task.id + ":" + block.id + ":" + day,
              title: task.title,
              detail: (block.title ? block.title + " · " : "") + "勾掉这一天",
              scenario: scenario,
              kind: "long-check",
              taskId: task.id
            });
          }
        });
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll("#todoGroups .task-row"), function (row) {
      if (row.dataset.repeatId) return;
      var title = row.querySelector(".task-title");
      pushIndex(created, dayKeyOf(row.dataset.createdAt || ""), {
        id: row.dataset.taskId || (row.querySelector(".todo-check") && row.querySelector(".todo-check").dataset.taskId) || "",
        title: title ? title.textContent.trim() : "",
        scenario: row.dataset.scenario === "work" ? "work" : "life",
        kind: "todo"
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll("#doneList .done-row"), function (row) {
      var title = row.querySelector(".done-copy strong");
      var item = {
        id: row.dataset.taskId || "",
        title: title ? title.textContent.trim() : "",
        scenario: row.dataset.scenario === "work" ? "work" : "life"
      };
      if (row.dataset.repeatId && row.dataset.occurrenceDay) {
        item.detail = "循环打卡";
        item.kind = "repeat";
        pushIndex(completed, row.dataset.occurrenceDay, item);
        return;
      }
      item.detail = "记录完成";
      item.kind = "done";
      pushIndex(completed, dayKeyOf(row.dataset.completed || ""), item);
    });
    index = { longs: longs, created: created, completed: completed };
    return index;
  }
  function ensureIndex() {
    return index || rebuildIndex();
  }
  function invalidateIndex() { index = null; }
  function longsOn(day) { return ensureIndex().longs[day] || []; }
  function createdOn(day) { return ensureIndex().created[day] || []; }
  function completedOn(day) { return ensureIndex().completed[day] || []; }

  function clipToWeek(start, end, weekStart, weekEnd) {
    var s = start < weekStart ? weekStart : start;
    var e = end > weekEnd ? weekEnd : end;
    if (e < s) return null;
    return { start: s, end: e, continuesLeft: start < weekStart, continuesRight: end > weekEnd };
  }
  function packWeekLanes(weekStart) {
    var weekEnd = shiftKey(weekStart, 6);
    var slots = [];
    rawWeekTasks().forEach(function (task) {
      (task.blocks || []).forEach(function (block) {
        if (!block.startDay || !block.endDay) return;
        var clip = clipToWeek(block.startDay, block.endDay, weekStart, weekEnd);
        if (!clip) return;
        var startCol = daysIn(weekStart, clip.start).length;
        var span = daysIn(clip.start, clip.end).length;
        var days = daysIn(block.startDay, block.endDay);
        var done = days.length > 0 && days.every(function (day) { return isChecked(block, day); });
        slots.push({
          taskId: task.id,
          title: task.title,
          blockTitle: block.title || "",
          scenario: task.scenario === "work" ? "work" : "life",
          startCol: startCol,
          span: span,
          continuesLeft: clip.continuesLeft,
          continuesRight: clip.continuesRight,
          done: done
        });
      });
    });
    slots.sort(function (a, b) {
      if (a.startCol !== b.startCol) return a.startCol - b.startCol;
      if (b.span !== a.span) return b.span - a.span;
      return a.title.localeCompare(b.title, "zh");
    });
    var lanes = [];
    slots.forEach(function (slot) {
      var lane = -1;
      for (var i = 0; i < lanes.length; i++) {
        var ok = lanes[i].every(function (other) {
          return slot.startCol + slot.span - 1 < other.startCol || slot.startCol > other.startCol + other.span - 1;
        });
        if (ok) { lane = i; break; }
      }
      if (lane === -1) {
        lane = lanes.length;
        lanes.push([]);
      }
      lanes[lane].push(slot);
    });
    return { lanes: lanes, slots: slots };
  }

  function marksHtml(day) {
    var created = createdOn(day).length;
    var completed = completedOn(day).length;
    if (!created && !completed) return "";
    return '<span class="a-marks">' +
      (created ? '<i class="mark-plus" title="当天新建">' + PLUS_SVG + "</i>" : "") +
      (completed ? '<i class="mark-check" title="当天完成">' + CHECK_SVG + "</i>" : "") +
      "</span>";
  }
  function pipHtml(day) {
    var longs = longsOn(day);
    var hasWork = longs.some(function (x) { return x.task.scenario === "work"; });
    var hasLife = longs.some(function (x) { return x.task.scenario === "life"; });
    var workOpen = longs.some(function (x) { return x.task.scenario === "work" && !x.checked; });
    var lifeOpen = longs.some(function (x) { return x.task.scenario === "life" && !x.checked; });
    var html = "";
    if (hasWork) html += '<i class="work' + (workOpen ? "" : " is-done") + '"></i>';
    if (hasLife) html += '<i class="life' + (lifeOpen ? "" : " is-done") + '"></i>';
    return html;
  }
  function barClass(slot) {
    return "is-" + slot.scenario + (slot.done ? " is-done" : "") +
      (slot.continuesLeft ? "" : " is-start") +
      (slot.continuesRight ? "" : " is-end");
  }
  function barLabel(slot) { return slot.title; }

  function renderLegend() {
    return '<div class="legend" aria-label="图例">' +
      '<i><span class="swatch work"></span>工作长任务</i>' +
      '<i><span class="swatch life"></span>生活长任务</i>' +
      '<i><span class="swatch done"></span>已勾完的段</i>' +
      '<i><span class="mark-plus">' + PLUS_SVG + "</span>当天新建</i>" +
      '<i><span class="mark-check">' + CHECK_SVG + "</span>当天完成</i>" +
      "</div>";
  }
  function renderCalHead() {
    var today = todayKey();
    var t = fromKey(today);
    var hideToday = selected === today && view.year === t.getFullYear() && view.month === t.getMonth();
    return '<div class="cal-head">' +
      '<h2 class="cal-title">' + monthLabel(view.year, view.month) + "</h2>" +
      '<div class="cal-nav">' +
        (hideToday ? "" : '<button type="button" class="cal-today-btn" data-act="today">今天</button>') +
        '<button type="button" data-act="prev" aria-label="上个月">‹</button>' +
        '<button type="button" data-act="next" aria-label="下个月">›</button>' +
      "</div></div>" +
      '<div class="cal-weekdays">' + WEEKDAYS.map(function (d) { return "<span>" + d + "</span>"; }).join("") + "</div>";
  }
  function weekStageHtml() {
    var weekStart = sundayOf(selected);
    var week = weekKeys(weekStart);
    var packed = packWeekLanes(weekStart);
    var weekEnd = week[6];
    var today = todayKey();
    var ws = fromKey(weekStart), we = fromKey(weekEnd);
    var html = '<div class="b-week"><div class="b-week-head"><strong>本周 ' +
      (ws.getMonth() + 1) + "." + ws.getDate() +
      "–" + (we.getMonth() + 1) + "." + we.getDate() +
      "</strong><span>跨天条可点</span></div>";
    html += '<div class="b-week-days">';
    week.forEach(function (day) {
      var d = fromKey(day);
      html += '<button type="button" class="b-week-day' +
        (day === today ? " is-today" : "") +
        (day === selected ? " is-selected" : "") +
        '" data-act="day" data-day="' + day + '"><small>' + WEEKDAYS[d.getDay()] +
        "</small><b>" + d.getDate() + "</b></button>";
    });
    html += "</div>";
    html += '<div class="b-stage-lanes">';
    if (!packed.lanes.length) {
      html += '<p class="day-empty">这周还没有排长任务。</p>';
    }
    packed.lanes.forEach(function (lane) {
      html += '<div class="b-stage-lane">';
      lane.forEach(function (slot) {
        html += '<button type="button" class="b-span ' + barClass(slot) +
          '" style="grid-column:' + slot.startCol + " / span " + slot.span +
          '" data-act="task" data-task="' + esc(slot.taskId) + '" title="' + esc(slot.title + (slot.blockTitle ? " · " + slot.blockTitle : "")) + '">' +
          esc(barLabel(slot)) + "</button>";
      });
      html += "</div>";
    });
    html += "</div>";
    html += '<div class="b-day-events">';
    week.forEach(function (day) {
      html += '<div class="col">' + marksHtml(day) + "</div>";
    });
    html += "</div></div>";
    return html;
  }
  function daySectionsHtml(day) {
    var longs = longsOn(day);
    var created = createdOn(day);
    var completed = completedOn(day);
    var html = '<div class="day-list">';
    html += '<div class="day-sec-label">进行中的长任务</div>';
    if (!longs.length) html += '<p class="day-empty">这一天没有排长任务。</p>';
    longs.forEach(function (item) {
      html += '<button type="button" class="day-row" data-act="task" data-task="' + esc(item.task.id) + '">' +
        '<i class="pip ' + item.task.scenario + '"></i>' +
        "<div><strong>" + esc(item.task.title) + "</strong><small>" +
        esc((item.block.title ? item.block.title + " · " : "") + "第 " + item.index + "/" + item.len + " 天") +
        (item.checked ? " · 已勾" : "") + "</small></div>" +
        '<span class="go">›</span></button>';
    });
    html += '<div class="day-sec-label">这一天新建</div>';
    if (!created.length) html += '<p class="day-empty">没有在这一天新建的任务。</p>';
    created.forEach(function (item) {
      html += (item.taskId ? '<button type="button" class="day-row" data-act="task" data-task="' + esc(item.taskId) + '">' : '<div class="day-row">') +
        '<i class="pip ' + item.scenario + '"></i>' +
        "<div><strong>" + esc(item.title) + "</strong><small>" +
        (item.kind === "long" ? "长任务 · 当天建立" : "普通待办 · 当天建立") +
        "</small></div>" + (item.taskId ? '<span class="go">›</span></button>' : "<span></span></div>");
    });
    html += '<div class="day-sec-label">这一天完成</div>';
    if (!completed.length) html += '<p class="day-empty">这一天还没有完成记录。</p>';
    completed.forEach(function (item) {
      html += (item.taskId ? '<button type="button" class="day-row" data-act="task" data-task="' + esc(item.taskId) + '">' : '<div class="day-row">') +
        '<i class="pip ' + item.scenario + '"></i>' +
        "<div><strong>" + esc(item.title) + "</strong><small>" + esc(item.detail || "") +
        "</small></div>" + (item.taskId ? '<span class="go">›</span></button>' : "<span></span></div>");
    });
    html += "</div>";
    return html;
  }

  function ensureSelection() {
    var today = todayKey();
    if (!selected) selected = today;
    if (!view.year) {
      var d = fromKey(selected) || fromKey(today) || new Date();
      view.year = d.getFullYear();
      view.month = d.getMonth();
    }
  }

  function render() {
    if (!host) return;
    ensureSelection();
    ensureIndex();
    var cells = monthCells(view.year, view.month);
    var html = '<div class="cal scheme-b" data-plan-cal="b">' + renderCalHead() +
      '<div class="b-mini"><div class="b-days">';
    cells.forEach(function (cell) {
      html += '<button type="button" class="b-cell' +
        (cell.inMonth ? "" : " is-out") +
        (cell.isToday ? " is-today" : "") +
        (cell.key === selected ? " is-selected" : "") +
        '" data-act="day" data-day="' + cell.key + '"' +
        (cell.key === selected ? ' aria-current="date"' : "") +
        ' aria-label="' + prettyDay(cell.key) + '">' +
        '<span class="num">' + cell.date + "</span>" +
        '<span class="b-signals"><span class="b-pips">' + pipHtml(cell.key) + "</span>" +
        marksHtml(cell.key) +
        "</span></button>";
    });
    html += "</div></div>";
    html += weekStageHtml() + renderLegend() + "</div>";
    host.innerHTML = html;
  }
  function renderWeekOnly() {
    if (!host) return;
    var week = host.querySelector(".b-week");
    var html = weekStageHtml();
    if (week) week.outerHTML = html;
    else {
      var legend = host.querySelector(".legend");
      if (legend) legend.insertAdjacentHTML("beforebegin", html);
    }
  }
  function syncSelection(prev, day) {
    if (!host) return;
    if (prev) {
      Array.prototype.forEach.call(host.querySelectorAll('.b-cell.is-selected, .b-week-day.is-selected'), function (el) {
        el.classList.remove("is-selected");
        el.removeAttribute("aria-current");
      });
    }
    Array.prototype.forEach.call(host.querySelectorAll('[data-act="day"][data-day="' + cssDay(day) + '"]'), function (el) {
      el.classList.add("is-selected");
      if (el.classList.contains("b-cell")) el.setAttribute("aria-current", "date");
    });
  }
  function syncTodayButton() {
    if (!host) return;
    var today = todayKey();
    var t = fromKey(today);
    var hide = selected === today && view.year === t.getFullYear() && view.month === t.getMonth();
    var nav = host.querySelector(".cal-nav");
    if (!nav) return;
    var btn = nav.querySelector(".cal-today-btn");
    if (hide && btn) btn.remove();
    if (!hide && !btn) {
      nav.insertAdjacentHTML("afterbegin", '<button type="button" class="cal-today-btn" data-act="today">今天</button>');
    }
  }

  function dayPageHtml(day) {
    return '<div class="work-head is-back">' +
      '<button class="back" type="button" data-plan-day-back aria-label="返回">‹</button>' +
      "<div><h1>" + esc(prettyDay(day)) + "</h1></div></div>" +
      '<div class="plan-day-scroll">' + daySectionsHtml(day) + "</div>";
  }
  function paintDayPage(day) {
    var body = document.getElementById("planDayBody");
    if (!body) return;
    ensureIndex();
    body.innerHTML = dayPageHtml(day);
  }
  function openDayPage(day) {
    paintDayPage(day);
    if (typeof window.showScreen === "function") window.showScreen("planDay");
  }
  function reopenDay() {
    if (!selected) selected = todayKey();
    openDayPage(selected);
  }

  function goDay(day) {
    var d = fromKey(day);
    if (!d) return;
    var prev = selected;
    var prevWeek = prev ? sundayOf(prev) : "";
    var prevMonth = view.year + "-" + view.month;
    selected = day;
    view.year = d.getFullYear();
    view.month = d.getMonth();
    var monthChanged = (view.year + "-" + view.month) !== prevMonth;
    if (monthChanged || !host || !host.querySelector(".b-days")) {
      render();
    } else {
      syncTodayButton();
      if (sundayOf(day) !== prevWeek) renderWeekOnly();
      else syncSelection(prev, day);
    }
    openDayPage(day);
  }
  function goToday() { goDay(todayKey()); }
  function shiftMonth(delta) {
    var d = new Date(view.year, view.month + delta, 1, 12, 0, 0);
    view.year = d.getFullYear();
    view.month = d.getMonth();
    render();
  }
  function openTask(id, fromDay) {
    if (!id || !B.weekPlan || typeof B.weekPlan.openDetail !== "function") return;
    B.weekPlan.openDetail(id, fromDay ? "planDay" : "plan");
  }

  function onClick(event) {
    var btn = event.target.closest("[data-act]");
    if (!btn || !host.contains(btn)) return;
    var act = btn.getAttribute("data-act");
    if (act === "day") goDay(btn.getAttribute("data-day"));
    else if (act === "prev") shiftMonth(-1);
    else if (act === "next") shiftMonth(1);
    else if (act === "today") goToday();
    else if (act === "task") openTask(btn.getAttribute("data-task"), false);
  }
  function onDayPageClick(event) {
    if (event.target.closest("[data-plan-day-back]")) {
      if (typeof window.showScreen === "function") window.showScreen("plan");
      return;
    }
    var btn = event.target.closest("[data-act='task']");
    if (btn) openTask(btn.getAttribute("data-task"), true);
  }

  function bindObservers() {
    if (wired) return;
    wired = true;
    host.addEventListener("click", onClick);
    var dayBody = document.getElementById("planDayBody");
    if (dayBody) dayBody.addEventListener("click", onDayPageClick);
    document.addEventListener("task-navigation", function () {
      var plan = document.getElementById("planScreen");
      if (plan && !plan.classList.contains("hidden") && host && !host.querySelector(".b-days")) render();
    });
    if (B.event && B.event.addEventListener) {
      B.event.addEventListener("auth", refresh);
      B.event.addEventListener("task-record", refresh);
      B.event.addEventListener("routines-updated", refresh);
    }
    var obs = new MutationObserver(function () {
      if (queued) return;
      queued = true;
      requestAnimationFrame(function () { queued = false; refresh(); });
    });
    ["todoGroups", "doneList", "weekTaskGroup"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) obs.observe(el, { childList: true, subtree: true });
    });
  }

  function mount() {
    var screen = document.getElementById("planScreen");
    if (!screen) return;
    host = document.getElementById("planCal");
    if (!host) {
      host = document.createElement("div");
      host.id = "planCal";
      var grid = document.getElementById("planGrid");
      var head = screen.querySelector(".work-head");
      if (grid) screen.insertBefore(host, grid);
      else if (head) head.after(host);
      else screen.appendChild(host);
    }
    if (!selected) {
      var today = todayKey();
      selected = today;
      var d = fromKey(today) || new Date();
      view.year = d.getFullYear();
      view.month = d.getMonth();
    }
    bindObservers();
    render();
  }
  function refresh() {
    invalidateIndex();
    var dayScreen = document.getElementById("planDayScreen");
    if (dayScreen && !dayScreen.classList.contains("hidden") && selected) paintDayPage(selected);
    if (!host || !host.isConnected) {
      host = document.getElementById("planCal");
      if (!host) return;
    }
    var plan = document.getElementById("planScreen");
    if (plan && !plan.classList.contains("hidden")) render();
  }

  B.planCal = { mount: mount, refresh: refresh, reopenDay: reopenDay };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
