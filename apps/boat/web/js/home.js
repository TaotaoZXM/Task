/* Home: a board that sums up the day. It does not list every task (My Tasks does). It shows the cards pulled on
   Task Pull, today's progress and timeline, one count per due bucket, and what is already done. */
(function () {
  "use strict";
  const B = (window.Task = window.Task || {});
  const WEEK = ["日", "一", "二", "三", "四", "五", "六"];
  const pad = n => String(n).padStart(2, "0");
  const ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const hm = m => pad(Math.floor(m / 60)) + ":" + pad(m % 60);
  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const gap = m => { const h = Math.floor(m / 60), r = m % 60; return h === 0 ? r + " 分钟" : r === 0 ? h + " 小时" : h + " 小时 " + r + " 分"; };
  const steps = plan => (plan?.stages || []).flatMap(stage => stage.steps || []);
  function progress(plan) {
    const all = steps(plan), next = all.find(step => !step.done);
    return all.length ? { total: all.length, done: all.filter(step => step.done).length, next: next?.title || "" } : null;
  }
  /** Due day (yyyy-mm-dd) and clock minute of a task. 23:59 is the "any time that day" default, so it has no minute. */
  function dueDay(node) {
    if (node.repeating) return node.repeatDay || "";
    const when = node.deadline ? new Date(node.deadline) : null;
    return when && !Number.isNaN(when.getTime()) ? ymd(when) : "";
  }
  function dueMinute(node) {
    if (node.repeating || !node.deadline) return null;
    const when = new Date(node.deadline);
    if (Number.isNaN(when.getTime())) return null;
    const minute = when.getHours() * 60 + when.getMinutes();
    return minute === 1439 ? null : minute;
  }
  const nextDay = now => ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
  const minuteOf = d => d.getHours() * 60 + d.getMinutes();
  const isLate = (node, now) => { const day = dueDay(node), minute = dueMinute(node); return Boolean(day) && (day < ymd(now) || (day === ymd(now) && minute != null && minute < minuteOf(now))); };
  const shortDate = day => Number(day.slice(5, 7)) + "/" + Number(day.slice(8));
  function dueText(node, now) {
    const day = dueDay(node), today = ymd(now), minute = dueMinute(node), at = minuteOf(now);
    if (!day) return "";
    if (day < today) return "已逾期 " + Math.round((new Date(today) - new Date(day)) / 864e5) + " 天";
    if (day === today) return minute == null ? "今天内完成" : minute > at ? hm(minute) + " 截止，还有 " + gap(minute - at) : hm(minute) + " 已过，逾期 " + gap(at - minute);
    return (day === nextDay(now) ? "明天" : Number(day.slice(5, 7)) + "月" + Number(day.slice(8)) + "日") + (minute == null ? "" : " " + hm(minute)) + " 截止";
  }
  const sortKey = n => (dueDay(n) || "9999-12-31") + String(dueMinute(n) ?? 1439).padStart(4, "0");
  /** Everything the board shows, computed from workspace nodes. Overdue tasks count as today. */
  function summarize(nodes, now) {
    const today = ymd(now), tomorrow = nextDay(now);
    const tasks = nodes.filter(n => n.kind === "task");
    const open = tasks.filter(n => !n.completed).sort((a, b) => (sortKey(a) < sortKey(b) ? -1 : sortKey(a) > sortKey(b) ? 1 : 0));
    const done = tasks.filter(n => n.completed && Number(n.doneAt) > 1e11 && ymd(new Date(Number(n.doneAt))) === today);
    const buckets = { today: [], tomorrow: [], later: [], none: [] };
    open.forEach(n => { const d = dueDay(n); buckets[!d ? "none" : d <= today ? "today" : d === tomorrow ? "tomorrow" : "later"].push(n); });
    const rows = [...buckets.today.filter(n => dueDay(n) === today), ...done.filter(n => dueDay(n) === today)]
      .filter(n => dueMinute(n) != null).map(n => ({ node: n, minute: dueMinute(n), done: Boolean(n.completed) })).sort((a, b) => a.minute - b.minute);
    return { today, open, done, buckets, rows, late: buckets.today.filter(n => isLate(n, now)).length, total: done.length + buckets.today.length };
  }
  /** The cards chosen on Task Pull, read from its rendered slots (that page keeps them private). Done or deleted tasks drop out. */
  function pulled(open) {
    const used = new Set(), out = [];
    document.querySelectorAll("#taskDraw .dr-slot").forEach(slot => {
      const title = (slot.querySelector(".dr-chosen")?.getAttribute("aria-label") || "").replace(/^已选任务：/, "");
      const node = title && open.find(n => n.title === title && !used.has(n.id));
      if (node) { used.add(node.id); out.push({ node, slot: Number(slot.dataset.slot) }); }
    });
    return out;
  }
  const account = () => typeof currentUser !== "undefined" ? currentUser?.id || null : null;
  let root, rec = 0, scheduled = false;
  const planText = node => { const p = progress(node.plan); return p ? "步骤 " + p.done + "/" + p.total : ""; };
  const head = now => '<header class="hm-head"><h1>今天</h1><span>周' + WEEK[now.getDay()] + " " + (now.getMonth() + 1) + " 月 " + now.getDate() + " 日</span></header>";
  const tile = (cls, label, body, right) => '<section class="hm-tile ' + cls + '" aria-label="' + label + '"><div class="hm-th"><b>' + label + "</b>" + (right ? "<span>" + right + "</span>" : "") + "</div>" + body + "</section>";
  function heroHtml(s, now) {
    const picks = pulled(s.open), shown = picks.length ? picks : [];
    if (rec >= shown.length) rec = 0;
    const cur = shown[rec];
    if (!cur) {
      return '<section class="hm-tile hm-hero" aria-label="当下推荐"><div class="hm-th"><span class="hm-tag">当下推荐</span></div>' +
        "<h2>" + (s.open.length ? "抽几件事，开始今天" : "没有待办了") + '</h2><p class="hm-why">' + (s.open.length ? "抽到的牌会放在这里，做完一件还可以继续抽。" : "新建一件任务，或者记录刚完成的事。") + "</p>" +
        '<div class="hm-acts"><button type="button" class="hm-btn pri" data-hm="' + (s.open.length ? "pull" : "add") + '">' + (s.open.length ? "去抽牌" : "新建任务") + '</button></div></section>';
    }
    const n = cur.node, late = isLate(n, now), why = [dueText(n, now), planText(n)].filter(Boolean).join("，");
    const others = shown.filter((_, i) => i !== rec).map(p => '<button type="button" class="hm-mini" data-hm-pick="' + shown.indexOf(p) + '"><i aria-hidden="true"></i><span class="mt">' + esc(p.node.title) + '</span><span class="md">' + esc(dueDay(p.node) ? (dueMinute(p.node) != null ? hm(dueMinute(p.node)) : (dueDay(p.node) === s.today ? "今天" : shortDate(dueDay(p.node)))) : "") + "</span></button>").join("");
    return '<section class="hm-tile hm-hero" aria-label="当下推荐"><div class="hm-th"><span class="hm-tag">当下推荐</span></div><h2>' + esc(n.title) + "</h2>" +
      (why ? '<p class="hm-why' + (late ? " late" : "") + '">' + esc(why) + "</p>" : "") +
      '<div class="hm-acts"><button type="button" class="hm-btn pri" data-hm="complete">完成</button><button type="button" class="hm-btn" data-hm="putback">放回</button></div>' +
      (others ? '<div class="hm-others">' + others + "</div>" : "") + "</section>";
  }
  function ringHtml(s) {
    const done = s.done.length, p = s.total ? done / s.total : 0, left = s.buckets.today.length;
    return '<section class="hm-tile hm-ring" aria-label="今日进度"><div class="hm-th"><b>今日进度</b></div><div class="hm-rb"><svg viewBox="0 0 36 36" aria-hidden="true"><circle class="bg" cx="18" cy="18" r="16"/><circle class="fg" cx="18" cy="18" r="16" stroke-dasharray="100.53" stroke-dashoffset="' + (100.53 * (1 - p)).toFixed(2) + '"/></svg><em>' + done + "/" + s.total + '</em></div><span class="hm-why">' + (s.total ? "今天共 " + s.total + " 件，" + (left ? "还剩 " + left + " 件" : "都做完了") : "今天没有安排") + "</span></section>";
  }
  function pullHtml(picked) {
    const n = picked.length;
    return '<button type="button" class="hm-tile hm-pull" data-hm="pull" aria-label="进入抽牌"><div class="hm-fan" aria-hidden="true">' + [0, 1, 2].map(i => '<div class="hm-mc' + (i < n ? " on" : "") + '"></div>').join("") +
      "</div><div><strong>抽三件事<span>›</span></strong><small" + (n && n < 3 ? ' class="pend"' : "") + ">" + (n === 0 ? "今天还没抽，点开开始" : n < 3 ? "已抽 " + n + " 件，还能再抽 " + (3 - n) + " 件" : "已抽满，做完一件再抽") + "</small></div></button>";
  }
  function trackHtml(s, now) {
    const A = 480, Z = 1320, P = m => Math.min(1, Math.max(0, (m - A) / (Z - A))).toFixed(4), at = minuteOf(now);
    const style = p => ' style="--p:' + p + '"';
    const label = (p, cls, a, b) => '<div class="hm-lb ' + cls + '"' + style(p) + "><span>" + a + "</span>" + (b != null ? "<span>" + b + "</span>" : "") + "</div>";
    const aria = s.rows.length ? s.rows.map(r => hm(r.minute) + " " + r.node.title + (r.done ? "，已完成" : "")).join("；") : "今天没有定时的任务";
    const dots = s.rows.map((r, i) => {
      const p = P(r.minute), late = !r.done && r.minute < at, edge = Number(p) < 0.14 ? " l" : Number(p) > 0.86 ? " r" : "";
      return '<i class="hm-dot' + (r.done ? " dn" : "") + (late ? " late" : "") + '"' + style(p) + ">" + (r.done ? "✓" : "") + "</i>" + label(p, (i % 2 ? "dw" : "up") + edge + (r.done ? " dn" : ""), hm(r.minute), esc(r.node.title));
    }).join("");
    return '<section class="hm-tile hm-wide" aria-label="今天的时间"><div class="hm-th"><b>今天的时间</b><span>现在 ' + hm(at) + '</span></div><div class="hm-trk" role="img" aria-label="' + esc(aria) + '"><i class="hm-ln"></i><i class="hm-gone"' + style(P(at)) + '></i><span class="hm-end" style="left:0">08:00</span><span class="hm-end" style="right:0">22:00</span><i class="hm-now"' + style(P(at)) + "></i>" + label(P(at), "dw", "现在") + dots + "</div>" + (s.rows.length ? "" : '<p class="hm-why">今天没有定了时间的任务。</p>') + "</section>";
  }
  function todoHtml(s, now) {
    const cells = [["today", "今天"], ["tomorrow", "明天"], ["later", "更晚"], ["none", "未设日期"]].filter(([k]) => k !== "later" || s.buckets.later.length).map(([key, name], i) => {
      const rows = s.buckets[key], nx = rows[0], late = key === "today" ? s.late : 0, minute = nx ? dueMinute(nx) : null;
      const day = nx && dueDay(nx) && key === "later" ? shortDate(dueDay(nx)) : "";
      return '<button type="button" class="hm-cell' + (i === 0 ? " first" : "") + '" data-hm-go="' + key + '" aria-label="' + name + " " + rows.length + " 件待办" + (nx ? "，最近一件 " + esc(nx.title) : "") + '，打开任务页"><span class="lab"><span>' + name + "</span>" + (late ? "<em>逾期 " + late + "</em>" : "") + '</span><span class="n">' + rows.length + "<small>件</small></span>" +
        '<span class="tm">' + (minute != null ? hm(minute) : day) + '</span><span class="nx">' + esc(nx ? nx.title : key === "today" ? "今天清空了" : "没有") + "</span></button>";
    }).join("");
    return tile("hm-wide", "待办", '<div class="hm-todo" style="grid-template-columns:repeat(' + (s.buckets.later.length ? 4 : 3) + ',1fr)">' + cells + "</div>", "共 " + s.open.length + " 件");
  }
  function doneHtml(s) {
    return tile("hm-wide", "今天完成", s.done.length ? '<div class="hm-chips">' + s.done.map(n => '<span class="hm-chip"><i aria-hidden="true">✓</i>' + esc(n.title) + "</span>").join("") + "</div>" : '<p class="hm-why">完成的任务会出现在这里。</p>', s.done.length + " 件");
  }
  function render() {
    if (!root) return;
    const now = new Date(), user = account();
    if (!user) { root.innerHTML = head(now) + '<div class="hm-grid">' + tile("hm-hero", "当下推荐", '<p class="hm-why">登录后，这里会汇总你今天的任务。</p><div class="hm-acts"><button type="button" class="hm-btn pri" data-hm="signin">登录</button></div>') + "</div>"; return; }
    const s = summarize(B.workspace?.nodes?.() || [], now), picked = pulled(s.open);
    root.innerHTML = head(now) + '<div class="hm-grid">' + heroHtml(s, now) + ringHtml(s) + pullHtml(picked) + trackHtml(s, now) + todoHtml(s, now) + doneHtml(s) + "</div>";
  }
  function complete() {
    const s = summarize(B.workspace?.nodes?.() || [], new Date()), cur = pulled(s.open)[rec];
    if (!cur) return;
    const n = cur.node;
    if (n.repeating) B.dates?.set("todo", n.repeatDay);
    const row = [...document.querySelectorAll("#todoTasksView .task-row")].find(el => el.querySelector(".todo-check")?.dataset.taskId === n.sourceId || (n.repeating && el.dataset.repeatId === n.sourceId));
    const check = row?.querySelector(".todo-check");
    if (check) check.click(); else window.showScreen?.("todo");
    rec = 0; schedule();
  }
  function putBack() {
    const cur = pulled(summarize(B.workspace?.nodes?.() || [], new Date()).open)[rec];
    cur && document.querySelector('#taskDraw [data-remove="' + cur.slot + '"]')?.click();
    rec = 0; schedule();
  }
  function go(key) {
    window.showScreen?.("manage");
    const name = { today: ["今天"], tomorrow: ["明天"], later: ["更晚"], none: ["未设日期"] }[key];
    requestAnimationFrame(() => [...document.querySelectorAll("#todoGroups .group-title, #todoGroups .manage-date-title")].find(h => name.some(t => h.textContent.trim().startsWith(t)))?.scrollIntoView({ block: "start" }));
  }
  function wire() {
    root.addEventListener("click", event => {
      const el = event.target.closest("button"); if (!el) return;
      if (el.dataset.hmPick != null) { rec = Number(el.dataset.hmPick); render(); return; }
      if (el.dataset.hmGo) return go(el.dataset.hmGo);
      const act = el.dataset.hm;
      if (act === "pull") window.showScreen?.("overview");
      else if (act === "add") { if (B.assistant?.open) B.assistant.open({ mode: "task" }); else window.showScreen?.("todo"); }
      else if (act === "complete") complete();
      else if (act === "putback") putBack();
      else if (act === "signin" && typeof openAuthDialog === "function") openAuthDialog();
    });
  }
  function schedule() { if (scheduled) return; scheduled = true; requestAnimationFrame(() => { scheduled = false; if (root && !root.classList.contains("hidden")) render(); }); }
  function init() {
    const phone = document.querySelector(".phone");
    if (!phone || !B.workspace || !window.showScreen) { requestAnimationFrame(init); return; }
    root = document.createElement("section"); root.id = "homeScreen"; root.className = "screen work hidden"; root.setAttribute("aria-label", "首页");
    phone.appendChild(root); screens.home = root; wire();
    document.addEventListener("task-navigation", schedule);
    B.event?.addEventListener("auth", schedule); B.event?.addEventListener("task-record", schedule);
    const watch = new MutationObserver(schedule);
    ["todoTasksView", "doneList"].forEach(id => { const el = document.getElementById(id); if (el) watch.observe(el, { childList: true, subtree: true }); });
    const draw = document.getElementById("taskDraw"); if (draw) watch.observe(draw, { childList: true, subtree: true });
    setInterval(() => { if (!root.classList.contains("hidden")) render(); }, 60000);
    window.showScreen("home");
  }
  B.home = { summarize, pulled, render, dueDay, dueMinute, dueText, isLate };
  if (typeof document !== "undefined") { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init(); }
})();
