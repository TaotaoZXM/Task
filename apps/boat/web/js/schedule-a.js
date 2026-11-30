/* 第一版方案 A「任务排期·多轨时间仪」画布与交互，从原型搬进 8898。
   列宽用 S.ZOOM[zoom].px，今天锁定 2026-11-30，不要改成真实今天。 */
(function () {
  "use strict";
  var S = window.UploopSchedule;
  var RANGE_START = "2026-11-16";
  var RANGE_END = "2026-12-13";
  var HEADER = 44;
  var BAR_H = 24;
  var GAP = 6;
  var CAPTION_H = 12;
  var PAD = 8;
  var BAND_W = 18;
  var INSET = 2;
  var PAD_X = 7;
  var SHORT_ROW = 27;
  var LONG_TOP_PAD = 7;
  var SHORT_GAP = 36;

  var app = {
    data: S.seed(),
    zoom: "week",
    focusId: null,
    selectedId: null,
    linkFrom: null,
    poolPick: null,
    freezeScroll: false
  };

  var phone, dense;

  function days() { return S.daysIn(RANGE_START, RANGE_END); }
  function colW() { return (S.ZOOM[app.zoom] || S.ZOOM.week).px; }
  function rangeText() { return S.formatRange(RANGE_START, RANGE_END); }
  function violCount() { return S.violations(app.data).length; }
  function xOf(day) { return S.diffDays(RANGE_START, day) * colW(); }
  function barGeom(start, end) {
    var n = S.diffDays(start, end) + 1;
    var w = n * colW();
    return { left: xOf(start) + INSET, width: Math.max(8, w - 2 * INSET), height: BAR_H, days: n };
  }
  function dayFromX(x) {
    var i = Math.round(x / colW());
    var all = days();
    if (i < 0) return all[0];
    if (i >= all.length) return all[all.length - 1];
    return all[i];
  }
  function dayFromBarLeft(x) { return dayFromX(x - INSET); }
  function dayFromBarRight(x) { return dayFromX(x + INSET - 1); }

  function shortPad(title) {
    if (app.zoom === "month") return 1;
    return Math.max(1, Math.ceil((S.measureTitle(title, 11) + 22) / colW()));
  }

  function layout() {
    var longSpans = [];
    var taskSpans = [];
    app.data.longs.forEach(function (task) {
      var span = S.longSpan(task);
      if (span.start) taskSpans.push({ id: task.id, start: span.start, end: span.end });
      (task.blocks || []).forEach(function (block) {
        longSpans.push({
          id: task.id + "::" + block.id,
          start: block.startDay,
          end: block.endDay,
          task: task,
          block: block
        });
      });
    });
    var packedLong = S.packLanes(taskSpans);
    var shortItems = app.data.shorts.filter(function (t) { return t.scheduledOn; }).map(function (t) {
      var pad = shortPad(t.title);
      return { id: t.id, start: t.scheduledOn, end: S.addDays(t.scheduledOn, pad - 1), item: t };
    });
    var packedShort = S.packLanes(shortItems);
    var longLaneH = CAPTION_H + BAR_H + GAP;
    var shortLaneH = SHORT_ROW;
    var longTop = HEADER + LONG_TOP_PAD;
    var shortTop = longTop + Math.max(1, packedLong.count) * longLaneH + SHORT_GAP;
    var repeatTop = shortTop + Math.max(1, packedShort.count) * shortLaneH + 8;
    return {
      longSpans: longSpans,
      shortItems: shortItems,
      packedLong: packedLong,
      packedShort: packedShort,
      longLaneH: longLaneH,
      shortLaneH: shortLaneH,
      longTop: longTop,
      shortTop: shortTop,
      repeatTop: repeatTop,
      height: repeatTop + 36 + PAD
    };
  }

  function dimClass(id) {
    if (!app.focusId) return "";
    var chain = S.chainOf(app.data, app.focusId);
    return chain.indexOf(id) === -1 ? " is-dim" : " is-focus";
  }

  function headerHtml() {
    var zoom = app.zoom;
    var w = colW();
    return '<div class="grid-header" style="height:' + HEADER + 'px">' + days().map(function (day) {
      var cls = "col" + (day === S.TODAY ? " is-today" : "") + (["日", "六"].indexOf(S.weekday(day)) !== -1 ? " is-weekend" : "");
      var head;
      if (zoom === "day") {
        head = "<span>" + Number(day.slice(5, 7)) + "月" + Number(day.slice(-2)) + "日</span><b>周" + S.weekday(day) + "</b>";
      } else if (zoom === "month") {
        head = (S.weekday(day) === "一" ? "<span>周一</span>" : "<span></span>") + "<b>" + Number(day.slice(-2)) + "</b>";
      } else {
        head = "<span>周" + S.weekday(day) + "</span><b>" + Number(day.slice(-2)) + "</b>";
      }
      return '<div class="' + cls + '" data-day="' + day + '" style="width:' + w + 'px"><div class="col-head">' + head + "</div></div>";
    }).join("") + "</div>";
  }

  function barsHtml(lay) {
    var html = "";
    var captioned = {};
    lay.longSpans.forEach(function (span) {
      var task = span.task, block = span.block;
      var lane = lay.packedLong.laneOf[task.id];
      if (lane == null) return;
      var y = lay.longTop + lane * lay.longLaneH + CAPTION_H;
      var sc = task.scenario === "work" ? "work" : "life";
      var done = S.daysIn(block.startDay, block.endDay).every(function (d) { return block.checks && block.checks[d]; });
      var viol = S.isViolation(app.data, task.id);
      var g = barGeom(block.startDay, block.endDay);
      var label = block.title;
      var labelW = S.measureTitle(label, 11) + 2 * PAD_X;
      var showLabel = labelW <= g.width;
      html += '<div class="bar ' + sc + (done ? " is-done" : "") + (viol ? " is-viol" : "") + dimClass(task.id) + (app.linkFrom === task.id ? " link-source" : "") + (app.selectedId === task.id ? " is-selected" : "") +
        '" data-kind="long" data-id="' + S.esc(task.id) + '" data-block="' + S.esc(block.id) +
        '" data-start="' + block.startDay + '" data-end="' + block.endDay +
        '" style="left:' + g.left + "px;top:" + y + "px;width:" + g.width + "px;height:" + BAR_H + 'px">' +
        '<span class="handle start" data-edge="start"></span>' +
        (showLabel ? S.esc(label) : "") +
        '<span class="handle end" data-edge="end"></span>' +
        '<i class="link-dot" data-link-dot="' + S.esc(task.id) + '" style="right:-5px;left:auto;top:50%"></i>' +
        "</div>";
      if (!captioned[task.id] && task.title && task.title !== block.title) {
        captioned[task.id] = true;
        html += '<div class="bar-caption' + dimClass(task.id) + '" style="left:' + g.left + "px;top:" + (y - 13) + 'px">' + S.esc(task.title) + "</div>";
      }
    });

    lay.shortItems.forEach(function (span) {
      var task = span.item;
      var lane = lay.packedShort.laneOf[task.id];
      if (lane == null) return;
      var y = lay.shortTop + lane * lay.shortLaneH;
      var pipX = xOf(task.scheduledOn) + Math.max(2, (colW() - 9) / 2);
      html += S.stampHtml({
        id: task.id,
        title: task.title,
        scenario: task.scenario,
        viol: S.isViolation(app.data, task.id),
        x: pipX,
        y: y,
        kind: "short",
        extra: dimClass(task.id) + (app.linkFrom === task.id ? " link-source" : "") + (app.selectedId === task.id ? " is-selected" : "") + (app.zoom === "month" ? " is-pip-only" : "")
      });
      if (task.anchorId) {
        var parent = app.data.longs.filter(function (t) { return t.id === task.anchorId; })[0];
        if (parent) {
          var pLane = lay.packedLong.laneOf[parent.id];
          if (pLane != null) {
            var py = lay.longTop + pLane * lay.longLaneH + CAPTION_H + BAR_H;
            var ax = xOf(task.scheduledOn) + colW() / 2;
            var focused = app.focusId && S.chainOf(app.data, app.focusId).indexOf(task.id) !== -1;
            var covered = parent.blocks.some(function (b) {
              return task.scheduledOn >= b.startDay && task.scheduledOn <= b.endDay;
            });
            if (focused || covered) {
              var h = focused ? Math.max(8, y - py) : Math.min(12, Math.max(6, y - py));
              html += '<div class="anchor-tick' + (focused ? " is-full" : "") + '" style="left:' + ax + "px;top:" + (focused ? py : (y - h)) + "px;height:" + h + 'px"></div>';
            }
          }
        }
      }
    });

    html += '<div class="repeat-caption" style="left:' + (BAND_W + 4) + "px;top:" + (lay.repeatTop + 2) + 'px">每晚拉伸</div>';
    var rw = 10;
    S.occurrencesIn(app.data, RANGE_START, RANGE_END).forEach(function (occ) {
      html += '<div class="chip is-repeat" data-kind="repeat" data-id="' + S.esc(occ.id) + '" style="left:' + (xOf(occ.day) + (colW() - rw) / 2) + "px;top:" + (lay.repeatTop + 16) + "px;width:" + rw + "px;height:" + rw + "px;opacity:" + (occ.done ? ".55" : "1") + '">' + (occ.done ? "✓" : "") + "</div>";
    });
    html += '<div class="today-line" style="left:' + xOf(S.TODAY) + 'px"></div>';
    html += '<div class="band-label" style="top:' + lay.longTop + "px;height:" + (lay.shortTop - lay.longTop - 8) + 'px">长任务</div>';
    html += '<div class="band-label" style="top:' + lay.shortTop + "px;height:" + (lay.repeatTop - lay.shortTop - 6) + 'px">短任务</div>';
    html += '<div class="band-label" style="top:' + lay.repeatTop + 'px;height:36px">循环</div>';
    return html;
  }

  function roundedOrtho(pts, r) {
    r = r == null ? 5 : r;
    if (!pts.length) return "";
    var d = "M" + pts[0][0] + "," + pts[0][1];
    var i, a, b, c, len1, len2, rr, x1, y1, x2, y2;
    for (i = 1; i < pts.length - 1; i++) {
      a = pts[i - 1]; b = pts[i]; c = pts[i + 1];
      len1 = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]);
      len2 = Math.abs(c[0] - b[0]) + Math.abs(c[1] - b[1]);
      rr = Math.min(r, len1 / 2, len2 / 2);
      if (rr < 0.5) {
        d += " L" + b[0] + "," + b[1];
        continue;
      }
      x1 = b[0] - Math.sign(b[0] - a[0]) * rr;
      y1 = b[1] - Math.sign(b[1] - a[1]) * rr;
      x2 = b[0] + Math.sign(c[0] - b[0]) * rr;
      y2 = b[1] + Math.sign(c[1] - b[1]) * rr;
      d += " L" + x1 + "," + y1 + " Q" + b[0] + "," + b[1] + " " + x2 + "," + y2;
    }
    d += " L" + pts[pts.length - 1][0] + "," + pts[pts.length - 1][1];
    return d;
  }

  function curvePath(x0, y0, x1, y1) {
    var midX = (x0 + x1) / 2;
    return "M" + x0 + "," + y0 + " C" + midX + "," + y0 + " " + midX + "," + y1 + " " + x1 + "," + y1;
  }

  function nodeBox(lay, id) {
    var found = S.find(app.data, id);
    if (!found) return null;
    if (found.kind === "long") {
      var span = S.longSpan(found.item);
      if (!span.start) return null;
      var first = found.item.blocks[0];
      var last = found.item.blocks[found.item.blocks.length - 1];
      var lane1 = lay.packedLong.laneOf[found.item.id];
      var lane0 = lane1;
      if (lane1 == null) return null;
      var g1 = barGeom(last.startDay, last.endDay);
      var g0 = barGeom(first.startDay, first.endDay);
      return {
        x1: g0.left,
        x2: g1.left + g1.width,
        y: lay.longTop + lane1 * lay.longLaneH + CAPTION_H + BAR_H / 2,
        yStart: lay.longTop + (lane0 == null ? lane1 : lane0) * lay.longLaneH + CAPTION_H + BAR_H / 2
      };
    }
    if (found.kind === "short" && found.item.scheduledOn) {
      var slane = lay.packedShort.laneOf[id];
      if (slane == null) return null;
      var cx = xOf(found.item.scheduledOn) + colW() / 2;
      return { x1: cx - 5, x2: cx + 5, y: lay.shortTop + slane * lay.shortLaneH + 8, yStart: lay.shortTop + slane * lay.shortLaneH + 8 };
    }
    return null;
  }

  function depPaths(lay) {
    var d = "";
    function add(pred, succ) {
      var a = nodeBox(lay, pred), b = nodeBox(lay, succ);
      if (!a || !b) return;
      var viol = S.isViolation(app.data, succ);
      var inFocus = false;
      var dim = "";
      if (app.focusId) {
        var chain = S.chainOf(app.data, app.focusId);
        inFocus = chain.indexOf(pred) !== -1 && chain.indexOf(succ) !== -1;
        if (!inFocus) dim = " is-dim";
      }
      var x0 = a.x2, y0 = a.y, x1 = b.x1, y1 = b.y;
      var predF = S.find(app.data, pred);
      var succF = S.find(app.data, succ);
      var bothShort = predF && succF && predF.kind === "short" && succF.kind === "short";
      if (bothShort && Math.abs(y1 - y0) > 60 && !inFocus) return;
      var cls = (viol ? "is-viol" : "is-ok") + dim + (inFocus ? " is-focus-edge" : "");
      var path;
      if (Math.abs(y1 - y0) < 1 && x1 >= x0) {
        path = "M" + x0 + "," + y0 + " L" + x1 + "," + y1;
      } else if (x1 >= x0) {
        path = roundedOrtho([[x0, y0], [x1, y0], [x1, y1]], 4);
      } else {
        var midY = (y0 + y1) / 2;
        path = roundedOrtho([[x0, y0], [x0, midY], [x1, midY], [x1, y1]], 3);
      }
      d += '<path class="' + cls + '" d="' + path + '" />';
    }
    app.data.longs.forEach(function (t) { (t.dependsOn || []).forEach(function (p) { add(p, t.id); }); });
    app.data.shorts.forEach(function (t) { (t.dependsOn || []).forEach(function (p) { add(p, t.id); }); });
    return d;
  }

  function dossierMeta(id) {
    var found = S.find(app.data, id);
    if (!found) return "";
    var item = found.item;
    var span = S.itemSpan(found.kind, item);
    var slack = S.slackDays(app.data, id);
    var parent = item.anchorId ? S.titleOf(app.data, item.anchorId) : "";
    var deps = (item.dependsOn || []).map(function (pid) { return S.titleOf(app.data, pid); }).filter(Boolean);
    var succs = S.successorsOf(app.data, id).map(function (sid) { return S.titleOf(app.data, sid); }).filter(Boolean);
    var bits = [];
    bits.push(found.kind === "long" ? "长任务" : "短任务");
    if (span.start) bits.push(span.start === span.end ? S.formatDay(span.start, { week: true }) : S.formatRange(span.start, span.end));
    else bits.push("还没安排");
    if (parent) bits.push("属于「" + parent + "」");
    if (deps.length) bits.push("前置 " + deps.join("、"));
    if (succs.length) bits.push("后置 " + succs.join("、"));
    if (slack != null) bits.push(slack < 0 ? "冲突 · 早了 " + (-slack) + " 天" : (slack === 0 ? "刚好接上" : "缓冲 " + slack + " 天"));
    return bits.join(" · ");
  }

  function inspectorHtml() {
    var id = app.selectedId || app.focusId;
    if (id && S.find(app.data, id)) {
      var found = S.find(app.data, id);
      var viol = S.isViolation(app.data, id);
      return '<div class="insp-kicker">当前选中</div><button type="button" class="insp-row is-on' + (viol ? " is-viol" : "") + '" data-inspect-id="' + S.esc(id) + '"><strong>' + S.esc(found.item.title) + "</strong><span>" + S.esc(dossierMeta(id)) + "</span></button>";
    }
    var todayItems = [];
    app.data.longs.forEach(function (task) {
      var on = task.blocks.some(function (b) { return S.TODAY >= b.startDay && S.TODAY <= b.endDay; });
      if (on) todayItems.push({ id: task.id, title: task.title, kind: "长任务" });
    });
    app.data.shorts.forEach(function (task) {
      if (task.scheduledOn === S.TODAY) todayItems.push({ id: task.id, title: task.title, kind: "短任务" });
    });
    var html = '<div class="insp-kicker">今天 11 月 30 日 · ' + todayItems.length + " 项</div>";
    todayItems.forEach(function (it) {
      html += '<button type="button" class="insp-row" data-inspect-id="' + S.esc(it.id) + '"><strong>' + S.esc(it.title) + "</strong><span>" + S.esc(dossierMeta(it.id)) + "</span></button>";
    });
    return html;
  }

  function paintInspector(root) {
    var isPhone = root.getAttribute("data-surface") === "phone";
    if (!isPhone) return;
    var body = root.querySelector(".sched-body");
    if (!body) return;
    var el = body.querySelector("[data-inspector]");
    if (!el) {
      el = document.createElement("div");
      el.className = "inspector";
      el.setAttribute("data-inspector", "");
      var peek = body.querySelector(".pool-peek");
      body.insertBefore(el, peek || null);
      body.classList.add("has-inspector");
    }
    el.innerHTML = inspectorHtml();
    el.querySelectorAll("[data-inspect-id]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var id = btn.dataset.inspectId;
        if (app.selectedId === id) openDetail(id, root);
        else { app.selectedId = id; app.focusId = id; refresh(true); }
      });
    });
  }

  function sizePhoneCanvas(root, lay) {
    if (root.getAttribute("data-surface") !== "phone") return;
    var wrap = root.querySelector(".canvas-wrap");
    var body = root.querySelector(".sched-body");
    var tools = root.querySelector("[data-tools]") || root.querySelector(".sched-tools");
    var peek = root.querySelector(".pool-peek");
    if (!wrap || !body) return;
    var h = 448;
    wrap.style.flex = "none";
    wrap.style.height = h + "px";
    wrap.style.maxHeight = "none";
  }

  function paintSurface(root) {
    var tools = root.querySelector("[data-tools]");
    var canvas = root.querySelector("[data-canvas]");
    var count = root.querySelector("[data-pool-count]");
    if (count) count.textContent = String(S.unscheduled(app.data).length);
    if (tools) tools.innerHTML = S.toolsHtml(app.zoom, rangeText(), violCount());
    var lay = layout();
    var width = days().length * colW();
    var prevInst = canvas.querySelector("[data-instrument]");
    var prevLeft = prevInst ? prevInst.scrollLeft : 0;
    var prevTop = prevInst ? prevInst.scrollTop : 0;
    canvas.innerHTML = '<div class="instrument" data-instrument><div class="instrument-inner" style="width:' + width + "px;height:" + lay.height + 'px">' +
      headerHtml() +
      '<svg class="dep-svg" width="' + width + '" height="' + lay.height + '">' + depPaths(lay) + "</svg>" +
      barsHtml(lay) +
      "</div></div>";
    paintInspector(root);
    sizePhoneCanvas(root, lay);
    var inst = canvas.querySelector("[data-instrument]");
    inst.scrollLeft = prevLeft;
    inst.scrollTop = prevTop;
    return inst;
  }

  function scrollToToday(inst) {
    if (!inst) return;
    if (inst.scrollWidth <= inst.clientWidth + 2) {
      inst.scrollLeft = 0;
      return;
    }
    inst.scrollLeft = Math.max(0, xOf(S.TODAY) - inst.clientWidth * 0.28);
  }

  function refresh(keepScroll) {
    app.freezeScroll = Boolean(keepScroll);
    var a = paintSurface(phone);
    var b = paintSurface(dense);
    app.freezeScroll = false;
    bindCanvas(phone);
    bindCanvas(dense);
    return { phone: a, dense: b };
  }

  function openDetail(id, host) {
    app.selectedId = id;
    S.openSheet(host, S.detailHtml(app.data, id));
  }

  function maybeResolve(id, day, host, after) {
    var clone = S.deepClone(app.data);
    var found = S.find(clone, id);
    if (found && found.kind === "short" && !S.find(app.data, id).item.scheduledOn) S.scheduleShort(clone, id, day, "ignore");
    else S.moveTo(clone, id, day, "ignore");
    if (S.isViolation(clone, id)) {
      S.openSheet(host, S.resolveHtml(app.data, id, day));
      host._pending = { id: id, day: day, after: after };
      return true;
    }
    after("ignore");
    return false;
  }

  function applyMove(id, day, resolve) {
    var found = S.find(app.data, id);
    if (found && found.kind === "short" && !found.item.scheduledOn) S.scheduleShort(app.data, id, day, resolve);
    else S.moveTo(app.data, id, day, resolve);
  }

  function bindCanvas(root) {
    var inst = root.querySelector("[data-instrument]");
    if (!inst) return;
    inst.querySelectorAll("[data-id]").forEach(function (el) {
      if (el.dataset.kind === "repeat") {
        el.addEventListener("click", function () {
          S.openSheet(root, '<div class="sheet-head"><div><div class="eyebrow">循环</div><h2>每晚拉伸</h2></div><button type="button" class="sheet-close" data-close-sheet>×</button></div><p class="sheet-meta">循环实例按规则出现在各天。稿里不把单次拖走当成改规则；要改期请改短任务或长任务。</p>');
        });
        return;
      }
      S.bindPointerDrag(el, {
        ignore: function (ev) { return ev.target.closest("[data-edge], [data-link-dot]"); },
        onStart: function (pt, ev) {
          el._ox = parseFloat(el.style.left) || 0;
          el._origStart = el.dataset.kind === "short"
            ? S.find(app.data, el.dataset.id).item.scheduledOn
            : S.longSpan(S.find(app.data, el.dataset.id).item).start;
          el.classList.add("ghost");
        },
        onMove: function (pt, start) {
          el.style.left = el._ox + (pt.x - start.x) + "px";
        },
        onEnd: function (pt, start) {
          el.classList.remove("ghost");
          var dx = pt.x - start.x;
          if (Math.abs(dx) < 4 && Math.abs(pt.y - start.y) < 4) {
            el.style.left = el._ox + "px";
            if (app.linkFrom && app.linkFrom !== el.dataset.id) {
              S.addDep(app.data, app.linkFrom, el.dataset.id);
              app.linkFrom = null;
              app.focusId = el.dataset.id;
              refresh(true);
              return;
            }
            if (app.selectedId === el.dataset.id) openDetail(el.dataset.id, root);
            else { app.selectedId = el.dataset.id; app.focusId = el.dataset.id; refresh(true); }
            return;
          }
          var newStart = dayFromBarLeft(el._ox + dx);
          maybeResolve(el.dataset.id, newStart, root, function (resolve) {
            applyMove(el.dataset.id, newStart, resolve);
            refresh(true);
          });
        }
      });
    });
    inst.querySelectorAll("[data-edge]").forEach(function (handle) {
      var bar = handle.closest("[data-block]");
      if (!bar) return;
      S.bindPointerDrag(handle, {
        onStart: function () { bar._ow = parseFloat(bar.style.width); bar._ox = parseFloat(bar.style.left); },
        onMove: function (pt, start) {
          var dx = pt.x - start.x;
          var minW = colW() - 2 * INSET;
          if (handle.dataset.edge === "end") bar.style.width = Math.max(minW, bar._ow + dx) + "px";
          else {
            bar.style.left = bar._ox + dx + "px";
            bar.style.width = Math.max(minW, bar._ow - dx) + "px";
          }
        },
        onEnd: function (pt, start) {
          var dx = pt.x - start.x;
          var edge = handle.dataset.edge;
          var minW = colW() - 2 * INSET;
          var newDay = edge === "end"
            ? dayFromBarRight(bar._ox + Math.max(minW, bar._ow + dx))
            : dayFromBarLeft(bar._ox + dx);
          S.resizeBlock(app.data, bar.dataset.id, bar.dataset.block, edge, newDay, "ignore");
          if (S.isViolation(app.data, bar.dataset.id)) {
            S.openSheet(root, S.resolveHtml(app.data, bar.dataset.id, S.startOf(app.data, bar.dataset.id)));
            root._pending = { id: bar.dataset.id, day: S.startOf(app.data, bar.dataset.id), resizeAlready: true };
          }
          refresh(true);
        }
      });
    });
    inst.querySelectorAll("[data-link-dot]").forEach(function (dot) {
      dot.addEventListener("pointerdown", function (ev) {
        ev.stopPropagation();
        ev.preventDefault();
        app.linkFrom = dot.dataset.linkDot;
        refresh(true);
      });
    });
    inst.addEventListener("click", function (ev) {
      var col = ev.target.closest("[data-day]");
      if (col && app.poolPick) {
        maybeResolve(app.poolPick, col.dataset.day, root, function (resolve) {
          applyMove(app.poolPick, col.dataset.day, resolve);
          app.poolPick = null;
          refresh(true);
        });
      }
    });
    S.bindPinchZoom(inst, function () { return app.zoom; }, function (z) {
      app.zoom = z;
      var insts = refresh(false);
      scrollToToday(insts.phone);
      scrollToToday(insts.dense);
    });
  }

  function bindHost(root) {
    root.addEventListener("click", function (ev) {
      var z = ev.target.closest("[data-zoom]");
      if (z) { app.zoom = z.dataset.zoom; var insts = refresh(false); scrollToToday(insts.phone); scrollToToday(insts.dense); return; }
      if (ev.target.closest("[data-jump-today]")) {
        var instsT = refresh(true); scrollToToday(instsT.phone); scrollToToday(instsT.dense); return;
      }
      if (ev.target.closest("[data-open-conflict]")) {
        app.focusId = S.violations(app.data)[0] || null;
        refresh(true);
        if (app.focusId) S.openSheet(root, S.detailHtml(app.data, app.focusId));
        return;
      }
      if (ev.target.closest("[data-open-pool]")) { S.openSheet(root, S.poolHtml(app.data)); return; }
      if (ev.target.closest("[data-close-sheet]")) { S.closeSheet(root); return; }
      if (ev.target.closest("[data-go-plan]")) {
        if (typeof window.showScreen === "function") window.showScreen("plan");
        return;
      }
      if (ev.target.closest("[data-schedule-account]")) {
        var acc = document.getElementById("accountButton");
        if (acc) acc.click();
        return;
      }
      var un = ev.target.closest("[data-unschedule]");
      if (un) { S.unscheduleShort(app.data, un.dataset.unschedule); S.closeSheet(root); refresh(true); return; }
      var focus = ev.target.closest("[data-focus-chain]");
      if (focus) { app.focusId = focus.dataset.focusChain; S.closeSheet(root); refresh(true); return; }
      var link = ev.target.closest("[data-link-mode]");
      if (link) { app.linkFrom = link.dataset.linkMode; S.closeSheet(root); refresh(true); return; }
      var split = ev.target.closest("[data-split-block]");
      if (split) {
        var at = S.TODAY;
        var found = S.find(app.data, split.dataset.splitBlock);
        var block = found && found.item.blocks.filter(function (b) { return b.id === split.dataset.block; })[0];
        if (block && (at <= block.startDay || at > block.endDay)) at = S.addDays(block.startDay, 1);
        S.splitBlock(app.data, split.dataset.splitBlock, split.dataset.block, at);
        S.closeSheet(root); refresh(true); return;
      }
      var res = ev.target.closest("[data-resolve]");
      if (res && root._pending) {
        var p = root._pending;
        if (!p.resizeAlready) applyMove(p.id, p.day, res.dataset.resolve);
        else S.applyResolve(app.data, p.id, res.dataset.resolve);
        root._pending = null;
        S.closeSheet(root);
        refresh(true);
        return;
      }
      var poolItem = ev.target.closest("[data-pool-id]");
      if (poolItem) { app.poolPick = poolItem.dataset.poolId; S.closeSheet(root); return; }
    });
  }

  var mounted = false;

  function ensureMount() {
    if (mounted) return true;
    phone = document.getElementById("schedulePhone");
    dense = document.getElementById("scheduleDense");
    if (!phone || !dense || !S || !S.mountPhone) return false;
    S.mountPhone(phone, { title: "任务排期", sub: "多轨时间仪 · 今天 11 月 30 日" });
    S.mountDense(dense, { title: "任务排期 · 精密仪表", sub: "多轨时间仪 · 与左侧同步" });
    bindHost(phone);
    bindHost(dense);
    mounted = true;
    return true;
  }

  function open() {
    if (!ensureMount()) return;
    var insts = refresh(false);
    requestAnimationFrame(function () {
      scrollToToday(insts.phone);
      scrollToToday(insts.dense);
      requestAnimationFrame(function () {
        scrollToToday(insts.phone);
        scrollToToday(insts.dense);
      });
    });
  }

  function hookShowScreen() {
    var orig = window.showScreen;
    if (typeof orig !== "function" || orig._schedAHooked) return;
    var wrapped = function (name) {
      var result = orig.apply(this, arguments);
      document.body.classList.toggle("sched-open", name === "schedule");
      if (name === "schedule") open();
      return result;
    };
    wrapped._schedAHooked = true;
    window.showScreen = wrapped;
  }

  function followHash() {
    if (window.location.hash === "#schedule" && typeof window.showScreen === "function") {
      window.showScreen("schedule");
    }
  }

  function init() {
    hookShowScreen();
    window.UploopScheduleA = { app: app, colW: colW, refresh: refresh, open: open };
    window.addEventListener("load", function () { setTimeout(followHash, 450); });
    window.addEventListener("hashchange", followHash);
    window.addEventListener("resize", function () {
      if (!document.body.classList.contains("sched-open") || !mounted) return;
      var insts = {
        phone: phone && phone.querySelector("[data-instrument]"),
        dense: dense && dense.querySelector("[data-instrument]")
      };
      scrollToToday(insts.phone);
      scrollToToday(insts.dense);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
