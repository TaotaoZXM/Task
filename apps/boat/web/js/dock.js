/* F-S4 floating dock: one AI orb on the left, four active slots and optional Wellness in a glass
   capsule on the right. Loaded as a deferred script (no build step, D1.6).
   The legacy four-tab bar stays in the DOM but is hidden by CSS, so the inline
   navs object, showScreen() and the archived slice tests keep working. */
(function () {
  "use strict";
  var B = (window.Task = window.Task || {});

  var AI_FACE = [
    '<svg class="task-dock-ai-face" viewBox="0 0 72 72" aria-hidden="true">',
    '<defs>',
    '<linearGradient id="taskDockHair" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3c3c3c"/><stop offset="1" stop-color="#252525"/></linearGradient>',
    '<linearGradient id="taskDockShirt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b1b1b1"/><stop offset="1" stop-color="#7a7a7a"/></linearGradient>',
    '</defs>',
    '<path d="M10 72c1-13 10-19 26-19s25 6 26 19z" fill="url(#taskDockShirt)"/>',
    '<path d="M28 54c2 5 5 7 8 7s6-2 8-7" fill="#dfdfdf"/>',
    '<path d="M17 34c0-14 8-23 19-23s19 9 19 23c0 12-2 19-6 24H23c-4-5-6-12-6-24z" fill="url(#taskDockHair)"/>',
    '<ellipse cx="36" cy="34" rx="15.5" ry="17" fill="#e5e5e5"/>',
    '<path d="M20.5 30c1-13 8-19 15.5-19s14.5 6 15.5 19c-3-4-6-6-8-6-3 4-9 6-15 6-3 0-5 1-8 0z" fill="url(#taskDockHair)"/>',
    '<path d="M20.5 27c-2 8-1 17 1 23-5-3-7-11-6-18z" fill="#2b2b2b"/>',
    '<path d="M51.5 27c2 8 1 17-1 23 5-3 7-11 6-18z" fill="#2b2b2b"/>',
    '<ellipse cx="30" cy="35" rx="1.9" ry="2.5" fill="#2d2d2d"/>',
    '<ellipse cx="42" cy="35" rx="1.9" ry="2.5" fill="#2d2d2d"/>',
    '<circle cx="30.6" cy="34.2" r=".7" fill="#fff"/>',
    '<circle cx="42.6" cy="34.2" r=".7" fill="#fff"/>',
    '<ellipse cx="25.5" cy="40" rx="3" ry="1.6" fill="#b4b4b4" opacity=".55"/>',
    '<ellipse cx="46.5" cy="40" rx="3" ry="1.6" fill="#b4b4b4" opacity=".55"/>',
    '<path d="M32.5 42.5c1.6 1.8 5.4 1.8 7 0" stroke="#7e7e7e" stroke-width="1.5" fill="none" stroke-linecap="round"/>',
    '<path d="M27 53l9 8 9-8" stroke="#f0f0f0" stroke-width="2" fill="none" stroke-linecap="round"/>',
    '</svg>'
  ].join("");
  B.aiFace = AI_FACE;

  var ICONS = {
    task: '<rect x="4.5" y="3.5" width="15" height="17" rx="2.5"/><path d="M8.5 8.5h7M8.5 12.5h7M8.5 16.5h3.5"/><path d="M16 16.4l1.3 1.3 2.4-2.5"/>',
    wellness: '<path d="M12 3.2c3.4 4.1 5.4 6.7 5.4 9.3a5.4 5.4 0 0 1-10.8 0c0-2.6 2-5.2 5.4-9.3z"/><path d="M9.4 13.4h1.4l1-1.9 1.3 2.9 1-1.7h1.5"/>',
    idea: '<path d="M9 17h6M9.8 20h4.4"/><path d="M12 3.2a6 6 0 0 0-3.5 10.9c.5.4.8 1 .8 1.7v.2h5.4v-.2c0-.7.3-1.3.8-1.7A6 6 0 0 0 12 3.2z"/>',
    routine: '<rect x="4" y="5.5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8 3.5v4M16 3.5v4"/><path d="M8.6 15l2 2 4-4"/>',
    today: '<circle cx="12" cy="12" r="4"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7"/>'
  };

  var SLOTS = [
    { key: "overview", label: "Overview", screen: "overview" },
    { key: "manage", label: "Manage", screen: "manage" },
    { key: "today", label: "Today", screen: "today" }
  ];

  var SCREEN_TO_SLOT = {
    start: "ai", todo: "manage", taskHub: "manage", overview: "overview", cal: "manage",
    idea: "manage", routine: "manage", today: "today",
    // Task hub's Done sub-page still lives on doneScreen -> highlight Task.
    done: "manage",
    all: "manage"
  };

  function init() {
    ICONS.overview = '<circle cx="12" cy="12" r="3"/><circle cx="5" cy="5" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="19" cy="18" r="2"/><path d="m7 7 3 3m4 0 3-3M10 14l-3 3m7-3 3 3"/>';
    ICONS.manage = ICONS.task;
    ICONS.todo = ICONS.task;
    ICONS.done = '<circle cx="12" cy="12" r="8.5"/><path d="M8 12l2.7 2.7 5.3-5.6"/>';
    var phone = document.querySelector(".phone");
    var legacyNav = document.querySelector(".bottom-nav");
    if (!phone || !legacyNav || document.getElementById("taskDock")) return;

    phone.classList.add("task-dock-on");

    var dock = document.createElement("div");
    dock.id = "taskDock";
    dock.className = "task-dock";
    dock.innerHTML =
      '<button id="taskDockAi" class="task-dock-ai" type="button" aria-label="和 AI 对话">' +
        AI_FACE + '<span class="task-dock-ai-label">AI</span>' +
      '</button>' +
      '<nav class="task-dock-pill" style="grid-template-columns:repeat(' + SLOTS.length + ',minmax(0,1fr))" aria-label="主导航">' +
        SLOTS.map(function (slot) {
          return '<button class="task-dock-item" type="button" data-dock="' + slot.key + '" aria-label="' + slot.label + '">' +
            '<span class="task-dock-ico"><svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[slot.key] + '</svg></span>' +
            '<span>' + slot.label + '</span>' +
            '<span class="task-dock-badge" hidden></span>' +
          '</button>';
        }).join("") +
      '</nav>';
    phone.appendChild(dock);

    var ai = dock.querySelector("#taskDockAi");
    var items = Array.prototype.slice.call(dock.querySelectorAll(".task-dock-item"));

    function go(name) {
      // Leaving any dock destination closes the Task sub-page breadcrumb and
      // the focused feedback view.
      if (B.taskHub && typeof B.taskHub.leave === "function") B.taskHub.leave();
      var start = document.getElementById("startScreen");
      if (start) start.classList.remove("task-subpage-feedback");
      if (B.workspace && name === "manage") B.workspace.navigate("manage");
      else if (typeof window.showScreen === "function") window.showScreen(name);
    }

    ai.addEventListener("click", function () {
      go("start");
      var start = document.getElementById("startScreen");
      if (start) start.scrollTop = start.scrollHeight;
      var input = document.getElementById("taskAssistInput") || document.getElementById("taskChatInput");
      if (input) {
        window.setTimeout(function () {
          try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); }
        }, 60);
      }
    });

    items.forEach(function (item) {
      item.addEventListener("click", function () {
        var slot = SLOTS.filter(function (s) { return s.key === item.dataset.dock; })[0];
        if (!slot) return;
        // Each dock entry resets its module to the PRD default sub-page.
        if (slot.key === "wellness" && B.wellness) B.wellness.enter();
        if (slot.key === "today") {
          // Calendar dates are owned by the existing inline application.
          calViewDate = new Date();
          calSelectedDate = new Date();
        }
        go(slot.screen);
        if (slot.key === "task" && typeof window.showTodoTab === "function") window.showTodoTab("tasks");
      });
    });

    function syncActive() {
      var screens = Array.prototype.slice.call(document.querySelectorAll(".screen"));
      var visible = screens.filter(function (s) { return !s.classList.contains("hidden"); })[0];
      var key = visible ? SCREEN_TO_SLOT[visible.id.replace(/Screen$/, "")] : null;
      // While inside a Task sub-page, keep the Task slot highlighted so the
      // breadcrumb hierarchy wins over the screen-to-slot mapping (the
      // 正反馈 sub-page reuses startScreen, which otherwise maps to AI).
      // The screen-set guard keeps direct showScreen() calls to other
      // screens (e.g. Wellness) correct even if a sub-page was left
      // programmatically without the dock's leave() cleanup.
      var stripped = visible ? visible.id.replace(/Screen$/, "") : null;
      var HUB_SCREEN_KEYS = { todo: 1, done: 1, start: 1 };
      if (B.taskHub && typeof B.taskHub.current === "function" && B.taskHub.current() && stripped && HUB_SCREEN_KEYS[stripped]) key = "manage";
      items.forEach(function (item) {
        var active = item.dataset.dock === key;
        item.classList.toggle("active", active);
        item.setAttribute("aria-current", active ? "page" : "false");
      });
      ai.classList.toggle("active", key === "ai");
    }

    function setBadge(slotKey, text, dot) {
      var item = items.filter(function (i) { return i.dataset.dock === slotKey; })[0];
      var el = item && item.querySelector(".task-dock-badge");
      if (!el) return;
      if (text === null || text === undefined) { el.hidden = true; return; }
      el.hidden = false;
      el.textContent = dot ? "" : String(text);
      el.classList.toggle("dot", Boolean(dot));
    }

    function refreshBadges() {
      var todoCount = document.querySelectorAll("#todoTasksView .task-row").length;
      var doneCount = document.querySelectorAll("#doneList .done-row").length;
      setBadge("manage", todoCount ? String(Math.min(todoCount, 99)) : null, false);
      setBadge("today", doneCount ? "" : null, true);
    }

    // Keep the highlight in step with showScreen() without wrapping it.
    var screenObserver = new MutationObserver(syncActive);
    Array.prototype.slice.call(document.querySelectorAll(".screen")).forEach(function (s) {
      screenObserver.observe(s, { attributes: true, attributeFilter: ["class"] });
    });

    var badgeObserver = new MutationObserver(refreshBadges);
    ["#todoTasksView", "#doneList"].forEach(function (selector) {
      var node = document.querySelector(selector);
      if (node) badgeObserver.observe(node, { childList: true, subtree: true });
    });

    syncActive();
    document.addEventListener("task-navigation", syncActive);
    refreshBadges();

    // These sub-pages used to return to the "模块" hub. That hub is no longer a
    // dock destination (all five destinations are direct now), so return to the
    // conversation instead. The hub screen itself stays in the DOM (Q10).
    ["wellnessBack", "ledgerBack", "routineBack"].forEach(function (id) {
      var back = document.getElementById(id);
      if (!back) return;
      back.textContent = "返回对话";
      back.onclick = null;
      back.addEventListener("click", function () { go("start"); });
    });

    // The account page (export / delete) is no longer one of the five slots,
    // so keep it reachable from the existing appbar account menu.
    var menu = document.getElementById("accountMenu");
    if (menu && !document.getElementById("taskDockMe")) {
      var me = document.createElement("button");
      me.id = "taskDockMe";
      me.type = "button";
      me.textContent = "我的";
      me.addEventListener("click", function (ev) {
        ev.stopPropagation();
        if (typeof window.closeAccountMenu === "function") window.closeAccountMenu();
        go("me");
      });
      menu.appendChild(me);
    }

    B.dock = { setBadge: setBadge, refresh: refreshBadges, sync: syncActive };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
