/* Task hub: a three-cell grid (To-do / Done / 正反馈) that stays mounted
   at the top of whichever sub-page is open, mirroring the reference layout of
   "grid card + content below". The requested default when tapping Task in the
   dock is the FIRST sub-page (To-do); the old standalone hub screen and the
   "今天" summary card are gone. No existing DOM node is moved: each cell routes
   to the screen/tab that already owns that feature. Deferred script, no build
   step (D1.6). */
(function () {
  "use strict";
  var B = (window.BOAT = window.BOAT || {});

  var ICONS = {
    todo: '<rect x="4.5" y="3.5" width="15" height="17" rx="2.5"/><path d="M8.5 8.5h7M8.5 12.5h7M8.5 16.5h3.5"/><path d="M16 16.4l1.3 1.3 2.4-2.5"/>',
    done: '<circle cx="12" cy="12" r="8.5"/><path d="M8 12.2l2.7 2.7 5.3-5.6"/>',
    ideas: '<path d="M9 17h6M9.8 20h4.4"/><path d="M12 3.2a6 6 0 0 0-3.5 10.9c.5.4.8 1 .8 1.7v.2h5.4v-.2c0-.7.3-1.3.8-1.7A6 6 0 0 0 12 3.2z"/>',
    feedback: '<path d="M12 20.5s-7.5-4.4-7.5-9.4a4.2 4.2 0 0 1 7.5-2.6 4.2 4.2 0 0 1 7.5 2.6c0 5-7.5 9.4-7.5 9.4z"/><path d="M9.5 11.5h1.3l.9-1.5 1.1 2.6.9-1.4h1.3"/>'
  };

  var SUBS = [
    { key: "todo", label: "To-do", tone: "green", screen: "todoScreen" },
    { key: "done", label: "Done", tone: "blue", screen: "doneScreen" },
    { key: "feedback", label: "正反馈", tone: "violet", screen: "startScreen" }
  ];

  var COUNT_SELECTORS = {
    todo: "#todoTasksView .task-row",
    done: "#doneList .done-row",
    ideas: "#ideaList .idea-row",
    feedback: "#feedbackList .feedback-row"
  };

  var current = null;
  var feedbackWasHidden = true;
  var grid = null;

  function go(name) {
    if (typeof window.showScreen === "function") window.showScreen(name);
  }

  function count(selector) {
    return document.querySelectorAll(selector).length;
  }

  /** The To-do screen header is shared by two sub-pages; relabel it for 灵感. */
  function setTodoHead(ideas) {
    if (!setTodoHead.cache) {
      var h1 = document.querySelector("#todoScreen .work-head h1");
      if (!h1) return;
      var eyebrow = document.querySelector("#todoScreen .work-head .eyebrow");
      setTodoHead.cache = { h1: h1, eyebrow: eyebrow, title: h1.textContent, eyebrowText: eyebrow ? eyebrow.textContent : "" };
    }
    var c = setTodoHead.cache;
    c.h1.textContent = ideas ? "灵感" : c.title;
    if (c.eyebrow) c.eyebrow.textContent = ideas ? "IDEAS" : c.eyebrowText;
  }

  function refreshCounts() {
    var totals = {};
    SUBS.forEach(function (sub) { totals[sub.key] = count(COUNT_SELECTORS[sub.key]); });
    // Keep the legacy tab counters in step with the grid, so both surfaces
    // report the same numbers.
    [
      ["#todoTabCount", totals.todo],
      ["#todoIdeasTab span", totals.ideas],
      ["#completedTabCount", totals.done]
    ].forEach(function (pair) {
      var el = document.querySelector(pair[0]);
      if (el) el.textContent = String(pair[1]);
    });
    if (!grid) return;
    SUBS.forEach(function (sub) {
      var badge = grid.querySelector('[data-hub="' + sub.key + '"] .boat-task-count');
      if (badge) {
        badge.hidden = totals[sub.key] === 0;
        badge.textContent = String(Math.min(totals[sub.key], 99));
      }
    });
  }

  /** Mount the grid as the FIRST element of the sub-page screen: nothing of
   *  the sub-page (title, intro, tabs, list) may render above it. */
  function mountGrid(screenId) {
    var screen = document.getElementById(screenId);
    if (!screen) return;
    if (grid.parentElement !== screen) screen.insertBefore(grid, screen.firstChild);
    grid.style.display = "";
  }

  /** Clear all sub-page decoration. Safe to call repeatedly. */
  function leave() {
    current = null;
    setTodoHead(false);
    var start = document.getElementById("startScreen");
    if (start) start.classList.remove("boat-subpage-feedback");
    var feedback = document.getElementById("feedbackBlock");
    if (feedback && feedbackWasHidden) feedback.classList.add("hidden");
    // The grid belongs to the Task sub-pages only — hide it on leave, or it
    // would leak into whichever screen it was last mounted on (e.g. the chat
    // home, which the 正反馈 sub-page reuses).
    if (grid) grid.style.display = "none";
    document.dispatchEvent(new Event("boat-task-view"));
    if (grid) {
      grid.querySelectorAll(".boat-task-cell").forEach(function (cell) { cell.classList.remove("active"); });
    }
  }

  function enter(key) {
    var sub = SUBS.filter(function (s) { return s.key === key; })[0];
    if (!sub) return;
    leave();
    current = key;
    var feedback = document.getElementById("feedbackBlock");
    feedbackWasHidden = feedback ? feedback.classList.contains("hidden") : true;

    if (key === "todo" || key === "ideas") {
      go("todo");
      setTodoHead(key === "ideas");
      if (typeof window.showTodoTab === "function") window.showTodoTab(key === "ideas" ? "ideas" : "tasks");
    } else if (key === "done") {
      go("done");
    } else {
      go("start");
      var start = document.getElementById("startScreen");
      if (start) start.classList.add("boat-subpage-feedback");
      if (feedback) feedback.classList.remove("hidden");
      if (start) start.scrollTop = start.scrollHeight;
    }

    mountGrid(sub.screen);
    document.dispatchEvent(new Event("boat-task-view"));
    var cell = grid.querySelector('[data-hub="' + key + '"]');
    if (cell) cell.classList.add("active");
    refreshCounts();
  }

  function init() {
    var phone = document.querySelector(".phone");
    if (!phone || document.getElementById("boatTaskGrid")) return;

    grid = document.createElement("div");
    grid.id = "boatTaskGrid";
    grid.className = "boat-task-grid";
    grid.setAttribute("role", "tablist");
    grid.setAttribute("aria-label", "任务子页面");
    grid.innerHTML = SUBS.map(function (sub) {
      return '<button class="boat-task-cell" type="button" role="tab" aria-selected="false" data-hub="' + sub.key + '" aria-label="' + sub.label + '">' +
        '<span class="boat-task-ico tone-' + sub.tone + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[sub.key] + '</svg></span>' +
        '<span class="boat-task-label">' + sub.label + '</span>' +
        '<span class="boat-task-count" hidden></span>' +
      '</button>';
    }).join("");
    grid.style.display = "none";
    phone.appendChild(grid);

    grid.querySelectorAll(".boat-task-cell").forEach(function (cell) {
      cell.addEventListener("click", function () { enter(cell.dataset.hub); });
    });

    // Keep in-page entry points consistent with the new hierarchy. The
    // feedback tile no longer exists (removed from the chat home), so this
    // binding is simply skipped.
    var bind = function (id, key) {
      var el = document.getElementById(id);
      if (el) el.onclick = function () { enter(key); };
    };
    bind("openDoneFromTodo", "done");
    bind("todoTasksTab", "todo");
    var ideasLink = document.getElementById("todoIdeasTab");
    if (ideasLink) ideasLink.onclick = function () { go("idea"); };
    bind("feedbackTile", "feedback");

    // Counts come from the real DOM, so imported/local state stays in sync.
    var observer = new MutationObserver(refreshCounts);
    ["#todoTasksView", "#doneList", "#ideaList", "#feedbackList"].forEach(function (selector) {
      var node = document.querySelector(selector);
      if (node) observer.observe(node, { childList: true, subtree: true });
    });

    refreshCounts();
    B.taskHub = {
      open: function () { enter(SUBS[0].key); },
      enter: enter,
      leave: leave,
      refresh: refreshCounts,
      current: function () { return current; }
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
