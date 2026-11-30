/* 第一版方案 A「任务排期·多轨时间仪」界面壳，从原型搬进 8898。
   手机页不再自带 dock 和演示用 Plan 页，沿用应用自己的底部导航与账户菜单。 */
/* 共用界面：手机壳、精密仪表壳、Plan 返回、弹出层、拖动手势、状态切换、截图参数。 */
(function (global) {
  "use strict";

  var S = global.UploopSchedule;

  function esc(text) {
    return String(text || "").replace(/[&<>"']/g, function (ch) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch];
    });
  }

  function scenePill(item) {
    var sc = item.scenario === "work" ? "work" : "life";
    var label = sc === "work" ? "工作" : "生活";
    if (item.project) label += " · " + item.project;
    return '<span class="scene-pill ' + sc + '">' + esc(label) + "</span>";
  }

  function mountPhone(root, opts) {
    opts = opts || {};
    root.setAttribute("data-surface", "phone");
    root.innerHTML =
      '<div class="appbar">' +
        '<button type="button" class="back-btn" data-go-plan>Plan</button>' +
        '<div class="title-stack"><strong>' + esc(opts.title || "任务排期") + "</strong><span>" + esc(opts.sub || "多轨时间仪 · 今天 11 月 30 日") + "</span></div>" +
        '<button type="button" class="account-button" data-schedule-account>账户</button>' +
      "</div>" +
      '<div class="sched-body" data-surface="phone">' +
        '<div class="sched-tools" data-tools></div>' +
        '<div class="canvas-wrap" data-canvas></div>' +
        '<button type="button" class="pool-peek" data-open-pool><b data-pool-count>0</b> 未安排</button>' +
      "</div>" +
      '<div class="sheet" data-sheet hidden><div class="sheet-panel" data-sheet-panel></div></div>';
  }

  function mountDense(root, opts) {
    opts = opts || {};
    root.setAttribute("data-surface", "dense");
    root.innerHTML =
      '<div class="appbar">' +
        '<div class="title-stack"><strong>' + esc(opts.title || "任务排期 · 精密仪表") + "</strong><span>" + esc(opts.sub || "加宽表面，与左侧手机同步") + "</span></div>" +
        '<button type="button" class="icon-btn" data-go-today aria-label="回到今天">·</button>' +
      "</div>" +
      '<div class="sched-body" data-surface="dense">' +
        '<div class="sched-tools" data-tools></div>' +
        '<div class="canvas-wrap" data-canvas></div>' +
        '<button type="button" class="pool-peek" data-open-pool><b data-pool-count>0</b> 未安排</button>' +
      "</div>" +
      '<div class="sheet" data-sheet hidden><div class="sheet-panel" data-sheet-panel></div></div>';
  }

  function fillPlan(el) {
    el.innerHTML =
      '<div class="work-head"><div><div class="eyebrow">PLAN</div><h1>Plan</h1></div></div>' +
      '<div class="as-grid">' +
        '<button type="button" class="as-mode is-primary"><strong>新建长任务</strong><small>把一件大事分到几天里</small></button>' +
        '<button type="button" class="as-mode"><strong>新建任务</strong><small>说一句，AI 帮你理清</small></button>' +
        '<button type="button" class="as-mode"><strong>记录完成</strong><small>做完的事，补一笔</small></button>' +
        '<button type="button" class="as-mode" data-open-schedule><strong>任务排期</strong><small>看时间线，安排到哪天</small></button>' +
        '<button type="button" class="as-mode"><strong>任务拆解</strong><small>把大任务拆成小步</small></button>' +
      "</div>";
  }

  function toolsHtml(zoom, rangeText, violCount) {
    return '<div class="zoom-seg" role="group" aria-label="尺度">' +
      ["day", "week", "month"].map(function (z) {
        return '<button type="button" data-zoom="' + z + '" class="' + (zoom === z ? "is-on" : "") + '">' + S.ZOOM[z].label + "</button>";
      }).join("") +
      "</div>" +
      '<button type="button" class="jump-today" data-jump-today>今天</button>' +
      (violCount ? '<button type="button" class="warn-chip" data-open-conflict>' + violCount + " 件冲突</button>" : '<span class="warn-chip" hidden></span>') +
      '<span class="range-label">' + esc(rangeText) + "</span>";
  }

  function showPlan(phone, on) {
    var plan = phone.querySelector("[data-plan]");
    var body = phone.querySelector(".sched-body");
    var dock = phone.querySelector(".task-dock");
    if (!plan) return;
    plan.hidden = !on;
    if (body) body.style.display = on ? "none" : "";
    if (dock) {
      dock.querySelectorAll("[data-dock]").forEach(function (btn) {
        btn.classList.toggle("is-on", btn.dataset.dock === (on ? "plan" : "plan"));
      });
    }
    /* 从 Plan 进来，排期页仍属于 Plan 入口；返回后停在 Plan。Dock 保持 Plan 点亮。 */
  }

  function openSheet(host, html) {
    var sheet = host.querySelector("[data-sheet]");
    var panel = host.querySelector("[data-sheet-panel]");
    if (!sheet || !panel) return;
    panel.innerHTML = html;
    sheet.hidden = false;
  }

  function closeSheet(host) {
    var sheet = host.querySelector("[data-sheet]");
    if (sheet) sheet.hidden = true;
  }

  function detailHtml(state, id) {
    var found = S.find(state, id);
    if (!found) return "<p>找不到这项。</p>";
    var item = found.item;
    var span = S.itemSpan(found.kind, item, found.occurrenceDay);
    var viol = S.isViolation(state, item.id);
    var slack = S.slackDays(state, item.id);
    var deps = (item.dependsOn || []).map(function (pid) {
      return '<div class="dep-item' + (S.isViolation(state, item.id) && S.endOf(state, pid) >= (span.start || "") ? " is-viol" : "") + '">' +
        '<i class="mini-swatch"></i><div><strong>' + esc(S.titleOf(state, pid)) + "</strong><div class='sheet-meta'>前置 · 结束于 " + esc(S.endOf(state, pid) || "未安排") + "</div></div></div>";
    }).join("");
    var succs = S.successorsOf(state, item.id).map(function (sid) {
      return '<div class="dep-item"><div><strong>' + esc(S.titleOf(state, sid)) + "</strong><div class='sheet-meta'>后置 · " + esc(S.formatRange(S.startOf(state, sid), S.endOf(state, sid))) + "</div></div></div>";
    }).join("");
    var blocks = found.kind === "long" ? item.blocks.map(function (block) {
      return '<div class="block-item" data-split-block="' + esc(item.id) + '" data-block="' + esc(block.id) + '"><div><strong>' + esc(block.title) + '</strong><div class="sheet-meta">' + esc(S.formatRange(block.startDay, block.endDay)) + '</div></div></div>';
    }).join("") : "";
    var anchor = found.kind === "short" && item.anchorId
      ? '<p class="sheet-meta">挂在长任务「' + esc(S.titleOf(state, item.anchorId)) + "」上" + (item.anchorBlockId ? "，对应其中一段" : "") + "。</p>"
      : (found.kind === "short" ? '<p class="sheet-meta">散项，没有挂到长任务上。</p>' : "");
    var slackText = slack === null ? "没有前置约束" : (slack < 0 ? "早了 " + (-slack) + " 天" : (slack === 0 ? "刚好接在前置后一天" : "还有 " + slack + " 天缓冲"));
    return '<div class="sheet-head"><div><div class="eyebrow">' + (found.kind === "long" ? "长任务" : "短任务") + '</div><h2>' + esc(item.title) + "</h2></div>" +
      '<button type="button" class="sheet-close" data-close-sheet aria-label="关闭">×</button></div>' +
      '<p class="sheet-meta">' + scenePill(item) + esc(span.start ? S.formatRange(span.start, span.end) : "还没安排到某一天") +
      (item.deadline ? " · 截止 " + esc(String(item.deadline).slice(0, 10)) : "") + "<br>" + slackText +
      (viol ? " · 和前置冲突" : "") + "</p>" +
      anchor +
      (blocks ? "<h3 style='margin:16px 0 0;font-size:13px'>各段</h3><div class='block-list'>" + blocks + "</div>" : "") +
      "<h3 style='margin:16px 0 0;font-size:13px'>前置</h3>" +
      (deps || '<p class="sheet-meta">没有前置任务。</p>') +
      "<h3 style='margin:16px 0 0;font-size:13px'>后置</h3>" +
      (succs || '<p class="sheet-meta">没有后置任务。</p>') +
      '<div class="action-row">' +
        '<button type="button" class="btn" data-focus-chain="' + esc(item.id) + '">只看这条链</button>' +
        (found.kind === "short" && item.scheduledOn ? '<button type="button" class="btn" data-unschedule="' + esc(item.id) + '">从时间线上拿下来</button>' : "") +
        (found.kind === "long" ? '<button type="button" class="btn" data-link-mode="' + esc(item.id) + '">接到另一件任务</button>' : "") +
        (found.kind === "short" ? '<button type="button" class="btn" data-link-mode="' + esc(item.id) + '">接到另一件任务</button>' : "") +
      "</div>";
  }

  function resolveHtml(state, id, pendingDay) {
    var title = S.titleOf(state, id);
    var early = S.earliestStart(state, id);
    var pred = S.predEnd(state, id);
    var succs = S.successorsOf(state, id);
    return '<div class="sheet-head"><div><div class="eyebrow">和前置冲突</div><h2>' + esc(title) + "</h2></div>" +
      '<button type="button" class="sheet-close" data-close-sheet aria-label="关闭">×</button></div>' +
      '<p class="sheet-meta">放到 ' + esc(S.formatDay(pendingDay, { week: true })) + "，会早于前置结束日 " +
      esc(pred ? S.formatDay(pred) : "") + "。按日粒度，最早应从 " + esc(early ? S.formatDay(early, { week: true }) : "") + " 开始。</p>" +
      '<div class="action-row">' +
        '<button type="button" class="btn primary" data-resolve="snap" data-resolve-id="' + esc(id) + '">对齐前置结束</button>' +
        '<button type="button" class="btn" data-resolve="push" data-resolve-id="' + esc(id) + '">就放在这，并顺延后置' + (succs.length ? "（" + succs.length + " 件）" : "") + "</button>" +
        '<button type="button" class="btn danger" data-resolve="ignore" data-resolve-id="' + esc(id) + '">就放在这</button>' +
      "</div>";
  }

  function poolHtml(state) {
    var items = S.unscheduled(state);
    var list = items.map(function (item) {
      return '<button type="button" class="pool-item" draggable="true" data-pool-id="' + esc(item.id) + '">' +
        '<i class="mini-swatch ' + (item.scenario === "work" ? "work" : "life") + '"></i>' +
        "<div><strong>" + esc(item.title) + "</strong><div class='sheet-meta'>" +
        (item.anchorId ? "挂在「" + esc(S.titleOf(state, item.anchorId)) + "」· " : "散项 · ") +
        (item.deadline ? "截止 " + esc(String(item.deadline).slice(0, 10)) : "没有截止日期") +
        "</div></div></button>";
    }).join("");
    return '<div class="sheet-head"><div><div class="eyebrow">未安排</div><h2>' + items.length + " 件短任务</h2></div>" +
      '<button type="button" class="sheet-close" data-close-sheet aria-label="关闭">×</button></div>' +
      '<p class="sheet-meta">拖到时间线上的某一天，或点一项再点某一天。截止日期还在，只是还没排到哪一天做。</p>' +
      '<div class="pool-list">' + (list || '<p class="sheet-meta">没有未安排的短任务。</p>') + "</div>";
  }

  function bindPointerDrag(el, hooks) {
    var dragging = false;
    var start = null;
    function point(ev) { return { x: ev.clientX, y: ev.clientY, id: ev.pointerId }; }
    el.addEventListener("pointerdown", function (ev) {
      if (ev.button != null && ev.button !== 0) return;
      if (hooks.ignore && hooks.ignore(ev)) return;
      dragging = true;
      start = point(ev);
      try { el.setPointerCapture(ev.pointerId); } catch (e) {}
      ev.preventDefault();
      if (hooks.onStart) hooks.onStart(start, ev);
    });
    el.addEventListener("pointermove", function (ev) {
      if (!dragging) return;
      ev.preventDefault();
      if (hooks.onMove) hooks.onMove(point(ev), start, ev);
    });
    function end(ev) {
      if (!dragging) return;
      dragging = false;
      if (hooks.onEnd) hooks.onEnd(point(ev), start, ev);
    }
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  }

  function bindPinchZoom(el, getZoom, setZoom) {
    var lastDist = 0;
    el.addEventListener("wheel", function (ev) {
      if (!ev.ctrlKey && !ev.metaKey) return;
      ev.preventDefault();
      var order = ["month", "week", "day"];
      var i = order.indexOf(getZoom());
      if (ev.deltaY < 0) i = Math.min(order.length - 1, i + 1);
      else i = Math.max(0, i - 1);
      setZoom(order[i]);
    }, { passive: false });
    el.addEventListener("touchstart", function (ev) {
      if (ev.touches.length === 2) {
        var a = ev.touches[0], b = ev.touches[1];
        lastDist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      }
    }, { passive: true });
    el.addEventListener("touchmove", function (ev) {
      if (ev.touches.length !== 2 || !lastDist) return;
      ev.preventDefault();
      var a = ev.touches[0], b = ev.touches[1];
      var dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      var order = ["month", "week", "day"];
      var i = order.indexOf(getZoom());
      if (dist - lastDist > 36) { setZoom(order[Math.min(order.length - 1, i + 1)]); lastDist = dist; }
      if (lastDist - dist > 36) { setZoom(order[Math.max(0, i - 1)]); lastDist = dist; }
    }, { passive: false });
  }

  function bindSwitcher(onChange) {
    var buttons = document.querySelectorAll(".switcher button");
    function show(name) {
      buttons.forEach(function (b) { b.setAttribute("aria-selected", String(b.dataset.state === name)); });
      if (location.hash.replace("#", "") !== name) history.replaceState(null, "", "#" + name);
      onChange(name);
    }
    buttons.forEach(function (b) { b.addEventListener("click", function () { show(b.dataset.state); }); });
    var params = new URLSearchParams(location.search);
    var initial = params.get("shot") || location.hash.replace("#", "") || "overview";
    var names = Array.prototype.map.call(buttons, function (b) { return b.dataset.state; });
    if (params.get("shot")) {
      document.body.classList.add("shot");
      document.body.classList.add(params.get("surface") === "dense" ? "shot-dense" : "shot-phone");
    }
    show(names.indexOf(initial) !== -1 ? initial : "overview");
    return { show: show };
  }


  function measureTitle(title, fontPx) {
    var w = 0, i, ch, px = fontPx || 11;
    title = String(title || "");
    for (i = 0; i < title.length; i++) {
      ch = title.charCodeAt(i);
      w += (ch > 0x2e7f) ? px : px * 0.58;
    }
    return Math.ceil(w);
  }

  function stampHtml(opts) {
    var sc = opts.scenario === "work" ? "work" : "life";
    var cls = "stamp " + sc + (opts.viol ? " is-viol" : "") + (opts.extra || "");
    var nameW = measureTitle(opts.title, 11) + 10;
    return '<button type="button" class="' + cls + '" data-kind="' + (opts.kind || "short") + '" data-id="' + esc(opts.id) +
      '" style="left:' + opts.x + "px;top:" + opts.y + "px;width:" + (9 + 4 + nameW) + 'px">' +
      '<i class="stamp-pip" aria-hidden="true"></i><span class="stamp-name">' + esc(opts.title) + "</span></button>";
  }

  function rulerHtml(state, id, rangeStart, rangeEnd) {
    var days = S.daysIn(rangeStart, rangeEnd);
    var cur = S.startOf(state, id) || S.TODAY;
    var pred = S.predEnd(state, id);
    var early = S.earliestStart(state, id);
    var ticks = days.map(function (day) {
      var cls = "rtick";
      if (day === S.TODAY) cls += " is-today";
      if (["日", "六"].indexOf(S.weekday(day)) !== -1) cls += " is-weekend";
      if (pred && day === pred) cls += " is-pred";
      if (early && day < early) cls += " is-blocked";
      return '<span class="' + cls + '" data-ruler-day="' + day + '"></span>';
    }).join("");
    var left = ((S.diffDays(rangeStart, cur) + 0.5) / days.length) * 100;
    return '<div class="day-ruler" data-ruler="' + esc(id) + '">' + ticks + '<b class="needle" style="left:' + left + '%"></b></div>';
  }

  S.esc = esc;
  S.scenePill = scenePill;
  S.mountPhone = mountPhone;
  S.mountDense = mountDense;
  S.toolsHtml = toolsHtml;
  S.showPlan = showPlan;
  S.openSheet = openSheet;
  S.closeSheet = closeSheet;
  S.detailHtml = detailHtml;
  S.resolveHtml = resolveHtml;
  S.poolHtml = poolHtml;
  S.bindPointerDrag = bindPointerDrag;
  S.bindPinchZoom = bindPinchZoom;
  S.bindSwitcher = bindSwitcher;
  S.measureTitle = measureTitle;
  S.stampHtml = stampHtml;
  S.rulerHtml = rulerHtml;
})(window);
