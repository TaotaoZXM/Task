/* 排期引擎：移动、拉伸、拆段、前置约束、冲突处理、缩放、占用打包。
   Finish-to-Start，日粒度：后置的开始日需 ≥ 前置结束日的下一天。
   无关联任务允许同一天重叠，不视为冲突。 */
(function (global) {
  "use strict";

  var S = global.UploopSchedule;
  var ZOOM = {
    day: { px: 64, label: "日" },
    week: { px: 40, label: "周" },
    month: { px: 18, label: "月" }
  };

  function longSpan(task) {
    var start = "", end = "";
    (task.blocks || []).forEach(function (block) {
      if (!start || block.startDay < start) start = block.startDay;
      if (!end || block.endDay > end) end = block.endDay;
    });
    return { start: start, end: end };
  }

  function itemSpan(kind, item, occurrenceDay) {
    if (kind === "long") return longSpan(item);
    if (kind === "repeat") {
      var day = occurrenceDay || null;
      return { start: day, end: day };
    }
    if (!item.scheduledOn) return { start: "", end: "" };
    return { start: item.scheduledOn, end: item.scheduledOn };
  }

  function endOf(state, id) {
    var found = S.find(state, id);
    if (!found) return "";
    if (found.kind === "repeat") {
      var day = found.occurrenceDay;
      return day || "";
    }
    var span = itemSpan(found.kind, found.item, found.occurrenceDay);
    return span.end || "";
  }

  function startOf(state, id) {
    var found = S.find(state, id);
    if (!found) return "";
    var span = itemSpan(found.kind, found.item, found.occurrenceDay);
    return span.start || "";
  }

  function dependsOf(found) {
    if (!found || !found.item) return [];
    return Array.isArray(found.item.dependsOn) ? found.item.dependsOn.slice() : [];
  }

  function predEnd(state, id) {
    var found = S.find(state, id);
    var deps = dependsOf(found);
    var latest = "";
    deps.forEach(function (pid) {
      var end = endOf(state, pid);
      if (end && (!latest || end > latest)) latest = end;
    });
    return latest;
  }

  function earliestStart(state, id) {
    var end = predEnd(state, id);
    return end ? S.addDays(end, 1) : "";
  }

  function slackDays(state, id) {
    var start = startOf(state, id);
    var early = earliestStart(state, id);
    if (!start || !early) return null;
    return S.diffDays(early, start);
  }

  function isViolation(state, id) {
    var slack = slackDays(state, id);
    return slack !== null && slack < 0;
  }

  function allIds(state) {
    var ids = state.longs.map(function (t) { return t.id; })
      .concat(state.shorts.map(function (t) { return t.id; }));
    return ids;
  }

  function successorsOf(state, id) {
    var out = [];
    state.longs.forEach(function (task) {
      if ((task.dependsOn || []).indexOf(id) !== -1) out.push(task.id);
    });
    state.shorts.forEach(function (task) {
      if ((task.dependsOn || []).indexOf(id) !== -1) out.push(task.id);
    });
    return out;
  }

  function chainOf(state, id) {
    var seen = {};
    var nodes = [];
    function walkUp(cur) {
      if (seen["u" + cur]) return;
      seen["u" + cur] = true;
      var found = S.find(state, cur);
      dependsOf(found).forEach(walkUp);
      nodes.push(cur);
    }
    function walkDown(cur) {
      if (seen["d" + cur]) return;
      seen["d" + cur] = true;
      if (nodes.indexOf(cur) === -1) nodes.push(cur);
      successorsOf(state, cur).forEach(walkDown);
    }
    walkUp(id);
    walkDown(id);
    return nodes;
  }

  function violations(state) {
    return allIds(state).filter(function (id) { return isViolation(state, id); });
  }

  function shiftChecks(checks, delta) {
    var next = {};
    Object.keys(checks || {}).forEach(function (day) {
      next[S.addDays(day, delta)] = checks[day];
    });
    return next;
  }

  function shiftLong(task, delta) {
    task.blocks.forEach(function (block) {
      block.startDay = S.addDays(block.startDay, delta);
      block.endDay = S.addDays(block.endDay, delta);
      block.checks = shiftChecks(block.checks, delta);
    });
  }

  function setShortDay(item, day) {
    item.scheduledOn = day || null;
  }

  function moveBy(state, id, delta, resolve) {
    if (!delta) return { ok: true, violations: violations(state) };
    var found = S.find(state, id);
    if (!found) return { ok: false, reason: "missing" };
    if (found.kind === "short") {
      if (!found.item.scheduledOn) return { ok: false, reason: "unscheduled" };
      setShortDay(found.item, S.addDays(found.item.scheduledOn, delta));
    } else if (found.kind === "long") {
      shiftLong(found.item, delta);
    } else {
      return { ok: false, reason: "repeat-fixed" };
    }
    applyResolve(state, id, resolve || "ignore");
    return { ok: true, violations: violations(state) };
  }

  function moveTo(state, id, newStart, resolve) {
    var start = startOf(state, id);
    if (!start || !newStart) return { ok: false, reason: "no-start" };
    return moveBy(state, id, S.diffDays(start, newStart), resolve);
  }

  function resizeBlock(state, longId, blockId, edge, newDay, resolve) {
    var found = S.find(state, longId);
    if (!found || found.kind !== "long") return { ok: false, reason: "not-long" };
    var block = found.item.blocks.filter(function (b) { return b.id === blockId; })[0];
    if (!block) return { ok: false, reason: "no-block" };
    if (edge === "start") {
      if (newDay > block.endDay) newDay = block.endDay;
      block.startDay = newDay;
    } else {
      if (newDay < block.startDay) newDay = block.startDay;
      block.endDay = newDay;
    }
    var checks = {};
    S.daysIn(block.startDay, block.endDay).forEach(function (day) {
      checks[day] = Boolean(block.checks[day]);
    });
    block.checks = checks;
    applyResolve(state, longId, resolve || "ignore");
    return { ok: true, violations: violations(state) };
  }

  function splitBlock(state, longId, blockId, atDay) {
    var found = S.find(state, longId);
    if (!found || found.kind !== "long") return { ok: false };
    var blocks = found.item.blocks;
    var index = -1, i;
    for (i = 0; i < blocks.length; i++) if (blocks[i].id === blockId) index = i;
    if (index < 0) return { ok: false };
    var block = blocks[index];
    if (atDay <= block.startDay || atDay > block.endDay) return { ok: false, reason: "edge" };
    var leftEnd = S.addDays(atDay, -1);
    var leftChecks = {}, rightChecks = {};
    S.daysIn(block.startDay, leftEnd).forEach(function (day) { leftChecks[day] = Boolean(block.checks[day]); });
    S.daysIn(atDay, block.endDay).forEach(function (day) { rightChecks[day] = Boolean(block.checks[day]); });
    var right = {
      id: block.id + "_split_" + atDay,
      title: "续：" + block.title.replace(/^续：/, ""),
      startDay: atDay,
      endDay: block.endDay,
      checks: rightChecks
    };
    block.endDay = leftEnd;
    block.checks = leftChecks;
    blocks.splice(index + 1, 0, right);
    return { ok: true, newBlockId: right.id };
  }

  function scheduleShort(state, id, day, resolve) {
    var found = S.find(state, id);
    if (!found || found.kind !== "short") return { ok: false };
    setShortDay(found.item, day || null);
    if (day) applyResolve(state, id, resolve || "ignore");
    return { ok: true, violations: violations(state) };
  }

  function unscheduleShort(state, id) {
    return scheduleShort(state, id, null, "ignore");
  }

  function wouldViolate(state, id, newStart) {
    var clone = S.deepClone(state);
    var result = (S.find(clone, id) && S.find(clone, id).kind === "short" && !S.find(state, id).item.scheduledOn)
      ? scheduleShort(clone, id, newStart, "ignore")
      : moveTo(clone, id, newStart, "ignore");
    return isViolation(clone, id);
  }

  function pushFrom(state, id) {
    var queue = [id];
    var seen = {};
    while (queue.length) {
      var cur = queue.shift();
      if (seen[cur]) continue;
      seen[cur] = true;
      successorsOf(state, cur).forEach(function (sid) {
        var early = earliestStart(state, sid);
        var start = startOf(state, sid);
        if (early && start && start < early) moveTo(state, sid, early, "ignore");
        else if (early && !start) {
          /* unscheduled successor stays in the pool */
        }
        queue.push(sid);
      });
    }
  }

  function snapToPred(state, id) {
    var early = earliestStart(state, id);
    if (!early) return;
    var start = startOf(state, id);
    if (!start) {
      var found = S.find(state, id);
      if (found && found.kind === "short") setShortDay(found.item, early);
      return;
    }
    if (start < early) moveTo(state, id, early, "ignore");
  }

  function applyResolve(state, id, resolve) {
    if (resolve === "snap") snapToPred(state, id);
    if (resolve === "push") {
      if (isViolation(state, id)) snapToPred(state, id);
      pushFrom(state, id);
    }
    /* ignore: leave dates, keep violation visible */
  }

  function addDep(state, predId, succId) {
    if (predId === succId) return { ok: false, reason: "self" };
    var succ = S.find(state, succId);
    if (!succ || succ.kind === "repeat") return { ok: false, reason: "target" };
    var pred = S.find(state, predId);
    if (!pred || pred.kind === "repeat") return { ok: false, reason: "source" };
    if (chainOf(state, predId).indexOf(succId) !== -1 && dependsOf(pred).indexOf(succId) !== -1) {
      return { ok: false, reason: "cycle" };
    }
    /* cycle: succ already ancestor of pred */
    if (chainAncestors(state, predId).indexOf(succId) !== -1) return { ok: false, reason: "cycle" };
    var deps = succ.item.dependsOn || (succ.item.dependsOn = []);
    if (deps.indexOf(predId) === -1) deps.push(predId);
    return { ok: true, violated: isViolation(state, succId) };
  }

  function chainAncestors(state, id) {
    var out = [], seen = {};
    function walk(cur) {
      var found = S.find(state, cur);
      dependsOf(found).forEach(function (pid) {
        if (seen[pid]) return;
        seen[pid] = true;
        out.push(pid);
        walk(pid);
      });
    }
    walk(id);
    return out;
  }

  function removeDep(state, predId, succId) {
    var succ = S.find(state, succId);
    if (!succ || !succ.item.dependsOn) return { ok: false };
    succ.item.dependsOn = succ.item.dependsOn.filter(function (id) { return id !== predId; });
    return { ok: true };
  }

  function setAnchor(state, shortId, longId, blockId) {
    var found = S.find(state, shortId);
    if (!found || found.kind !== "short") return { ok: false };
    found.item.anchorId = longId || null;
    found.item.anchorBlockId = blockId || null;
    return { ok: true };
  }

  function unscheduled(state) {
    return state.shorts.filter(function (item) { return !item.scheduledOn; });
  }

  function occurrenceId(rule, day) {
    return rule.id + ":" + day;
  }

  function occurrencesIn(state, start, end) {
    var out = [];
    state.repeats.forEach(function (rule) {
      var day = rule.startDay;
      var i;
      for (i = 0; i < Number(rule.repeatDays); i++, day = S.addDays(day, 1)) {
        if (day < start || day > end) continue;
        out.push({
          id: occurrenceId(rule, day),
          ruleId: rule.id,
          title: rule.title,
          scenario: rule.scenario,
          day: day,
          done: (rule.doneDays || []).indexOf(day) !== -1
        });
      }
    });
    return out;
  }

  function packLanes(spans) {
    /* spans: [{id, start, end}] start/end as ymd. Returns lane index per id. */
    var items = spans.slice().sort(function (a, b) {
      if (a.start !== b.start) return a.start < b.start ? -1 : 1;
      return a.end < b.end ? -1 : a.end > b.end ? 1 : 0;
    });
    var ends = [];
    var laneOf = {};
    items.forEach(function (item) {
      var lane = 0;
      while (lane < ends.length && ends[lane] >= item.start) lane += 1;
      laneOf[item.id] = lane;
      ends[lane] = item.end;
    });
    return { laneOf: laneOf, count: ends.length };
  }

  function viewRange(anchor, zoom, widthPx) {
    var px = (ZOOM[zoom] || ZOOM.week).px;
    var days = Math.max(5, Math.round(widthPx / px));
    var startOffset = zoom === "month" ? -4 : (zoom === "day" ? -1 : -2);
    var start = S.addDays(anchor, startOffset);
    var end = S.addDays(start, days - 1);
    return { start: start, end: end, days: S.daysIn(start, end), px: px, count: days };
  }

  function dayX(range, day) {
    var i = range.days.indexOf(day);
    if (i < 0) {
      if (day < range.start) return (S.diffDays(range.start, day)) * range.px;
      return (S.diffDays(range.start, day)) * range.px;
    }
    return i * range.px;
  }

  function dayAt(range, x) {
    var i = Math.floor(x / range.px);
    if (i < 0) return S.addDays(range.start, i);
    if (i >= range.days.length) return S.addDays(range.start, i);
    return range.days[i];
  }

  global.UploopSchedule.ZOOM = ZOOM;
  global.UploopSchedule.longSpan = longSpan;
  global.UploopSchedule.itemSpan = itemSpan;
  global.UploopSchedule.endOf = endOf;
  global.UploopSchedule.startOf = startOf;
  global.UploopSchedule.predEnd = predEnd;
  global.UploopSchedule.earliestStart = earliestStart;
  global.UploopSchedule.slackDays = slackDays;
  global.UploopSchedule.isViolation = isViolation;
  global.UploopSchedule.violations = violations;
  global.UploopSchedule.successorsOf = successorsOf;
  global.UploopSchedule.chainOf = chainOf;
  global.UploopSchedule.moveBy = moveBy;
  global.UploopSchedule.moveTo = moveTo;
  global.UploopSchedule.resizeBlock = resizeBlock;
  global.UploopSchedule.splitBlock = splitBlock;
  global.UploopSchedule.scheduleShort = scheduleShort;
  global.UploopSchedule.unscheduleShort = unscheduleShort;
  global.UploopSchedule.wouldViolate = wouldViolate;
  global.UploopSchedule.pushFrom = pushFrom;
  global.UploopSchedule.snapToPred = snapToPred;
  global.UploopSchedule.applyResolve = applyResolve;
  global.UploopSchedule.addDep = addDep;
  global.UploopSchedule.removeDep = removeDep;
  global.UploopSchedule.setAnchor = setAnchor;
  global.UploopSchedule.unscheduled = unscheduled;
  global.UploopSchedule.occurrencesIn = occurrencesIn;
  global.UploopSchedule.packLanes = packLanes;
  global.UploopSchedule.viewRange = viewRange;
  global.UploopSchedule.dayX = dayX;
  global.UploopSchedule.dayAt = dayAt;
  global.UploopSchedule.chainAncestors = chainAncestors;
})(window);
