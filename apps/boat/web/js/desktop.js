/* 桌面端外壳：≥1024px 时把手机外框变成宽屏布局，左侧加导航栏。
   页面本身不重写——同一套 DOM 与状态，只换排版和导航位置。 */
(function () {
  "use strict";
  var BREAKPOINT = 1024;
  var tr = function (key, fallback) {
    return (window.UpLoopI18n && window.UpLoopI18n.t) ? window.UpLoopI18n.t(key, fallback) : fallback;
  };

  var NAV = [
    { screen: "start", key: "nav.ai", label: "AI", icon: "◍" },
    { screen: "plan", key: "nav.plan", label: "Plan", icon: "▤" },
    { screen: "manage", key: "nav.task", label: "Task", icon: "☰" },
    { screen: "today", key: "nav.review", label: "Review", icon: "◎" }
  ];

  var sidebar = null;
  var items = [];

  function isDesktop() {
    return window.innerWidth >= BREAKPOINT;
  }

  function go(screen) {
    if (screen === "manage" && window.Task && window.Task.workspace && typeof window.Task.workspace.navigate === "function") {
      // 桌面端直接进时间线（右侧详情栏才有意义），手机端保持默认「今天」
      window.Task.workspace.navigate("manage", "all", true);
      return;
    }
    if (typeof window.showScreen === "function") window.showScreen(screen);
  }

  function renderLabels() {
    if (!sidebar) return;
    items.forEach(function (button) {
      var item = NAV.filter(function (nav) { return nav.screen === button.getAttribute("data-desktop-nav"); })[0];
      if (!item) return;
      var label = tr(item.key, item.label);
      var span = button.querySelector("[data-nav-label]");
      if (span) span.textContent = label;
      button.setAttribute("aria-label", label);
    });
  }

  function syncActive() {
    if (!sidebar) return;
    var visible = Array.prototype.slice.call(document.querySelectorAll(".screen")).filter(function (screen) {
      return !screen.classList.contains("hidden");
    })[0];
    if (!visible) return;
    var id = visible.id.replace(/Screen$/, "");
    var map = { start: "start", plan: "plan", schedule: "plan", weekPlan: "plan", manage: "manage", home: "manage", all: "manage", todo: "manage", done: "manage", routine: "manage", today: "today", cal: "today", overview: "plan" };
    var active = map[id] || "";
    items.forEach(function (button) {
      var on = button.getAttribute("data-desktop-nav") === active;
      button.classList.toggle("is-active", on);
      button.setAttribute("aria-current", on ? "page" : "false");
    });
  }

  function build() {
    var phone = document.querySelector(".phone");
    if (!phone || sidebar) return;

    var main = document.createElement("main");
    main.className = "app-main";
    phone.parentNode.insertBefore(main, phone);
    main.appendChild(phone);

    sidebar = document.createElement("aside");
    sidebar.className = "app-sidebar";
    sidebar.innerHTML =
      '<div class="aside-brand">UpLoop</div>' +
      '<nav class="aside-nav" aria-label="' + tr("nav.main", "主导航") + '">' +
      NAV.map(function (item) {
        return '<button type="button" class="aside-item" data-desktop-nav="' + item.screen + '">' +
          '<i aria-hidden="true">' + item.icon + '</i><span data-nav-label>' + tr(item.key, item.label) + "</span></button>";
      }).join("") +
      "</nav>" +
      '<div class="aside-foot"><button type="button" class="aside-account" id="asideAccount">' + tr("common.account", "账户") + "</button></div>";
    document.body.insertBefore(sidebar, main);

    items = Array.prototype.slice.call(sidebar.querySelectorAll("[data-desktop-nav]"));
    items.forEach(function (button) {
      button.addEventListener("click", function () {
        go(button.getAttribute("data-desktop-nav"));
      });
    });
    var account = sidebar.querySelector("#asideAccount");
    if (account) account.addEventListener("click", function () {
      var target = document.getElementById("accountButton");
      if (target) target.click();
    });

    var observer = new MutationObserver(syncActive);
    Array.prototype.slice.call(document.querySelectorAll(".screen")).forEach(function (screen) {
      observer.observe(screen, { attributes: true, attributeFilter: ["class"] });
    });
    document.addEventListener("task-navigation", syncActive);

    document.addEventListener("keydown", function (event) {
      if (!isDesktop()) return;
      var tag = (event.target.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || event.target.isContentEditable) return;
      var index = Number(event.key);
      if (index >= 1 && index <= NAV.length) go(NAV[index - 1].screen);
    });

    if (window.UpLoopI18n && window.UpLoopI18n.onChange) window.UpLoopI18n.onChange(function () {
      renderLabels();
      if (account) account.textContent = tr("common.account", "账户");
      sidebar.querySelector(".aside-nav").setAttribute("aria-label", tr("nav.main", "主导航"));
    });
  }

  function applyLayout() {
    var desktop = isDesktop();
    document.body.classList.toggle("layout-desktop", desktop);
    if (desktop && !sidebar) build();
    if (desktop) syncActive();
  }

  function init() {
    applyLayout();
    window.addEventListener("resize", function () {
      var desktop = isDesktop();
      if (desktop === document.body.classList.contains("layout-desktop")) return;
      applyLayout();
    });
    if (document.readyState !== "loading") requestAnimationFrame(applyLayout);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
