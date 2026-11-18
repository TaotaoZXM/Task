/* Overview: a fan of task cards. Swipe to browse, tap / swipe up / press 抽取 to draw one, then start it.
   The front of every card already shows the task, so drawing is about committing to one. */
(function () {
  "use strict";
  const B = (window.Task = window.Task || {});
  const SCENES = { work: "工作", life: "生活" };
  const WEEK = ["日", "一", "二", "三", "四", "五", "六"];
  const pad = n => String(n).padStart(2, "0");
  const ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const startOf = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const steps = plan => (plan?.stages || []).flatMap(stage => stage.steps || []);

  /** Due text for a deadline like 2026-11-27T23:59. 23:59 is the "any time that day" default and is not shown as a clock time. */
  function dueInfo(deadline, now) {
    if (!deadline) return null;
    const when = new Date(deadline);
    if (Number.isNaN(when.getTime())) return null;
    const today = startOf(now || new Date()), days = Math.round((startOf(when) - today) / 864e5);
    const clock = pad(when.getHours()) + ":" + pad(when.getMinutes());
    const rel = days < 0 ? "已逾期 " + -days + " 天" : days === 0 ? "今天截止" : days === 1 ? "明天截止" : "还有 " + days + " 天";
    return { days, rel, tone: days < 0 ? "late" : days <= 1 ? "soon" : "calm",
      date: (when.getMonth() + 1) + "月" + when.getDate() + "日 周" + WEEK[when.getDay()] + (clock === "23:59" ? "" : " " + clock) };
  }
  /** Where the task stands: how many steps are done and which one is next. */
  function progress(plan) {
    const all = steps(plan), done = all.filter(step => step.done).length, next = all.find(step => !step.done);
    return all.length ? { total: all.length, done, next: next?.title || "", ratio: done / all.length } : null;
  }
  /** Sooner deadlines first (overdue on top), tasks without one after them in their original order. */
  function order(list) {
    return list.map((item, index) => ({ item, index })).sort((a, b) => {
      const x = a.item.deadline || "", y = b.item.deadline || "";
      if (!x !== !y) return x ? -1 : 1;
      return (x < y ? -1 : x > y ? 1 : 0) || a.index - b.index;
    }).map(entry => entry.item);
  }
  function collect() {
    const nodes = B.workspace?.nodes?.() || [];
    return order(nodes.filter(node => node.kind === "task" && !node.completed).map(node => ({
      id: node.id, sourceId: node.sourceId, title: node.title, scene: node.scenario === "work" ? "work" : "life",
      deadline: node.deadline || "", plan: node.plan || null, repeating: Boolean(node.repeating)
    })));
  }
  /* ---------- views ---------- */
  const esc = value => B.escape(String(value ?? ""));
  const reduce = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const account = () => (typeof currentUser !== "undefined" ? currentUser?.id || null : null);
  let root, deck, cards = [], index = 0, drawn = null, dragging = null, signature = "", scheduled = false;

  const cardHtml = (card, i) => {
    const due = dueInfo(card.deadline), prog = progress(card.plan);
    return '<article class="dr-card scene-' + card.scene + '" data-i="' + i + '" role="group" aria-roledescription="任务卡" aria-label="' + esc(card.title) + '">' +
      '<div class="dr-face">' +
        '<header class="dr-top"><span class="dr-scene">' + SCENES[card.scene] + '</span>' + (card.repeating ? '<span class="dr-tag">循环</span>' : "") + '<i class="dr-no">' + (i + 1) + ' / ' + cards.length + '</i></header>' +
        '<h3 class="dr-title">' + esc(card.title) + '</h3>' +
        '<div class="dr-meta">' + (due ? '<div class="dr-due is-' + due.tone + '"><b>' + due.rel + '</b><span>' + due.date + '</span></div>' : '<div class="dr-due is-none"><b>没有截止</b><span>想到再做</span></div>') +
          (prog ? '<div class="dr-prog"><div class="dr-bar"><i style="width:' + Math.round(prog.ratio * 100) + '%"></i></div><p><b>' + prog.done + ' / ' + prog.total + ' 步</b>' + (prog.next ? '<span>下一步：' + esc(prog.next) + '</span>' : "") + '</p></div>' : '<p class="dr-plain">还没拆步骤</p>') + '</div>' +
        '<i class="dr-corner c1" aria-hidden="true"></i><i class="dr-corner c2" aria-hidden="true"></i>' +
      '</div></article>';
  };

  function emptyHtml() {
    return '<div class="dr-empty"><div class="dr-ghost" aria-hidden="true"><i></i><i></i><i></i></div><h2>牌堆是空的</h2><p>在 To-do 里加几件事，它们会变成卡片，等你来抽。</p>' +
      '<button type="button" class="dr-primary" data-act="add">新建一个任务</button></div>';
  }
  function signInHtml() {
    return '<div class="dr-empty"><div class="dr-ghost" aria-hidden="true"><i></i><i></i><i></i></div><h2>登录后抽一张</h2><p>你的任务会在这里排成一叠卡片。</p><button type="button" class="dr-primary" data-act="signin">登录或注册</button></div>';
  }

  /** Fan layout: each card is placed by its distance from the front card. */
  function place() {
    cards.forEach((_, i) => {
      const node = deck.children[i]; if (!node) return;
      const d = i - index, abs = Math.abs(d), hidden = abs > 3;
      node.style.setProperty("--d", d); node.style.setProperty("--abs", Math.min(abs, 3));
      node.classList.toggle("is-front", d === 0); node.classList.toggle("is-hidden", hidden);
      node.setAttribute("aria-hidden", String(d !== 0)); node.tabIndex = d === 0 ? 0 : -1;
      node.style.zIndex = String(10 - abs);
    });
    const front = cards[index];
    root.querySelector("[data-act=prev]").disabled = index === 0;
    root.querySelector("[data-act=next]").disabled = index === cards.length - 1;
    root.querySelector(".dr-count").textContent = String(index + 1).padStart(2, "0") + " / " + String(cards.length).padStart(2, "0");
    root.querySelector(".dr-pager").innerHTML = cards.slice(Math.max(0, index - 3), index + 4).map((_, offset) => { const i = Math.max(0, index - 3) + offset; return '<i class="' + (i === index ? "is-on" : "") + '"></i>'; }).join("");
    root.querySelector("[data-hint]").textContent = front ? "左右滑动翻看，向上抽出这一张" : "";
  }
  function go(to) { const next = Math.max(0, Math.min(cards.length - 1, to)); if (next !== index) { index = next; place(); } }

  function render() {
    if (!root) return;
    const signed = Boolean(account());
    cards = signed ? collect() : [];
    const sig = (signed ? "1" : "0") + JSON.stringify(cards.map(c => [c.id, c.title, c.deadline, c.scene, progress(c.plan)?.done]));
    if (sig === signature && root.dataset.view === (drawn ? "drawn" : "deck")) return;
    signature = sig;
    if (!signed || !cards.length) { root.dataset.view = "empty"; root.innerHTML = '<header class="dr-head"><h1>Task Pull</h1></header>' + (signed ? emptyHtml() : signInHtml()); drawn = null; return; }
    index = Math.min(index, cards.length - 1); drawn = null;
    root.dataset.view = "deck";
    root.innerHTML = '<header class="dr-head"><h1>Task Pull</h1><button type="button" class="dr-add" data-act="add" aria-label="新建任务">＋</button></header>' +
      '<div class="dr-intro"><p class="dr-eyebrow">ONE THING AT A TIME</p><p class="dr-lead">今天，<br>先做哪一件？</p><p class="dr-description">把纷繁留在身后。<br>抽一张任务卡，从这一件开始。</p></div><div class="dr-stage"><div class="dr-deck" data-deck>' + cards.map(cardHtml).join("") + '</div></div>' +
      '<div class="dr-controls"><div class="dr-browse"><button type="button" class="dr-arrow" data-act="prev" aria-label="上一张任务">←</button><span class="dr-count" aria-live="polite"></span><button type="button" class="dr-arrow" data-act="next" aria-label="下一张任务">→</button></div><div class="dr-pager" aria-hidden="true"></div><p class="dr-hint" data-hint></p>' +
      '<div class="dr-actions"><button type="button" class="dr-ghost-btn" data-act="shuffle">随机抽一张</button><button type="button" class="dr-primary" data-act="draw">抽取这张 <span aria-hidden="true">↗</span></button></div></div>';
    deck = root.querySelector("[data-deck]"); place();
  }
  /* ---------- drawing ---------- */
  const rowFor = card => [...document.querySelectorAll("#todoGroups .task-row")].find(r => (r.querySelector(".todo-check")?.dataset.taskId || r.dataset.taskId) === card.sourceId);

  function draw(pick) {
    const card = cards[pick ?? index]; if (!card || drawn) return;
    index = pick ?? index; place(); drawn = card;
    root.dataset.view = "drawn";
    const front = deck.children[index];
    front.classList.add("is-drawn");
    const due = dueInfo(card.deadline), prog = progress(card.plan);
    const pull = document.createElement("div"); pull.className = "dr-result";
    pull.innerHTML = '<p class="dr-say">就是它了</p><p class="dr-next">' + (prog?.next ? "从这一步开始：" + esc(prog.next) : due && due.days <= 1 ? "它快到期了，先动手吧" : "先开个头，25 分钟就好") + '</p>' +
      '<div class="dr-actions is-result"><button type="button" class="dr-primary" data-act="focus">开始专注 25 分钟</button>' +
      '<div class="dr-links"><button type="button" data-act="view">' + (card.plan ? "查看清单" : "拆成步骤") + '</button><button type="button" data-act="back">放回去，再抽</button></div></div>';
    root.querySelector(".dr-controls").hidden = true;
    root.appendChild(pull);
    root.querySelector(".dr-lead").textContent = "抽到了";
    root.querySelectorAll(".dr-pager,.dr-hint,.dr-actions:not(.is-result)").forEach(n => { n.hidden = true; });
    pull.querySelector("button")?.focus({ preventScroll: true });
  }
  function putBack() {
    drawn = null; signature = ""; render();
    const front = deck?.children[index]; if (front && !reduce()) front.animate([{ transform: "translateY(-18px) scale(1.04)" }, { transform: "none" }], { duration: 260, easing: "ease-out" });
  }
  function shuffle() {
    if (cards.length < 2 || drawn) { draw(); return; }
    let pick = index; while (pick === index) pick = Math.floor(Math.random() * cards.length);
    if (reduce()) { go(pick); draw(); return; }
    // Riffle through a few cards first, then land on the pick.
    const path = [], base = Math.max(0, Math.min(cards.length - 1, pick));
    for (let i = 0; i < 5; i++) path.push((index + (i + 1) * 2 + Math.floor(Math.random() * 3)) % cards.length);
    path.push(base); let k = 0;
    root.classList.add("is-shuffling");
    const tick = () => { go(path[k]); k += 1; if (k < path.length) setTimeout(tick, 90 + k * 28); else setTimeout(() => { root.classList.remove("is-shuffling"); draw(); }, 280); };
    tick();
  }
  async function startFocus() {
    const card = drawn; if (!card) return;
    try { await B.focus?.start?.(25 * 60); } catch { /* the focus module reports its own errors */ }
    window.showScreen?.("todo");
  }
  function viewTask() {
    const card = drawn; if (!card) return;
    const row = rowFor(card);
    if (row && B.decomposition) { row.taskPlan ? B.decomposition.open(row) : B.decomposition.decomposeTask(row); return; }
    window.showScreen?.("todo");
  }

  /* ---------- gestures: drag sideways to browse, flick up to draw ---------- */
  function wireDeck() {
    root.addEventListener("pointerdown", event => {
      const stage = event.target.closest(".dr-stage"); if (!stage || drawn || event.button > 0) return;
      dragging = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, dy: 0, moved: false, base: index };
      stage.setPointerCapture?.(event.pointerId); root.classList.add("is-dragging");
    });
    root.addEventListener("pointermove", event => {
      if (!dragging || dragging.id !== event.pointerId) {
        const stage = event.target.closest(".dr-stage");
        if (stage && event.pointerType === "mouse" && !reduce()) {
          const rect = stage.getBoundingClientRect();
          root.style.setProperty("--scene-pointer-x", ((event.clientX - rect.left) / rect.width - .5) * 14 + "px");
          root.style.setProperty("--scene-pointer-y", ((event.clientY - rect.top) / rect.height - .5) * 12 + "px");
        }
        return;
      }
      dragging.dx = event.clientX - dragging.x; dragging.dy = event.clientY - dragging.y;
      if (Math.abs(dragging.dx) > 6 || Math.abs(dragging.dy) > 6) dragging.moved = true;
      const front = deck.children[index]; if (!front) return;
      const horizontal = Math.abs(dragging.dx) >= Math.abs(dragging.dy);
      front.style.setProperty("--dx", horizontal ? dragging.dx + "px" : "0px");
      front.style.setProperty("--dy", horizontal ? "0px" : Math.min(0, dragging.dy) + "px");
      const step = Math.round(-dragging.dx / 90);
      if (horizontal && step !== 0) { const to = Math.max(0, Math.min(cards.length - 1, dragging.base + step)); if (to !== index) { go(to); } }
    });
    const release = event => {
      if (!dragging || (event && dragging.id !== event.pointerId)) return;
      const { dx, dy, moved } = dragging; dragging = null; root.classList.remove("is-dragging");
      deck?.querySelectorAll(".dr-card").forEach(n => { n.style.removeProperty("--dx"); n.style.removeProperty("--dy"); });
      if (!moved) { const hit = event?.target?.closest?.(".dr-card"); if (hit) { const i = Number(hit.dataset.i); if (i === index) draw(); else go(i); } return; }
      if (dy < -70 && Math.abs(dy) > Math.abs(dx)) draw();
    };
    root.addEventListener("pointerup", release); root.addEventListener("pointercancel", () => release());
    root.addEventListener("pointerleave", () => {
      root.style.removeProperty("--scene-pointer-x"); root.style.removeProperty("--scene-pointer-y");
    });
    root.addEventListener("keydown", event => {
      if (drawn || root.dataset.view !== "deck") return;
      if (event.key === "ArrowRight") { event.preventDefault(); go(index + 1); } else if (event.key === "ArrowLeft") { event.preventDefault(); go(index - 1); }
      else if ((event.key === "Enter" || event.key === " ") && event.target.closest(".dr-card.is-front")) { event.preventDefault(); draw(); }
    });
  }

  const actions = {
    prev() { if (!drawn) go(index - 1); }, next() { if (!drawn) go(index + 1); },
    draw() { draw(); }, shuffle, back: putBack, focus: startFocus, view: viewTask,
    add() { if (B.assistant?.open) B.assistant.open({ mode: "task" }); else window.showScreen?.("todo"); },
    signin() { if (typeof openAuthDialog === "function") openAuthDialog(); }
  };
  function schedule() { if (scheduled || drawn) return; scheduled = true; requestAnimationFrame(() => { scheduled = false; if (root && !root.closest(".screen").classList.contains("hidden")) render(); }); }

  function init() {
    const screen = document.getElementById("overviewScreen");
    if (!screen || !B.workspace) { if (typeof requestAnimationFrame === "function") requestAnimationFrame(init); return; }
    screen.querySelectorAll(":scope > .ws-bar").forEach(n => n.remove());
    root = document.createElement("section"); root.id = "taskDraw"; root.className = "draw"; root.setAttribute("aria-label", "抽取任务卡");
    screen.appendChild(root);
    screen.addEventListener("scroll", () => {
      if (reduce()) return;
      root.style.setProperty("--scene-scroll-y", Math.min(30, screen.scrollTop * .12) + "px");
    }, { passive: true });
    root.addEventListener("click", event => { const b = event.target.closest("[data-act]"); if (b && actions[b.dataset.act]) { event.preventDefault(); actions[b.dataset.act](); } });
    wireDeck(); render();
    document.addEventListener("task-navigation", () => { if (!screen.classList.contains("hidden")) { drawn = null; signature = ""; render(); } });
    const todos = document.getElementById("todoGroups");
    if (todos) new MutationObserver(schedule).observe(todos, { childList: true, subtree: true });
    B.event?.addEventListener("auth", () => { drawn = null; signature = ""; render(); });
    B.event?.addEventListener("task-record", schedule);
  }
  B.draw = { dueInfo, progress, order, collect };
  if (typeof document !== "undefined") { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init(); }
})();
