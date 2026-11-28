/* 长任务：有名字的父对象，下面再分天或跨连续几天（blocks[]），按安排日勾选。
   日期条是可按天滑动的约 7 天窗口，不锁定自然周；段可以跨周、可以重叠。不是循环，也不是拆解清单。 */
(function () {
  "use strict";
  var B = (window.Task = window.Task || {});
  var WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];

  function tr(key, fallback) {
    return (window.UpLoopI18n && window.UpLoopI18n.t) ? window.UpLoopI18n.t(key, fallback) : fallback;
  }

  if (window.UpLoopI18n && window.UpLoopI18n.register) {
    window.UpLoopI18n.register({
      zh: {
        "week.entry": "新建长任务",
        "week.untitled": "长任务",
        "week.sheet.create": "新建长任务",
        "week.sheet.edit": "调整长任务",
        "week.sheet.title": "要花几天完成的事",
        "week.sheet.titlePh": "例如：准备 12 月 5 日的家庭聚餐",
        "week.sheet.scenario": "场景",
        "week.life": "生活",
        "week.work": "工作",
        "week.sheet.week": "排在哪几天",
        "week.sheet.caption": "日期条 · 可按天滑动",
        "week.sheet.hint": "先点一天，再点另一天，就能圈住跨几天的一段。窗口可以按天往后滑，一段也可以跨过周末。",
        "week.sheet.blockName": "这一段叫什么",
        "week.sheet.blockPh": "例如：采购食材与餐具",
        "week.sheet.addBlock": "加上 {range}",
        "week.sheet.deadline": "截止时间（可选）",
        "week.sheet.noLoop": "长任务不能同时设成「循环」。循环仍是每天重复出现的那一种。",
        "week.sheet.submit": "排进日程",
        "week.sheet.save": "保存调整",
        "week.sheet.cancel": "取消",
        "week.sheet.delete": "删除这个长任务",
        "week.sheet.needTitle": "先写下要花几天完成的事",
        "week.sheet.needBlock": "至少加上一段安排，才能排进日程",
        "week.prev": "前一天",
        "week.next": "后一天",
        "week.thisWeek": "进行中",
        "week.group": "进行中",
        "week.detail": "安排",
        "week.back": "返回",
        "week.adjust": "调整安排",
        "week.backTodo": "回到待办",
        "week.emptyTitle": "还没有要花几天完成的长任务",
        "week.emptyHint": "单次待办、循环和拆解都还在原来的入口。这里只用来安排一件更大、要分到几天里的事。",
        "week.meta.today": "长任务 · 第 {n}/{total} 天 · {scenario}",
        "week.meta.current": "{done}/{total} · {scope} · 当前：{title}（第 {n}/{len} 天）",
        "week.meta.done": "{done}/{total} · {scope} · 全部完成",
        "week.meta.overdue": "{done}/{total} · 已过安排日，还有 {left} 天没勾完",
        "week.detail.progress": "{scenario} · {done}/{total} 天已勾",
        "week.detail.latest": "最晚{day}完成",
        "week.block.done": "已完成",
        "week.block.continue": "今天继续",
        "week.block.todayLeft": "已勾 {done} 天，今天还没勾",
        "week.block.dayOf": "第 {n}/{total} 天",
        "week.checkToday": "勾掉今天",
        "week.uncheckToday": "取消今天的勾选",
        "week.reschedule": "改到哪几天",
        "week.deleteBlock": "删除这段",
        "week.note": "勾选按天算：跨两天的一段要在这两天各勾一次。同一天若有几段，每段都要勾。整件长任务在全部安排日都勾完后，才算完成。",
        "week.todaySlice": "今天这一段",
        "week.allDay": "全天"
      },
      en: {
        "week.entry": "New long task",
        "week.untitled": "Long task",
        "week.sheet.create": "New long task",
        "week.sheet.edit": "Edit long task",
        "week.sheet.title": "What needs a few days",
        "week.sheet.titlePh": "e.g. Prep the family dinner on Dec 5",
        "week.sheet.scenario": "Context",
        "week.life": "Life",
        "week.work": "Work",
        "week.sheet.week": "Which days",
        "week.sheet.caption": "Date bar · swipe by day",
        "week.sheet.hint": "Tap one day, then another, to cover a continuous stretch. You can slide the window forward; a stretch may cross a weekend.",
        "week.sheet.blockName": "Name this stretch",
        "week.sheet.blockPh": "e.g. Buy groceries and tableware",
        "week.sheet.addBlock": "Add {range}",
        "week.sheet.deadline": "Deadline (optional)",
        "week.sheet.noLoop": "A long task can’t also be a repeating task. Repeats still mean once a day.",
        "week.sheet.submit": "Add to the plan",
        "week.sheet.save": "Save changes",
        "week.sheet.cancel": "Cancel",
        "week.sheet.delete": "Delete this long task",
        "week.sheet.needTitle": "Give the long task a name first",
        "week.sheet.needBlock": "Add at least one stretch before saving",
        "week.prev": "Previous day",
        "week.next": "Next day",
        "week.thisWeek": "In progress",
        "week.group": "In progress",
        "week.detail": "Plan",
        "week.back": "Back",
        "week.adjust": "Adjust plan",
        "week.backTodo": "Back to to-do",
        "week.emptyTitle": "No long task that needs a few days yet",
        "week.emptyHint": "One-off tasks, repeats and breakdowns still use the usual entry. This is only for a bigger piece of work spread across days.",
        "week.meta.today": "Long task · day {n}/{total} · {scenario}",
        "week.meta.current": "{done}/{total} · {scope} · Now: {title} (day {n}/{len})",
        "week.meta.done": "{done}/{total} · {scope} · All done",
        "week.meta.overdue": "{done}/{total} · Past the planned days, {left} still open",
        "week.detail.progress": "{scenario} · {done}/{total} days checked",
        "week.detail.latest": "Finish by {day}",
        "week.block.done": "Done",
        "week.block.continue": "Continue today",
        "week.block.todayLeft": "{done} day(s) checked, today still open",
        "week.block.dayOf": "Day {n}/{total}",
        "week.checkToday": "Check off today",
        "week.uncheckToday": "Undo today’s check",
        "week.reschedule": "Move to other days",
        "week.deleteBlock": "Remove this stretch",
        "week.note": "Progress counts each scheduled day of each stretch. If two stretches share a day, check both. The long task is done when every scheduled day is checked.",
        "week.todaySlice": "Today’s stretch",
        "week.allDay": "All day"
      }
    });
  }

  function pad(n) { return String(n).padStart(2, "0"); }
  function key(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function todayKey() { return key(new Date()); }
  function fromKey(value) {
    var parts = String(value || "").split("-").map(Number);
    if (parts.length !== 3 || !parts[0]) return null;
    return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
  }
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12, 0, 0); }
  function shiftKey(value, n) {
    var d = fromKey(value);
    if (!d) return "";
    return key(addDays(d, n));
  }
  function mondayKey(value) {
    var d = fromKey(value) || new Date();
    return key(addDays(d, -((d.getDay() + 6) % 7)));
  }
  function isYmd(value) {
    return /^\d{4}-\d{2}-\d{2}$/.test(String(value || "")) && !!fromKey(value);
  }
  function daysBetween(a, b) {
    var da = fromKey(a), db = fromKey(b);
    if (!da || !db) return 0;
    return Math.round((db - da) / 86400000);
  }
  function weekDays(weekStart) {
    var days = [];
    var i;
    for (i = 0; i < 7; i++) days.push(shiftKey(weekStart, i));
    return days;
  }
  function taskSpan(task) {
    var start = "", end = "";
    (task && task.blocks || []).forEach(function (block) {
      if (!start || block.startDay < start) start = block.startDay;
      if (!end || block.endDay > end) end = block.endDay;
    });
    return { start: start, end: end };
  }
  function fmtSpan(start, end) {
    var a = fromKey(start), b = fromKey(end || start);
    if (!a) return "";
    if (!b || start === end) return (a.getMonth() + 1) + "." + pad(a.getDate());
    return (a.getMonth() + 1) + "." + pad(a.getDate()) + " – " + (b.getMonth() + 1) + "." + pad(b.getDate());
  }
  function defaultWindowStart(task) {
    var today = todayKey();
    var span = taskSpan(task || {});
    if (span.start && today >= span.start && today <= span.end) return today;
    if (span.start && today < span.start) return span.start;
    if (span.end && today > span.end) {
      var start = shiftKey(span.end, -6);
      return start < span.start ? span.start : start;
    }
    if (task && isYmd(task.weekStart)) return task.weekStart;
    return today;
  }
  function fmtRange(weekStart) {
    var end = fromKey(shiftKey(weekStart, 6));
    var start = fromKey(weekStart);
    if (!start || !end) return "";
    return (start.getMonth() + 1) + "." + pad(start.getDate()) + " – " + (end.getMonth() + 1) + "." + pad(end.getDate());
  }
  function weekdayIndex(day) {
    var d = fromKey(day);
    return d ? (d.getDay() + 6) % 7 : 0;
  }
  function weekdayName(day) { return tr("guide.unit.week", "周") + WEEKDAYS[weekdayIndex(day)]; }
  function rangeLabel(start, end) {
    if (!start) return "";
    if (!end || end === start) return weekdayName(start);
    return weekdayName(start) + "至" + weekdayName(end).replace(/^周/, "");
  }
  function daysIn(start, end) {
    var list = [];
    var cur = start;
    if (!start || !end || end < start) return list;
    while (cur <= end) {
      list.push(cur);
      cur = shiftKey(cur, 1);
    }
    return list;
  }
  function uid(prefix) {
    return (prefix || "week_") + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
  function esc(text) {
    return String(text || "").replace(/[&<>"']/g, function (ch) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch];
    });
  }
  function list() {
    if (!Array.isArray(window.weekTasks)) window.weekTasks = [];
    return window.weekTasks;
  }

  function emptyChecks(start, end) {
    var checks = {};
    daysIn(start, end).forEach(function (day) { checks[day] = false; });
    return checks;
  }

  function normalizeBlock(block) {
    var start = String(block && block.startDay || "");
    var end = String(block && block.endDay || start);
    if (!isYmd(start)) start = todayKey();
    if (!isYmd(end) || end < start) end = start;
    var checks = {};
    var src = (block && block.checks && typeof block.checks === "object") ? block.checks : {};
    daysIn(start, end).forEach(function (day) { checks[day] = Boolean(src[day]); });
    return {
      id: String(block && block.id || uid("wb_")),
      title: String(block && block.title || "").trim().slice(0, 30) || rangeLabel(start, end),
      startDay: start,
      endDay: end,
      checks: checks
    };
  }

  function normalizeTask(task) {
    var blocks = (Array.isArray(task && task.blocks) ? task.blocks : []).map(function (block) {
      return normalizeBlock(block);
    }).sort(function (a, b) { return a.startDay < b.startDay ? -1 : a.startDay > b.startDay ? 1 : a.id < b.id ? -1 : 1; });
    var weekStart = isYmd(task && task.weekStart) ? task.weekStart : defaultWindowStart({ blocks: blocks, weekStart: task && task.weekStart });
    return {
      id: String(task && task.id || uid("week_")),
      title: String(task && task.title || "").trim() || tr("week.untitled", "长任务"),
      scenario: task && task.scenario === "work" ? "work" : "life",
      project: task && task.scenario === "work" ? String(task.project || "") : "",
      weekStart: weekStart,
      deadline: task && task.deadline ? String(task.deadline) : "",
      createdAt: task && task.createdAt ? String(task.createdAt) : new Date().toISOString(),
      blocks: blocks
    };
  }

  function scheduledSlots(task) {
    var slots = [];
    (task.blocks || []).forEach(function (block) {
      daysIn(block.startDay, block.endDay).forEach(function (day) {
        slots.push({ block: block, day: day });
      });
    });
    return slots;
  }

  function progress(task) {
    var slots = scheduledSlots(task);
    var done = 0;
    slots.forEach(function (slot) { if (slot.block.checks[slot.day]) done += 1; });
    return { done: done, total: slots.length };
  }

  function blocksOn(task, day) {
    return (task.blocks || []).filter(function (block) {
      return day >= block.startDay && day <= block.endDay;
    });
  }

  function blockOn(task, day) {
    var found = blocksOn(task, day);
    return found.length ? found[0] : null;
  }

  function blockDayIndex(block, day) {
    return daysIn(block.startDay, block.endDay).indexOf(day) + 1;
  }

  function blockLen(block) { return daysIn(block.startDay, block.endDay).length; }

  function isBlockDone(block) {
    return daysIn(block.startDay, block.endDay).every(function (day) { return block.checks[day]; });
  }

  function currentBlock(task, today) {
    var todays = blocksOn(task, today).filter(function (block) { return !block.checks[today]; });
    if (todays.length) return { block: todays[0], day: today };
    var i, block, days, d;
    for (i = 0; i < (task.blocks || []).length; i++) {
      block = task.blocks[i];
      days = daysIn(block.startDay, block.endDay);
      for (d = 0; d < days.length; d++) {
        if (!block.checks[days[d]]) return { block: block, day: days[d] };
      }
    }
    return null;
  }

  function tickClass(task, day, today) {
    var found = blocksOn(task, day);
    if (!found.length) return "idle";
    if (found.every(function (block) { return block.checks[day]; })) return "done";
    if (day === today) return "now";
    return "on";
  }

  function scopeLabel(task) {
    var span = taskSpan(task);
    return span.start ? fmtSpan(span.start, span.end) : tr("week.group", "进行中");
  }

  function parentMeta(task, today) {
    var stat = progress(task);
    var cur = currentBlock(task, today);
    var left = stat.total - stat.done;
    var span = taskSpan(task);
    if (span.end && span.end < today && left > 0) {
      return tr("week.meta.overdue", "{done}/{total} · 已过安排日，还有 {left} 天没勾完")
        .replace("{done}", String(stat.done)).replace("{total}", String(stat.total)).replace("{left}", String(left));
    }
    var scope = scopeLabel(task);
    if (!cur) {
      return tr("week.meta.done", "{done}/{total} · {scope} · 全部完成")
        .replace("{done}", String(stat.done)).replace("{total}", String(stat.total)).replace("{scope}", scope);
    }
    return tr("week.meta.current", "{done}/{total} · {scope} · 当前：{title}（第 {n}/{len} 天）")
      .replace("{done}", String(stat.done))
      .replace("{total}", String(stat.total))
      .replace("{scope}", scope)
      .replace("{title}", cur.block.title)
      .replace("{n}", String(blockDayIndex(cur.block, cur.day)))
      .replace("{len}", String(blockLen(cur.block)));
  }

  function latestText(task) {
    var raw = task.deadline ? String(task.deadline).slice(0, 10) : "";
    var day = raw || (task.blocks.length ? task.blocks[task.blocks.length - 1].endDay : "");
    if (!day) return "";
    return tr("week.detail.latest", "最晚{day}完成").replace("{day}", weekdayName(day));
  }

  function findById(id) {
    var i, items = list();
    for (i = 0; i < items.length; i++) if (items[i].id === id) return items[i];
    return null;
  }

  function replaceTask(task) {
    var items = list();
    var i, next = normalizeTask(task);
    for (i = 0; i < items.length; i++) if (items[i].id === next.id) { items[i] = next; return next; }
    items.push(next);
    return next;
  }

  function removeTask(id) {
    window.weekTasks = list().filter(function (item) { return item.id !== id; });
  }

  function save() {
    if (typeof window.persistAppState === "function") window.persistAppState();
    renderList();
    if (typeof window.updateCounts === "function") window.updateCounts();
  }

  function visibleParents() {
    var today = todayKey();
    return list().filter(function (raw) {
      var task = normalizeTask(raw);
      var stat = progress(task);
      var span = taskSpan(task);
      if (stat.done < stat.total) return true;
      if (span.end && span.end >= today) return true;
      return false;
    }).map(normalizeTask).sort(function (a, b) {
      var aToday = blocksOn(a, today).length ? 0 : 1;
      var bToday = blocksOn(b, today).length ? 0 : 1;
      if (aToday !== bToday) return aToday - bToday;
      var aStart = taskSpan(a).start || a.weekStart || "";
      var bStart = taskSpan(b).start || b.weekStart || "";
      if (aStart !== bStart) return aStart < bStart ? -1 : 1;
      return (a.createdAt || "").localeCompare(b.createdAt || "");
    });
  }

  function todaySlices() {
    var today = todayKey();
    var slices = [];
    list().forEach(function (raw) {
      var task = normalizeTask(raw);
      blocksOn(task, today).forEach(function (block) {
        slices.push({ task: task, block: block, day: today });
      });
    });
    return slices;
  }

  function counts() {
    var parents = visibleParents();
    var slices = todaySlices();
    return { open: parents.length, tab: parents.length + slices.length };
  }

  var listSignature = "";
  var dayRowSignature = "";

  function parentSignature() {
    var today = todayKey();
    return JSON.stringify(visibleParents().map(function (t) {
      var cur = currentBlock(t, today);
      return [t.id, t.title, t.weekStart, progress(t), cur && cur.day, cur && cur.block.title];
    }));
  }

  function sliceSignature() {
    return JSON.stringify(todaySlices().map(function (s) {
      return [s.task.id, s.block.id, s.block.checks[s.day], s.block.title, s.task.scenario];
    }));
  }

  function renderParents() {
    var group = document.getElementById("weekTaskGroup");
    var holder = document.getElementById("todoGroups");
    if (!holder) return;
    var today = todayKey();
    var parents = visibleParents();
    var sig = parentSignature();
    if (sig === listSignature && group && group.dataset.ready === "1") {
      refreshEmpty();
      return;
    }
    listSignature = sig;
    if (!group) {
      group = document.createElement("div");
      group.id = "weekTaskGroup";
      group.className = "groups week-task-group";
      holder.parentNode.insertBefore(group, holder);
    }
    group.replaceChildren();
    function appendParentSection(title, items) {
      if (!items.length) return;
      var section = document.createElement("section");
      section.className = "group";
      var heading = document.createElement("div");
      heading.className = "group-title";
      heading.appendChild(document.createTextNode(title + " "));
      var count = document.createElement("small");
      count.textContent = String(items.length);
      heading.appendChild(count);
      section.appendChild(heading);
      items.forEach(function (task) {
        var card = document.createElement("button");
        card.type = "button";
        card.className = "week-plan-card is-" + (task.scenario === "work" ? "work" : "life");
        card.dataset.weekId = task.id;
        card.dataset.scenario = task.scenario;
        if (task.project) card.dataset.project = task.project;
        var ticks = weekDays(defaultWindowStart(task)).map(function (day) {
          return "<i class=\"" + tickClass(task, day, today) + "\"></i>";
        }).join("");
        card.innerHTML = '<div class="week-plan-card-top"><div><div class="task-title"></div><div class="meta"></div></div><span class="go">›</span></div><div class="week-ticks" aria-hidden="true">' + ticks + "</div>";
        card.querySelector(".task-title").textContent = task.title;
        card.querySelector(".meta").textContent = parentMeta(task, today);
        card.onclick = function () { openDetail(task.id); };
        section.appendChild(card);
      });
      group.appendChild(section);
    }
    if (parents.length) {
      appendParentSection(tr("week.group", "进行中"), parents);
    }
    group.dataset.ready = "1";
    refreshEmpty();
  }

  function syncDayRows() {
    var holder = document.getElementById("todoGroups");
    if (!holder) return;
    var slices = todaySlices();
    var sig = sliceSignature();
    var existing = holder.querySelectorAll(".week-day-row");
    if (sig === dayRowSignature && existing.length === slices.length) return;
    dayRowSignature = sig;
    var wanted = {};
    slices.forEach(function (slice) { wanted[slice.task.id + ":" + slice.block.id] = slice; });
    existing.forEach(function (row) {
      var key = (row.dataset.weekId || "") + ":" + (row.dataset.blockId || "");
      if (!wanted[key]) row.remove();
    });
    slices.forEach(function (slice) {
      var selector = '.week-day-row[data-week-id="' + slice.task.id + '"][data-block-id="' + slice.block.id + '"]';
      var node = holder.querySelector(selector);
      var row = todayRow(slice);
      if (node) node.replaceWith(row);
      else holder.appendChild(row);
    });
  }

  function renderList() {
    syncDayRows();
    renderParents();
  }

  function todayRow(slice) {
    var task = slice.task;
    var block = slice.block;
    var day = slice.day;
    var checked = Boolean(block.checks[day]);
    var n = blockDayIndex(block, day);
    var total = blockLen(block);
    var scenario = task.scenario === "work" ? tr("week.work", "工作") : tr("week.life", "生活");
    var row = document.createElement("div");
    row.className = "task-row week-day-row is-" + (task.scenario === "work" ? "work" : "life") + (checked ? " is-done" : "");
    row.dataset.weekId = task.id;
    row.dataset.blockId = block.id;
    row.dataset.occurrenceDay = day;
    row.dataset.project = task.project || "未分类";
    row.dataset.scenario = task.scenario;
    var check = document.createElement("button");
    check.type = "button";
    check.className = "check week-day-check" + (checked ? " is-done" : "");
    check.setAttribute("aria-label", checked ? tr("week.uncheckToday", "取消今天的勾选") : tr("week.checkToday", "勾掉今天"));
    check.textContent = checked ? "●" : "○";
    check.onclick = function (event) {
      event.preventDefault();
      event.stopPropagation();
      toggleCheck(task.id, block.id, day);
    };
    var main = document.createElement("button");
    main.type = "button";
    main.className = "task-main";
    main.innerHTML = '<span class="task-title"></span><span class="meta"></span>';
    main.querySelector(".task-title").textContent = block.title;
    main.querySelector(".meta").textContent = tr("week.meta.today", "长任务 · 第 {n}/{total} 天 · {scenario}")
      .replace("{n}", String(n)).replace("{total}", String(total)).replace("{scenario}", scenario);
    main.onclick = function () { openDetail(task.id); };
    row.append(check, main);
    return row;
  }

  function toggleCheck(taskId, blockId, day) {
    var task = findById(taskId);
    if (!task) return;
    task = normalizeTask(task);
    var block = null;
    task.blocks.forEach(function (item) { if (item.id === blockId) block = item; });
    if (!block || day < block.startDay || day > block.endDay) return;
    block.checks[day] = !block.checks[day];
    replaceTask(task);
    listSignature = "";
    save();
    if (detailId === taskId) renderDetail();
  }

  function refreshEmpty() {
    var empty = document.getElementById("todoEmptyState");
    if (!empty) return;
    var title = empty.querySelector("strong");
    var hint = empty.querySelector("[data-week-empty-hint]");
    if (title) title.textContent = tr("week.emptyTitle", "还没有要花几天完成的长任务");
    if (!hint) {
      hint = document.createElement("p");
      hint.setAttribute("data-week-empty-hint", "");
      var btn = empty.querySelector(".todo-empty-week") || empty.querySelector("button");
      if (btn) empty.insertBefore(hint, btn);
      else empty.appendChild(hint);
    }
    hint.textContent = tr("week.emptyHint", "单次待办、循环和拆解都还在原来的入口。这里只用来安排一件更大、要分到几天里的事。");
  }

  /* ---------- create / edit sheet ---------- */
  var sheet = null;
  var draft = null;
  var selection = { start: "", end: "" };
  var movingId = "";
  var notice = "";

  function ensureSheet() {
    if (sheet) return sheet;
    var phone = document.querySelector(".phone");
    if (!phone) return null;
    sheet = document.createElement("div");
    sheet.id = "weekTaskSheet";
    sheet.className = "sheet hidden";
    sheet.innerHTML =
      '<div class="sheet-panel">' +
        '<div class="sheet-head"><div><div class="eyebrow">LONG TASK</div><h2 data-week-sheet-title></h2></div>' +
        '<button class="close" type="button" data-week-close aria-label="×">×</button></div>' +
        '<form class="form" data-week-form>' +
          '<label>' + esc(tr("week.sheet.title", "要花几天完成的事")) + '<input data-week-title type="text" maxlength="60"></label>' +
          '<div class="form-field"><span>' + esc(tr("week.sheet.scenario", "场景")) + '</span>' +
            '<input type="hidden" data-week-scenario value="life">' +
            '<div class="choices scenario-choice" role="radiogroup" aria-label="' + esc(tr("week.sheet.scenario", "场景")) + '">' +
              '<button type="button" class="choice active" data-week-scene="life">' + esc(tr("week.life", "生活")) + "</button>" +
              '<button type="button" class="choice" data-week-scene="work">' + esc(tr("week.work", "工作")) + "</button>" +
            "</div></div>" +
          '<div class="form-field project-picker hidden" data-week-project-wrap><span>项目</span>' +
            '<input data-week-project type="text" maxlength="40" placeholder="可选"></div>' +
          '<div class="form-field"><span>' + esc(tr("week.sheet.week", "排在哪几天")) + "</span>" +
            '<div class="week-caption"><span>' + esc(tr("week.sheet.caption", "日期条 · 可按天滑动")) + '</span><strong data-week-range></strong></div>' +
            '<div class="week-nav">' +
              '<button type="button" data-week-prev aria-label="' + esc(tr("week.prev", "前一天")) + '">‹</button>' +
              '<div class="week-days" data-week-days role="group"></div>' +
              '<button type="button" data-week-next aria-label="' + esc(tr("week.next", "后一天")) + '">›</button>' +
            "</div>" +
            '<p class="hint">' + esc(tr("week.sheet.hint", "先点一天，再点另一天，就能圈住跨几天的一段。窗口可以按天往后滑，一段也可以跨过周末。")) + "</p>" +
            '<div class="week-span-track" data-week-spans></div>' +
          "</div>" +
          '<div class="form-field"><span>' + esc(tr("week.sheet.blockName", "这一段叫什么")) + '</span>' +
            '<input data-week-block-title type="text" maxlength="30">' +
            '<div class="block-tools" style="margin-top:8px"><button type="button" class="ghost" data-week-add-block></button></div>' +
          "</div>" +
          '<div class="week-block-list" data-week-blocks></div>' +
          '<div class="form-field"><span>' + esc(tr("week.sheet.deadline", "截止时间（可选）")) + "</span>" +
            '<input data-week-deadline type="date"></div>' +
          '<p class="hint">' + esc(tr("week.sheet.noLoop", "长任务不能同时设成「循环」。循环仍是每天重复出现的那一种。")) + "</p>" +
          '<p class="form-error hidden" data-week-error></p>' +
        "</form>" +
        '<div class="task-add-actions" data-week-actions></div>' +
      "</div>";
    phone.appendChild(sheet);
    sheet.addEventListener("click", function (event) {
      if (event.target === sheet) closeSheet();
    });
    sheet.querySelector("[data-week-close]").onclick = closeSheet;
    sheet.querySelector("[data-week-form]").onsubmit = function (event) {
      event.preventDefault();
      commitDraft();
    };
    sheet.querySelector("[data-week-prev]").onclick = function () { shiftView(-1); };
    sheet.querySelector("[data-week-next]").onclick = function () { shiftView(1); };
    sheet.querySelector("[data-week-add-block]").onclick = function () { addDraftBlock(); };
    sheet.querySelectorAll("[data-week-scene]").forEach(function (button) {
      button.onclick = function () { setScenario(button.getAttribute("data-week-scene")); };
    });
    return sheet;
  }

  function setScenario(value) {
    if (!draft) return;
    draft.scenario = value === "work" ? "work" : "life";
    if (draft.scenario !== "work") draft.project = "";
    var hidden = sheet.querySelector("[data-week-scenario]");
    if (hidden) hidden.value = draft.scenario;
    sheet.querySelectorAll("[data-week-scene]").forEach(function (button) {
      var on = button.getAttribute("data-week-scene") === draft.scenario;
      button.classList.toggle("active", on);
      button.setAttribute("aria-checked", String(on));
    });
    var wrap = sheet.querySelector("[data-week-project-wrap]");
    if (wrap) wrap.classList.toggle("hidden", draft.scenario !== "work");
    if (sheet) {
      sheet.classList.toggle("is-work", draft.scenario === "work");
      sheet.classList.toggle("is-life", draft.scenario !== "work");
    }
  }

  function shiftView(delta) {
    if (!draft) return;
    draft.weekStart = shiftKey(draft.weekStart || todayKey(), delta);
    paintSheet();
  }

  function selectDay(day) {
    if (!draft) return;
    if (movingId) {
      if (!selection.start || (selection.start && selection.end && selection.start !== selection.end)) {
        selection = { start: day, end: day };
      } else {
        selection.end = day;
        var start = selection.start <= selection.end ? selection.start : selection.end;
        var end = selection.start <= selection.end ? selection.end : selection.start;
        draft.blocks = draft.blocks.map(function (block) {
          if (block.id !== movingId) return block;
          var checks = {};
          daysIn(start, end).forEach(function (d) { checks[d] = Boolean(block.checks[d]); });
          return normalizeBlock({ id: block.id, title: block.title, startDay: start, endDay: end, checks: checks });
        });
        movingId = "";
        selection = { start: start, end: end };
        notice = "";
      }
      paintSheet();
      return;
    }
    if (!selection.start || (selection.start && selection.end && selection.start !== selection.end)) {
      selection = { start: day, end: day };
    } else if (selection.start === day && selection.end === day) {
      selection = { start: day, end: day };
    } else {
      selection.end = day;
    }
    paintSheet();
  }

  function selectedRange() {
    if (!selection.start) return null;
    var start = selection.start;
    var end = selection.end || selection.start;
    if (end < start) { var tmp = start; start = end; end = tmp; }
    return { start: start, end: end };
  }

  function addDraftBlock() {
    if (!draft) return;
    var range = selectedRange();
    if (!range) {
      notice = tr("week.sheet.hint", "先点一天，再点另一天，就能圈住跨几天的一段。窗口可以按天往后滑，一段也可以跨过周末。");
      paintSheet();
      return;
    }
    var input = sheet.querySelector("[data-week-block-title]");
    var title = input ? input.value.trim().slice(0, 30) : "";
    if (!title) title = rangeLabel(range.start, range.end);
    draft.blocks.push(normalizeBlock({
      id: uid("wb_"),
      title: title,
      startDay: range.start,
      endDay: range.end,
      checks: emptyChecks(range.start, range.end)
    }));
    draft.blocks.sort(function (a, b) { return a.startDay < b.startDay ? -1 : 1; });
    if (input) input.value = "";
    selection = { start: "", end: "" };
    notice = "";
    paintSheet();
  }

  function bindStripSwipe(host, onShift) {
    if (!host || !onShift) return;
    var start = null;
    host.onpointerdown = function (event) {
      if (event.isPrimary !== false) start = { x: event.clientX, y: event.clientY };
    };
    host.onpointerup = function (event) {
      if (!start) return;
      var dx = event.clientX - start.x, dy = event.clientY - start.y;
      start = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        var steps = Math.max(1, Math.min(7, Math.round(Math.abs(dx) / 48)));
        onShift(dx < 0 ? steps : -steps);
      }
    };
    host.onpointercancel = function () { start = null; };
  }

  function spanLabel(task, block) {
    var taskTitle = String(task && task.title || "").trim();
    var blockTitle = String(block && block.title || "").trim();
    if (taskTitle && blockTitle && blockTitle !== taskTitle) return taskTitle + " · " + blockTitle;
    return taskTitle || blockTitle;
  }

  function clipSpan(block, windowStart, windowEnd) {
    var start = block.startDay < windowStart ? windowStart : block.startDay;
    var end = block.endDay > windowEnd ? windowEnd : block.endDay;
    if (end < windowStart || start > windowEnd) return null;
    return {
      from: daysBetween(windowStart, start) + 1,
      to: daysBetween(windowStart, end) + 2
    };
  }

  function spanRowHtml(block, windowStart, windowEnd, today, opts) {
    opts = opts || {};
    var clip = clipSpan(block, windowStart, windowEnd);
    if (!clip) return "";
    var scene = opts.scenario === "work" ? "work" : "life";
    var cls = isBlockDone(block) ? "is-done" : "";
    if (today >= block.startDay && today <= block.endDay && !(block.checks && block.checks[today])) cls = "is-now";
    var rowCls = "week-span-row is-" + scene + (opts.other ? " is-other" : "");
    var title = opts.label || block.title;
    return '<div class="' + rowCls + '"' + (opts.other ? ' aria-hidden="true"' : "") + '><b class="' + cls + '" style="--from:' + clip.from + ";--to:" + clip.to + '">' + esc(title) + "</b></div>";
  }

  function foreignSpans(windowStart, excludeId) {
    var windowEnd = shiftKey(windowStart, 6);
    var rows = [];
    list().forEach(function (raw) {
      var task = normalizeTask(raw);
      if (excludeId && task.id === excludeId) return;
      (task.blocks || []).forEach(function (block) {
        if (block.endDay < windowStart || block.startDay > windowEnd) return;
        rows.push({ task: task, block: block });
      });
    });
    rows.sort(function (a, b) {
      if (a.block.startDay !== b.block.startDay) return a.block.startDay < b.block.startDay ? -1 : 1;
      if (a.task.title !== b.task.title) return a.task.title < b.task.title ? -1 : 1;
      return a.block.id < b.block.id ? -1 : 1;
    });
    return rows;
  }

  function occupiedDays(windowStart, excludeId) {
    var set = {};
    var windowEnd = shiftKey(windowStart, 6);
    foreignSpans(windowStart, excludeId).forEach(function (row) {
      var start = row.block.startDay < windowStart ? windowStart : row.block.startDay;
      var end = row.block.endDay > windowEnd ? windowEnd : row.block.endDay;
      daysIn(start, end).forEach(function (day) { set[day] = true; });
    });
    return set;
  }

  function paintStrip(host, weekStart, opts) {
    opts = opts || {};
    var today = todayKey();
    var range = opts.range;
    var task = opts.task;
    if (!host) return;
    host.classList.toggle("is-work", !!(task && task.scenario === "work"));
    host.classList.toggle("is-life", !!(task && task.scenario !== "work"));
    var occupied = opts.showOthers ? occupiedDays(weekStart, opts.excludeId || "") : {};
    host.innerHTML = weekDays(weekStart).map(function (day) {
      var classes = [];
      if (day === today) classes.push("is-today");
      if (range && day >= range.start && day <= range.end) {
        classes.push("is-span");
        if (day === range.start || day === range.end) classes.push("is-selected");
      }
      if (task) {
        var found = blocksOn(task, day);
        if (found.length && found.every(function (block) { return block.checks[day]; })) classes.push("is-done");
        if (found.length && day === today && found.some(function (block) { return !block.checks[day]; })) classes.push("is-current");
        if (found.length && !range) classes.push("is-span");
      }
      if (occupied[day]) classes.push("is-occupied");
      return '<button type="button" data-week-day="' + day + '" class="' + classes.join(" ") + '"><span>' +
        WEEKDAYS[weekdayIndex(day)] + "</span><strong>" + Number(day.slice(-2)) + "</strong></button>";
    }).join("");
    host.querySelectorAll("[data-week-day]").forEach(function (button) {
      button.onclick = function () {
        if (opts.onDay) opts.onDay(button.getAttribute("data-week-day"));
      };
    });
    if (opts.onShift) bindStripSwipe(host, opts.onShift);
  }

  function paintSpans(host, task, today, windowStart, opts) {
    if (!host) return;
    opts = opts || {};
    windowStart = windowStart || (task && task.weekStart) || todayKey();
    var windowEnd = shiftKey(windowStart, 6);
    var html = "";
    if (opts.showOthers) {
      html += foreignSpans(windowStart, opts.excludeId || "").map(function (row) {
        return spanRowHtml(row.block, windowStart, windowEnd, today, {
          scenario: row.task.scenario,
          other: true,
          label: spanLabel(row.task, row.block)
        });
      }).join("");
    }
    if (task && task.blocks && task.blocks.length) {
      host.classList.toggle("is-work", task.scenario === "work");
      host.classList.toggle("is-life", task.scenario !== "work");
      html += task.blocks.map(function (block) {
        return spanRowHtml(block, windowStart, windowEnd, today, { scenario: task.scenario });
      }).join("");
    } else {
      host.classList.remove("is-work", "is-life");
    }
    host.innerHTML = html;
  }

  function blockMetaText(block, today) {
    var parts = [rangeLabel(block.startDay, block.endDay)];
    var total = blockLen(block);
    var doneDays = daysIn(block.startDay, block.endDay).filter(function (day) { return block.checks[day]; }).length;
    if (isBlockDone(block)) parts.push(tr("week.block.done", "已完成"));
    else if (today >= block.startDay && today <= block.endDay) {
      if (block.checks[today]) parts.push(tr("week.block.dayOf", "第 {n}/{total} 天").replace("{n}", String(blockDayIndex(block, today))).replace("{total}", String(total)));
      else if (doneDays) parts.push(tr("week.block.todayLeft", "已勾 {done} 天，今天还没勾").replace("{done}", String(doneDays)));
      else parts.push(tr("week.block.dayOf", "第 {n}/{total} 天").replace("{n}", String(blockDayIndex(block, today))).replace("{total}", String(total)), tr("week.block.continue", "今天继续"));
    }
    return parts.join(" · ");
  }

  function paintSheet() {
    if (!sheet || !draft) return;
    var editing = Boolean(draft.id && findById(draft.id));
    var today = todayKey();
    sheet.querySelector("[data-week-sheet-title]").textContent = editing
      ? tr("week.sheet.edit", "调整长任务")
      : tr("week.sheet.create", "新建长任务");
    var titleInput = sheet.querySelector("[data-week-title]");
    if (titleInput && titleInput !== document.activeElement) {
      titleInput.value = draft.title;
      titleInput.placeholder = tr("week.sheet.titlePh", "例如：准备 12 月 5 日的家庭聚餐");
    }
    var blockInput = sheet.querySelector("[data-week-block-title]");
    if (blockInput) blockInput.placeholder = tr("week.sheet.blockPh", "例如：采购食材与餐具");
    sheet.querySelector("[data-week-range]").textContent = fmtRange(draft.weekStart);
    setScenario(draft.scenario);
    var projectInput = sheet.querySelector("[data-week-project]");
    if (projectInput && projectInput !== document.activeElement) projectInput.value = draft.project || "";
    var deadline = sheet.querySelector("[data-week-deadline]");
    if (deadline && deadline !== document.activeElement) deadline.value = draft.deadline ? String(draft.deadline).slice(0, 10) : "";
    var range = selectedRange();
    var excludeId = editing ? draft.id : "";
    paintStrip(sheet.querySelector("[data-week-days]"), draft.weekStart, {
      range: range,
      task: draft,
      onDay: selectDay,
      onShift: shiftView,
      showOthers: true,
      excludeId: excludeId
    });
    paintSpans(sheet.querySelector("[data-week-spans]"), draft, today, draft.weekStart, {
      showOthers: true,
      excludeId: excludeId
    });
    var addBtn = sheet.querySelector("[data-week-add-block]");
    var label = range ? rangeLabel(range.start, range.end) : tr("week.sheet.hint", "先点一天");
    addBtn.textContent = tr("week.sheet.addBlock", "加上 {range}").replace("{range}", range ? rangeLabel(range.start, range.end) : "所选的几天");
    var listEl = sheet.querySelector("[data-week-blocks]");
    listEl.innerHTML = draft.blocks.map(function (block) {
      var cls = "week-block";
      if (isBlockDone(block)) cls += " is-done";
      else if (today >= block.startDay && today <= block.endDay) cls += " is-current";
      return '<div class="' + cls + '" data-block-id="' + esc(block.id) + '">' +
        '<div class="week-block-title"></div><div class="week-block-meta"></div>' +
        '<div class="week-block-tools">' +
          '<button type="button" data-reschedule="' + esc(block.id) + '">' + esc(tr("week.reschedule", "改到哪几天")) + "</button>" +
          '<button type="button" class="danger" data-delete-block="' + esc(block.id) + '">' + esc(tr("week.deleteBlock", "删除这段")) + "</button>" +
        "</div></div>";
    }).join("");
    listEl.querySelectorAll(".week-block").forEach(function (node) {
      var block = draft.blocks.filter(function (item) { return item.id === node.getAttribute("data-block-id"); })[0];
      if (!block) return;
      node.querySelector(".week-block-title").textContent = block.title;
      node.querySelector(".week-block-meta").textContent = blockMetaText(block, today);
    });
    listEl.querySelectorAll("[data-reschedule]").forEach(function (button) {
      button.onclick = function () {
        var id = button.getAttribute("data-reschedule");
        var block = draft.blocks.filter(function (item) { return item.id === id; })[0];
        movingId = id;
        selection = block ? { start: block.startDay, end: block.endDay } : { start: "", end: "" };
        notice = tr("week.sheet.hint", "先点一天，再点另一天，就能圈住跨几天的一段。窗口可以按天往后滑，一段也可以跨过周末。");
        paintSheet();
      };
    });
    listEl.querySelectorAll("[data-delete-block]").forEach(function (button) {
      button.onclick = function () {
        var id = button.getAttribute("data-delete-block");
        draft.blocks = draft.blocks.filter(function (item) { return item.id !== id; });
        if (movingId === id) movingId = "";
        paintSheet();
      };
    });
    var err = sheet.querySelector("[data-week-error]");
    err.textContent = notice || "";
    err.classList.toggle("hidden", !notice);
    var actions = sheet.querySelector("[data-week-actions]");
    if (editing) {
      actions.className = "task-add-actions";
      actions.innerHTML =
        '<button class="sheet-submit" type="button" data-week-cancel>' + esc(tr("week.sheet.cancel", "取消")) + "</button>" +
        '<button class="sheet-submit primary" type="button" data-week-save>' + esc(tr("week.sheet.save", "保存调整")) + "</button>" +
        '<button class="sheet-submit danger" type="button" data-week-delete style="grid-column:1/-1">' + esc(tr("week.sheet.delete", "删除这个长任务")) + "</button>";
    } else {
      actions.className = "task-add-actions is-single";
      actions.innerHTML = '<button class="sheet-submit primary" type="button" data-week-save>' + esc(tr("week.sheet.submit", "排进日程")) + "</button>";
    }
    var saveBtn = actions.querySelector("[data-week-save]");
    if (saveBtn) saveBtn.onclick = commitDraft;
    var cancelBtn = actions.querySelector("[data-week-cancel]");
    if (cancelBtn) cancelBtn.onclick = closeSheet;
    var deleteBtn = actions.querySelector("[data-week-delete]");
    if (deleteBtn) deleteBtn.onclick = function () {
      if (draft && draft.id) { removeTask(draft.id); closeSheet(); listSignature = ""; save(); goTodo(); }
    };
  }

  function readDraftFields() {
    if (!sheet || !draft) return;
    var title = sheet.querySelector("[data-week-title]");
    var project = sheet.querySelector("[data-week-project]");
    var deadline = sheet.querySelector("[data-week-deadline]");
    draft.title = title ? title.value.trim() : draft.title;
    draft.project = project ? project.value.trim() : draft.project;
    draft.deadline = deadline && deadline.value ? deadline.value : "";
  }

  function commitDraft() {
    if (!draft) return;
    readDraftFields();
    if (!draft.title) {
      notice = tr("week.sheet.needTitle", "先写下要花几天完成的事");
      paintSheet();
      sheet.querySelector("[data-week-title]").focus();
      return;
    }
    if (!draft.blocks.length) {
      notice = tr("week.sheet.needBlock", "至少加上一段安排，才能排进日程");
      paintSheet();
      return;
    }
    var saved = replaceTask(draft);
    closeSheet();
    listSignature = "";
    save();
    goTodo();
    openDetail(saved.id);
  }

  function closeSheet() {
    if (sheet) sheet.classList.add("hidden");
    draft = null;
    movingId = "";
    notice = "";
    selection = { start: "", end: "" };
  }

  function openCreate(preset) {
    if (typeof window.requireAccount === "function" && !window.requireAccount()) return;
    goTodo();
    ensureSheet();
    draft = normalizeTask({
      title: (preset && preset.title) || "",
      scenario: "life",
      weekStart: todayKey(),
      blocks: []
    });
    delete draft._isNew;
    draft.id = uid("week_");
    // mark as new by not existing in the list yet
    selection = { start: "", end: "" };
    movingId = "";
    notice = "";
    sheet.classList.remove("hidden");
    paintSheet();
    var title = sheet.querySelector("[data-week-title]");
    if (title) title.focus();
  }

  function openEdit(id) {
    var task = findById(id);
    if (!task) return;
    ensureSheet();
    draft = normalizeTask(task);
    draft.weekStart = defaultWindowStart(draft);
    selection = { start: "", end: "" };
    movingId = "";
    notice = "";
    sheet.classList.remove("hidden");
    paintSheet();
  }

  /* ---------- detail screen ---------- */
  var detailId = "";
  var detailViewStart = "";

  function goTodo() {
    if (typeof window.showScreen === "function") window.showScreen("todo");
    if (B.workspace && typeof B.workspace.navigate === "function") B.workspace.navigate("manage", "todo");
  }

  function openDetail(id) {
    var task = findById(id);
    if (!task) return;
    task = normalizeTask(task);
    if (detailId !== id || !detailViewStart) detailViewStart = defaultWindowStart(task);
    detailId = id;
    if (typeof window.showScreen === "function") window.showScreen("weekPlan");
    renderDetail();
  }

  function shiftDetailView(delta) {
    if (!detailViewStart) detailViewStart = todayKey();
    detailViewStart = shiftKey(detailViewStart, delta);
    renderDetail();
  }

  function renderDetail() {
    var host = document.getElementById("weekPlanBody");
    var screen = document.getElementById("weekPlanScreen");
    if (!host || !screen) return;
    var task = detailId ? findById(detailId) : null;
    if (!task) { goTodo(); return; }
    task = normalizeTask(task);
    var today = todayKey();
    var stat = progress(task);
    var scenario = task.scenario === "work" ? tr("week.work", "工作") : tr("week.life", "生活");
    var latest = latestText(task);
    var cur = currentBlock(task, today);
    var scene = task.scenario === "work" ? "work" : "life";
    if (!detailViewStart) detailViewStart = defaultWindowStart(task);
    var viewStart = detailViewStart;
    screen.classList.add("week-plan-screen");
    host.className = "week-plan-body is-" + scene;
    host.innerHTML =
      '<div class="work-head is-back"><button class="back" type="button" data-week-back aria-label="' + esc(tr("week.back", "返回")) + '">‹</button>' +
        '<div><div class="eyebrow">LONG TASK</div><h1>' + esc(tr("week.detail", "安排")) + "</h1></div></div>" +
      '<div class="week-plan-scroll">' +
        '<h2 class="week-plan-title"></h2>' +
        '<p class="hint" data-week-detail-meta></p>' +
        '<div class="week-caption"><span>' + esc(tr("week.sheet.caption", "日期条 · 可按天滑动")) + '</span><strong>' + esc(fmtRange(viewStart)) + "</strong></div>" +
        '<div class="week-nav">' +
          '<button type="button" data-detail-prev aria-label="' + esc(tr("week.prev", "前一天")) + '">‹</button>' +
          '<div class="week-days" data-detail-days></div>' +
          '<button type="button" data-detail-next aria-label="' + esc(tr("week.next", "后一天")) + '">›</button>' +
        "</div>" +
        '<div class="week-span-track" data-detail-spans></div>' +
        '<div class="week-block-list" data-detail-blocks></div>' +
        '<p class="note-inline">' + esc(tr("week.note", "勾选按天算：跨两天的一段要在这两天各勾一次。同一天若有几段，每段都要勾。整件长任务在全部安排日都勾完后，才算完成。")) + "</p>" +
      "</div>" +
      '<div class="week-plan-foot">' +
        '<button class="sheet-submit" type="button" data-week-adjust>' + esc(tr("week.adjust", "调整安排")) + "</button>" +
        '<button class="sheet-submit primary" type="button" data-week-todo>' + esc(tr("week.backTodo", "回到待办")) + "</button>" +
      "</div>";
    host.querySelector(".week-plan-title").textContent = task.title;
    host.querySelector("[data-week-detail-meta]").textContent =
      tr("week.detail.progress", "{scenario} · {done}/{total} 天已勾")
        .replace("{scenario}", scenario)
        .replace("{done}", String(stat.done))
        .replace("{total}", String(stat.total)) + (latest ? " · " + latest : "");
    paintStrip(host.querySelector("[data-detail-days]"), viewStart, { task: task, onShift: shiftDetailView });
    paintSpans(host.querySelector("[data-detail-spans]"), task, today, viewStart);
    var listEl = host.querySelector("[data-detail-blocks]");
    listEl.innerHTML = task.blocks.map(function (block) {
      var cls = "week-block is-" + scene;
      var extra = "";
      if (isBlockDone(block)) cls += " is-done";
      if (today >= block.startDay && today <= block.endDay) {
        cls += " is-current";
        extra = '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><div class="week-block-title"></div><span class="week-badge">' +
          esc(tr("week.todaySlice", "今天这一段")) + "</span></div>";
      } else {
        extra = '<div class="week-block-title"></div>';
      }
      var tools = "";
      if (today >= block.startDay && today <= block.endDay) {
        tools = '<div class="week-block-tools"><button type="button" class="ghost" data-toggle-today="' + esc(block.id) + '">' +
          esc(block.checks[today] ? tr("week.uncheckToday", "取消今天的勾选") : tr("week.checkToday", "勾掉今天")) +
          "</button></div>";
      }
      return '<div class="' + cls + '" data-block-id="' + esc(block.id) + '">' + extra +
        '<div class="week-block-meta"></div>' + tools + "</div>";
    }).join("");
    listEl.querySelectorAll(".week-block").forEach(function (node) {
      var block = task.blocks.filter(function (item) { return item.id === node.getAttribute("data-block-id"); })[0];
      if (!block) return;
      node.querySelector(".week-block-title").textContent = block.title;
      var meta = blockMetaText(block, today);
      if (cur && cur.block.id === block.id && today >= block.startDay && today <= block.endDay) {
        if (!block.checks[today] && daysIn(block.startDay, block.endDay).some(function (d) { return d < today && block.checks[d]; })) {
          meta = rangeLabel(block.startDay, block.endDay) + " · 已勾" + weekdayName(daysIn(block.startDay, block.endDay).filter(function (d) { return block.checks[d]; })[0] || "").replace(/^周/, "") + "，今天还没勾";
        }
      }
      node.querySelector(".week-block-meta").textContent = meta;
    });
    listEl.querySelectorAll("[data-toggle-today]").forEach(function (button) {
      button.onclick = function () { toggleCheck(task.id, button.getAttribute("data-toggle-today"), today); };
    });
    host.querySelector("[data-week-back]").onclick = goTodo;
    host.querySelector("[data-week-todo]").onclick = goTodo;
    host.querySelector("[data-week-adjust]").onclick = function () { openEdit(task.id); };
    host.querySelector("[data-detail-prev]").onclick = function () { shiftDetailView(-1); };
    host.querySelector("[data-detail-next]").onclick = function () { shiftDetailView(1); };
  }

  function bindChrome() {
    var head = document.querySelector("#todoScreen .work-head");
    if (head && !document.getElementById("newWeekTask")) {
      var actions = head.querySelector(".head-actions");
      if (!actions) {
        actions = document.createElement("div");
        actions.className = "head-actions";
        Array.prototype.slice.call(head.querySelectorAll(":scope > .add")).forEach(function (btn) { actions.appendChild(btn); });
        head.appendChild(actions);
      }
      var done = document.getElementById("openDoneFromTodo");
      var neu = document.getElementById("newTodo");
      if (done) done.classList.add("is-quiet");
      if (neu) neu.classList.add("is-quiet");
      var button = document.createElement("button");
      button.type = "button";
      button.className = "add";
      button.id = "newWeekTask";
      button.textContent = tr("week.entry", "新建长任务");
      actions.appendChild(button);
    }
    var entry = document.getElementById("newWeekTask");
    if (entry) {
      entry.textContent = tr("week.entry", "新建长任务");
      entry.onclick = function () { openCreate(); };
    }
    var empty = document.getElementById("todoEmptyState");
    if (empty) {
      empty.classList.add("is-week");
      if (!empty.querySelector(".todo-empty-mark")) {
        var mark = document.createElement("div");
        mark.className = "todo-empty-mark";
        mark.textContent = "长";
        empty.insertBefore(mark, empty.firstChild);
      }
      if (!empty.querySelector(".todo-empty-week")) {
        var weekBtn = document.createElement("button");
        weekBtn.type = "button";
        weekBtn.className = "todo-empty-week";
        weekBtn.id = "todoEmptyWeekAdd";
        weekBtn.textContent = tr("week.entry", "新建长任务");
        empty.appendChild(weekBtn);
      }
      var emptyBtn = document.getElementById("todoEmptyWeekAdd");
      if (emptyBtn) {
        emptyBtn.textContent = tr("week.entry", "新建长任务");
        emptyBtn.onclick = function () { openCreate(); };
      }
      refreshEmpty();
    }
  }

  function init() {
    if (!Array.isArray(window.weekTasks)) window.weekTasks = [];
    window.weekTasks = window.weekTasks.map(normalizeTask);
    bindChrome();
    ensureSheet();
    renderList();
    if (window.__weekTasksAdopted && typeof window.persistAppState === "function") {
      window.__weekTasksAdopted = false;
      window.persistAppState();
    }
    if (window.UpLoopI18n && window.UpLoopI18n.onChange) {
      window.UpLoopI18n.onChange(function () {
        listSignature = "";
        bindChrome();
        var btn = document.getElementById("newWeekTask");
        if (btn) btn.textContent = tr("week.entry", "新建长任务");
        var emptyBtn = document.getElementById("todoEmptyWeekAdd");
        if (emptyBtn) emptyBtn.textContent = tr("week.entry", "新建长任务");
        renderList();
        if (draft) paintSheet();
        if (detailId && !document.getElementById("weekPlanScreen").classList.contains("hidden")) renderDetail();
      });
    }
  }

  B.weekPlan = {
    render: renderList,
    renderList: renderList,
    renderParents: renderParents,
    syncDayRows: syncDayRows,
    open: openCreate,
    openCreate: openCreate,
    openEdit: openEdit,
    openDetail: openDetail,
    hydrate: function (items) {
      window.weekTasks = (Array.isArray(items) ? items : []).map(normalizeTask);
      listSignature = "";
      dayRowSignature = "";
      renderList();
    },
    serialize: function () {
      return list().map(function (task) {
        var item = normalizeTask(task);
        return {
          id: item.id,
          title: item.title,
          scenario: item.scenario,
          project: item.project || undefined,
          weekStart: item.weekStart,
          deadline: item.deadline || undefined,
          createdAt: item.createdAt,
          blocks: item.blocks.map(function (block) {
            return { id: block.id, title: block.title, startDay: block.startDay, endDay: block.endDay, checks: Object.assign({}, block.checks) };
          })
        };
      });
    },
    counts: counts,
    toggleCheck: toggleCheck
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
