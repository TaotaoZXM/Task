/* Three destinations, one account-owned dataset. Grouping is visual; only
   explicitly saved links are drawn as relationships. */
(function () {
  "use strict";
  const B = window.Task = window.Task || {};
  const escape = value => B.escape(String(value ?? ""));
  const groups = { task: "Tasks", idea: "Ideas", routine: "Routines" };
  const relationNames = { related: "相关", inspires: "启发", supports: "支持", precedes: "前置" };
  let routines = [], loading = false, loadError = "", request = 0;
  let mode = "map", kind = "all", query = "", includeDone = false, selected = null;
  let manage = "todo", pan = { x: 0, y: 0, scale: 1 }, userKey = null;
  let root, content, detail, tabs, graphSize = { width: 1040, height: 650 };
  let todayGlance;
  let refreshScheduled = false, fitted = false;

  function owner() { return typeof currentUser !== "undefined" ? currentUser?.id || null : null; }
  function nodes() {
    if (!owner()) return [];
    const state = readAppState();
    const tasks = [...state.todo.map(item => ({ ...item, completed: false })),
      ...state.done.map(item => ({ ...item, completed: true }))];
    return [
      ...tasks.map(item => ({ id: "task:" + item.id, sourceId: item.id, kind: "task", title: item.title,
        meta: item.completed ? "已完成" : item.project || "未分类", completed: item.completed })),
      ...state.ideas.map(item => ({ id: "idea:" + item.id, sourceId: item.id, kind: "idea", title: item.text, meta: "灵感", completed: false })),
      ...routines.map(item => ({ id: "routine:" + item.id, sourceId: item.id, kind: "routine", title: item.title,
        meta: item.checked ? "今天已完成" : "今天未完成", completed: item.checked })),
    ];
  }
  function filtered() {
    return nodes().filter(item => (kind === "all" || item.kind === kind) &&
      (includeDone || item.kind !== "task" || !item.completed) &&
      (!query || (item.title + " " + item.meta).toLocaleLowerCase().includes(query.toLocaleLowerCase())));
  }
  function schedule() {
    if (refreshScheduled) return;
    refreshScheduled = true;
    requestAnimationFrame(() => { refreshScheduled = false; render(); });
  }
  function applyTransform() {
    const layer = content.querySelector(".ws-map-layer");
    if (layer) layer.style.transform = `translate(${pan.x}px,${pan.y}px) scale(${pan.scale})`;
  }
  function fit() {
    const canvas = content.querySelector(".ws-canvas");
    if (!canvas) return;
    const scale = Math.min(1, (canvas.clientWidth - 24) / graphSize.width);
    pan = { scale: Math.max(.1, scale), x: 0, y: Math.max(12, (canvas.clientHeight - graphSize.height * scale) / 2) };
    applyTransform();
    fitted = true;
  }
  function zoom(factor, cx, cy) {
    const canvas = content.querySelector(".ws-canvas");
    if (!canvas) return;
    const x = cx ?? canvas.clientWidth / 2, y = cy ?? canvas.clientHeight / 2;
    const scale = Math.max(.1, Math.min(2, pan.scale * factor));
    pan.x = x - (x - pan.x) * scale / pan.scale;
    pan.y = y - (y - pan.y) * scale / pan.scale;
    pan.scale = scale;
    applyTransform();
  }
  function choose(id) {
    selected = id;
    renderDetail();
    content.querySelectorAll("[data-node]").forEach(button => button.classList.toggle("is-selected", button.dataset.node === id));
    detail.querySelector("[data-close-detail]")?.focus({ preventScroll: true });
    detail.scrollIntoView({ block: "nearest", behavior: "auto" });
  }
  function openNode(node) {
    if (!node) return;
    if (node.kind === "routine") B.dates?.set("routine", B.dayKey());
    navigate("manage", node.kind === "task" ? node.completed ? "done" : "todo" : node.kind);
    const row = node.kind === "task"
      ? [...document.querySelectorAll(node.completed ? "#doneList .done-row" : "#todoTasksView .task-row")].find(el => (el.dataset.taskId || el.querySelector(".todo-check")?.dataset.taskId) === node.sourceId)
      : node.kind === "idea" ? [...document.querySelectorAll("#ideaList .idea-row")].find(el => el.dataset.ideaId === node.sourceId)
      : [...document.querySelectorAll("[data-rt-check]")].find(el => el.dataset.rtCheck === node.sourceId)?.closest(".task-routine-item");
    if (node.kind === "idea") B.dates?.set("idea", dateKey(new Date(row?.dataset.createdAt || Date.now())));
    if (node.kind === "task") {
      const raw = readAppState()[node.completed ? "done" : "todo"].find(item => item.id === node.sourceId);
      const key = node.completed ? completedDateKey(row) : dateKey(raw?.deadline || new Date());
      if (key) B.dates?.set(node.completed ? "done" : "todo", key);
      document.querySelectorAll(node.completed ? "#doneProjectFilter,#doneDifficultyFilter" : "#todoProjectFilter,#todoDifficultyFilter").forEach(el => { el.dataset.value = ""; });
      if (node.completed) applyDoneFilters(); else applyTodoFilters();
    }
    row?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    if (row) { row.classList.add("ws-highlight"); setTimeout(() => row.classList.remove("ws-highlight"), 1800); }
  }
  function renderDetail() {
    const all = nodes(), node = all.find(item => item.id === selected);
    if (!node) { selected = null; detail.hidden = true; return; }
    detail.hidden = false;
    const linked = overviewLinks.filter(link => (link.from === node.id || link.to === node.id) && all.some(item => item.id === (link.from === node.id ? link.to : link.from)));
    detail.innerHTML = '<div class="ws-detail-head"><span>' + groups[node.kind] + '</span><button type="button" data-close-detail aria-label="关闭详情">×</button></div>' +
      '<h2>' + escape(node.title) + '</h2><p>' + escape(node.meta) + '</p><button type="button" class="ws-light-button" data-open-node>在 Manage 中打开 ↗</button>' +
      (node.kind === "task" && !node.completed ? '<button type="button" class="ws-light-button" data-complete-node>标记完成</button>' : '') +
      '<h3>关联</h3><div class="ws-links">' + (linked.map(link => {
        const other = all.find(item => item.id === (link.from === node.id ? link.to : link.from));
        return '<div><span>' + (link.from === node.id ? '→ ' : '← ') + escape(relationNames[link.kind] || "相关") + ' · ' + escape(other.title) + '</span><button type="button" data-remove-link="' + escape(link.id) + '" aria-label="移除此关联">×</button></div>';
      }).join('') || '<p class="ws-muted">尚未添加关联。</p>') + '</div>' +
      '<form id="wsLinkForm"><label>连接到<select id="wsLinkTarget" required><option value="">选择内容</option>' + all.filter(item => item.id !== node.id).map(item => '<option value="' + escape(item.id) + '">' + groups[item.kind] + ' · ' + escape(item.title) + '</option>').join('') + '</select></label>' +
      '<label>关系<select id="wsLinkKind">' + Object.entries(relationNames).map(([value, label]) => '<option value="' + value + '">' + label + '</option>').join('') + '</select></label><button type="submit" class="ws-light-button">添加关联</button><p id="wsLinkStatus" role="status"></p></form>';
    detail.querySelector("[data-close-detail]").onclick = () => { selected = null; detail.hidden = true; };
    detail.querySelector("[data-open-node]").onclick = () => openNode(node);
    const complete = detail.querySelector("[data-complete-node]");
    if (complete) complete.onclick = () => {
      const row = [...document.querySelectorAll("#todoTasksView .task-row")].find(el => el.querySelector(".todo-check")?.dataset.taskId === node.sourceId);
      row?.querySelector(".todo-check")?.click();
      schedule();
    };
    detail.querySelectorAll("[data-remove-link]").forEach(button => button.onclick = () => {
      overviewLinks = overviewLinks.filter(link => link.id !== button.dataset.removeLink);
      persistAppState(); render();
    });
    detail.querySelector("#wsLinkForm").onsubmit = event => {
      event.preventDefault();
      const to = detail.querySelector("#wsLinkTarget").value, linkKind = detail.querySelector("#wsLinkKind").value;
      if (!to || !requireAccount()) return;
      if (overviewLinks.some(link => link.from === node.id && link.to === to && link.kind === linkKind)) {
        detail.querySelector("#wsLinkStatus").textContent = "这条关联已存在。"; return;
      }
      overviewLinks.push({ id: crypto.randomUUID(), from: node.id, to, kind: linkKind });
      persistAppState(); render();
    };
  }
  function render() {
    if (!content) return;
    const all = filtered();
    root.querySelector("#wsCounts").textContent = owner() ? `${nodes().filter(n => n.kind === "task" && !n.completed).length} tasks · ${nodes().filter(n => n.kind === "idea").length} ideas · ${routines.length} routines` : "";
    root.querySelector("#wsRoutineStatus").innerHTML = loadError ? '日常清单加载失败。<button type="button" id="wsRetry">重试</button>' : loading ? '正在读取日常清单…' : '';
    root.querySelector("#wsRetry")?.addEventListener("click", loadRoutines);
    if (!owner()) {
      content.innerHTML = '<div class="ws-empty"><h2>给想法和行动一个位置。</h2><p>登录后，在这里看见任务、灵感和日常之间的联系。</p><button type="button" class="ws-light-button" id="wsSignIn">登录或注册</button></div>';
      content.querySelector("#wsSignIn").onclick = () => openAuthDialog();
      detail.hidden = true; return;
    }
    if (!all.length) {
      content.innerHTML = '<div class="ws-empty"><h2>' + (query || kind !== "all" ? '没有匹配的内容' : '从一件小事开始') + '</h2><p>在 Manage 添加任务、灵感或日常，之后在这里连接它们。</p><button class="ws-light-button" type="button" id="wsManageEmpty">打开 Manage</button></div>';
      content.querySelector("#wsManageEmpty").onclick = () => navigate("manage");
      renderDetail(); return;
    }
    if (mode === "list") {
      content.innerHTML = '<div class="ws-list-stage">' + viewRail(false) + Object.entries(groups).map(([key, label]) => {
        const items = all.filter(node => node.kind === key);
        return items.length ? '<section class="ws-list-group"><h2>' + label + '<small>' + items.length + '</small></h2>' + items.map(node => '<button class="ws-list-node" type="button" data-node="' + escape(node.id) + '"><span>' + escape(node.title) + '<small>' + escape(node.meta) + '</small></span><span aria-hidden="true">↗</span></button>').join('') + '</section>' : '';
      }).join('') + '</div>';
    } else {
      const positions = new Map(), compact = root.clientWidth < 600;
      const width = compact ? Math.max(250, content.clientWidth - 24) : Math.max(600, content.clientWidth - 24);
      const cardWidth = compact ? (width - 38) / 2 : Math.max(160, (width - 96) / 3);
      const taskCount = all.filter(n => n.kind === "task").length;
      const ideaCount = all.filter(n => n.kind === "idea").length;
      const routineTop = 150 + Math.max(taskCount, ideaCount) * (compact ? 84 : 100);
      Object.keys(groups).forEach((key, column) => all.filter(node => node.kind === key).forEach((node, i) => positions.set(node.id,
        compact ? { x: 10 + (key === "routine" ? i % 2 : column) * (cardWidth + 14), y: key === "routine" ? routineTop + Math.floor(i / 2) * 82 : 122 + i * 82 }
          : { x: 24 + column * (cardWidth + 24), y: 124 + i * 100 })));
      graphSize = { width, height: Math.max(330, ...[...positions.values()].map(p => p.y + (compact ? 74 : 90))) };
      const links = overviewLinks.filter(link => positions.has(link.from) && positions.has(link.to));
      const lines = links.map(link => {
        const a = positions.get(link.from), b = positions.get(link.to);
        const x1 = a.x + cardWidth / 2, y1 = a.y + 37, x2 = b.x + cardWidth / 2, y2 = b.y + 37;
        return `<g><path d="M${x1} ${y1} C${x1} ${y1 + 50},${x2} ${y2 - 50},${x2} ${y2}" marker-end="url(#wsArrow)"/><text x="${(x1+x2)/2}" y="${(y1+y2)/2 - 6}">${escape(relationNames[link.kind] || "相关")}</text></g>`;
      }).join('');
      const stageHeight = Math.max(380, Math.min(graphSize.height + 24, window.innerHeight - 250));
      content.innerHTML = '<div class="ws-canvas" tabindex="0" role="group" aria-label="关系图，拖动空白平移，使用缩放按钮查看节点" style="height:' + stageHeight + 'px"><div class="ws-map-layer" style="width:' + graphSize.width + 'px;height:' + graphSize.height + 'px">' +
        '<svg class="ws-lines" width="' + graphSize.width + '" height="' + graphSize.height + '" aria-hidden="true"><defs><marker id="wsArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z"/></marker></defs>' + lines + '</svg>' +
        Object.entries(groups).map(([key, label], i) => '<div class="ws-column-label" style="left:' + (compact ? 10 + (key === 'routine' ? 0 : i) * (cardWidth + 14) : 24+i*(cardWidth+24)) + 'px;top:' + (compact && key === 'routine' ? routineTop-34 : 88) + 'px">' + label + '<small>' + all.filter(n => n.kind === key).length + '</small></div>').join('') +
        all.map(node => { const p = positions.get(node.id); return '<button type="button" class="ws-map-node ' + (compact ? 'is-compact ' : '') + (node.completed ? 'is-complete' : '') + '" data-node="' + escape(node.id) + '" style="width:' + cardWidth + 'px;left:' + p.x + 'px;top:' + p.y + 'px"><span class="ws-node-symbol" aria-hidden="true">' + ({ task: node.completed ? '✓' : '□', idea: '◇', routine: '↻' })[node.kind] + '</span><span><strong>' + escape(node.title) + '</strong><small>' + escape(node.meta) + '</small></span></button>'; }).join('') + '</div>' + viewRail(true) + '</div>';
      const canvas = content.querySelector(".ws-canvas");
      let drag;
      canvas.onpointerdown = event => {
        if (event.target.closest("button")) return;
        drag = { x: event.clientX, y: event.clientY, px: pan.x, py: pan.y }; canvas.setPointerCapture(event.pointerId);
      };
      canvas.onpointermove = event => { if (drag) { pan.x = drag.px + event.clientX - drag.x; pan.y = drag.py + event.clientY - drag.y; applyTransform(); } };
      canvas.onpointerup = canvas.onpointercancel = () => { drag = null; };
      canvas.onwheel = event => { event.preventDefault(); const rect = canvas.getBoundingClientRect(); zoom(event.deltaY < 0 ? 1.12 : 1/1.12, event.clientX - rect.left, event.clientY - rect.top); };
      canvas.onkeydown = event => {
        if (event.target !== canvas) return;
        if (["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(event.key)) { event.preventDefault(); pan.x += event.key === "ArrowLeft" ? 40 : event.key === "ArrowRight" ? -40 : 0; pan.y += event.key === "ArrowUp" ? 40 : event.key === "ArrowDown" ? -40 : 0; applyTransform(); }
      };
      applyTransform();
      if (!fitted) requestAnimationFrame(fit);
    }
    content.querySelectorAll("[data-node]").forEach(button => { button.onclick = () => choose(button.dataset.node); button.classList.toggle("is-selected", button.dataset.node === selected); });
    renderDetail();
  }
  function viewRail(withZoom) {
    return '<div class="ws-view-rail" role="group" aria-label="全景显示方式">' +
      '<button type="button" data-view="map" aria-label="Map 关系图" aria-pressed="' + (mode === "map") + '" title="Map">Map</button>' +
      '<button type="button" data-view="list" aria-label="List 列表" aria-pressed="' + (mode === "list") + '" title="List">List</button>' +
      '</div>' + (withZoom ? '<div class="ws-map-tools" role="group" aria-label="地图缩放"><button type="button" id="wsZoomOut" aria-label="缩小" title="缩小">−</button><button type="button" id="wsFit" aria-label="适合画布" title="适合画布">适合</button><button type="button" id="wsZoomIn" aria-label="放大" title="放大">＋</button></div>' : '');
  }
  async function loadRoutines() {
    const activeOwner = owner(), seq = ++request;
    if (!activeOwner) { routines = []; loadError = ""; schedule(); return; }
    loading = true; loadError = ""; schedule();
    try {
      const result = await B.api("/api/routines?day=" + B.dayKey());
      if (seq !== request || owner() !== activeOwner) return;
      routines = result.items || [];
    } catch (error) {
      if (seq !== request || owner() !== activeOwner) return;
      routines = []; loadError = error.status === 401 ? "" : "error";
    } finally { if (seq === request) { loading = false; schedule(); } }
  }
  function mountManage(name) {
    if (!["todo","done","idea","routine"].includes(name)) { tabs.hidden = true; return; }
    manage = name;
    try { sessionStorage.setItem("task-manage-section", name); } catch {}
    const screen = document.getElementById(name + "Screen");
    screen.prepend(tabs); tabs.hidden = false;
    tabs.innerHTML = '<h1>Manage</h1><nav class="ws-manage-tabs" aria-label="管理内容">' + [["todo","To-do"],["done","Done"],["idea","Ideas"],["routine","Routines"]].map(([key,label]) => '<button type="button" data-manage="' + key + '" aria-current="' + (key === name ? 'page' : 'false') + '">' + label + '</button>').join('') + '</nav>';
    tabs.querySelectorAll("[data-manage]").forEach(button => button.onclick = () => navigate("manage", button.dataset.manage));
  }
  function navigate(destination, section) {
    if (destination === "manage") window.showScreen(section || manage);
    else window.showScreen(destination);
  }
  function init() {
    try { const saved = sessionStorage.getItem("task-manage-section"); if (["todo","done","idea","routine"].includes(saved)) manage = saved; } catch {}
    root = document.createElement("section"); root.id = "overviewScreen"; root.className = "screen work hidden ws-overview";
    root.innerHTML = '<header class="ws-heading"><div><h1>Overview</h1></div><button type="button" id="wsOpenManage" class="ws-light-button">＋ 新增</button></header><p id="wsCounts" class="ws-counts"></p>' +
      '<div class="ws-filter-row"><input type="search" id="wsSearch" placeholder="搜索全景" aria-label="搜索全景"><select id="wsKind" aria-label="筛选内容"><option value="all">全部内容</option><option value="task">Tasks</option><option value="idea">Ideas</option><option value="routine">Routines</option></select><label class="ws-show-done"><input type="checkbox" id="wsIncludeDone"><span>Done</span></label></div><div id="wsRoutineStatus" role="status"></div><div id="wsContent"></div><aside id="wsDetail" class="ws-detail" aria-label="内容详情" hidden></aside>';
    document.querySelector(".phone").appendChild(root); screens.overview = root;
    content = root.querySelector("#wsContent"); detail = root.querySelector("#wsDetail");
    tabs = document.createElement("div"); tabs.id = "wsManage";
    todayGlance = document.createElement("div"); todayGlance.id = "wsTodayGlance";
    document.getElementById("calRecords").before(todayGlance);
    B.event.addEventListener("daily-summary", event => {
      const stats = event.detail.stats;
      todayGlance.innerHTML = '<div class="ws-day-stats"><div><strong>' + Number(stats.doneCount || 0) + '</strong>Tasks 完成</div><div><strong>' + Number(stats.ideaCount || 0) + '</strong>Ideas 新增</div><div><strong>' + Number(stats.routineDoneCount || 0) + '</strong>Routines 完成</div></div>';
    });
    B.dates.subscribe("today", () => { todayGlance.textContent = "正在汇总…"; });
    root.querySelector("#wsOpenManage").onclick = () => navigate("manage");
    root.addEventListener("click", event => {
      const view = event.target.closest("[data-view]");
      if (!view) return;
      mode = view.dataset.view;
      render();
      if (mode === "map") requestAnimationFrame(fit);
    });
    root.querySelector("#wsKind").onchange = event => { kind = event.target.value; selected = null; render(); if (mode === "map") requestAnimationFrame(fit); };
    root.querySelector("#wsSearch").oninput = event => { query = event.target.value; schedule(); };
    root.querySelector("#wsIncludeDone").onchange = event => { includeDone = event.target.checked; render(); fit(); };
    root.addEventListener("click", event => {
      if (event.target.closest("#wsZoomIn")) zoom(1.25);
      if (event.target.closest("#wsZoomOut")) zoom(1/1.25);
      if (event.target.closest("#wsFit")) fit();
    });
    const original = window.showScreen;
    window.showScreen = function (name) {
      if (name === "manage") name = manage;
      original(name);
      const active = Object.entries(screens).find(([, screen]) => !screen.classList.contains("hidden"))?.[0];
      mountManage(active);
      if (active === "overview") { render(); if (pan.scale === 1) requestAnimationFrame(fit); }
      document.dispatchEvent(new Event("task-navigation"));
    };
    const observer = new MutationObserver(schedule);
    ["todoTasksView","doneList","ideaList"].forEach(id => observer.observe(document.getElementById(id), { childList: true, subtree: true, characterData: true }));
    B.event.addEventListener("auth", () => { if (owner() !== userKey) { userKey = owner(); selected = null; routines = []; detail.hidden = true; } loadRoutines(); });
    B.event.addEventListener("onboarded", loadRoutines);
    B.event.addEventListener("task-record", loadRoutines);
    B.event.addEventListener("routines-updated", event => { if (owner() && event.detail.day === B.dayKey()) { routines = event.detail.items; schedule(); } });
    addEventListener("resize", () => { if (!root.classList.contains("hidden") && mode === "map") { render(); fit(); } });
    B.workspace = { navigate, refresh: loadRoutines, nodes, fit };
    window.showScreen("overview");
    loadRoutines();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
