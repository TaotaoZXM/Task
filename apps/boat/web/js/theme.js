/* UpLoop theme picker: six palettes from the app icon's E series (vivid + white shadow).
   The default "lime" matches the shipped app icon; the choice is stored in localStorage
   (task.theme) and re-applied before first paint by a tiny inline script in <head>.
   The AI face keeps the icon lime on purpose: it is the brand mark, like a logo. */
(function () {
  "use strict";
  var B = (window.Task = window.Task || {});
  var KEY = "task.theme";

  var THEMES = [
    { key: "lime",   name: "荧光绿", meta: "#CBF53A", dot: "#cbf53a" },
    { key: "lemon",  name: "柠檬黄", meta: "#FFD84A", dot: "#ffd84a" },
    { key: "cyan",   name: "电光青", meta: "#45E1E8", dot: "#45e1e8" },
    { key: "peach",  name: "蜜桃橙", meta: "#FF9C68", dot: "#ff9c68" },
    { key: "candy",  name: "糖果粉", meta: "#FF8FB6", dot: "#ff8fb6" },
    { key: "violet", name: "亮紫",   meta: "#B47CFF", dot: "#b47cff" }
  ];

  function read() {
    var v = null;
    try { v = localStorage.getItem(KEY); } catch (e) { /* storage blocked */ }
    return THEMES.some(function (t) { return t.key === v; }) ? v : "lime";
  }

  function metaTag() {
    var m = document.querySelector('meta[name="theme-color"]');
    if (!m) {
      m = document.createElement("meta");
      m.setAttribute("name", "theme-color");
      document.head.appendChild(m);
    }
    return m;
  }

  function theme(key) {
    for (var i = 0; i < THEMES.length; i++) if (THEMES[i].key === key) return THEMES[i];
    return THEMES[0];
  }

  function paintMenu() {
    var menu = document.getElementById("themeMenu");
    if (!menu) return;
    var cur = read();
    Array.prototype.forEach.call(menu.querySelectorAll(".theme-option"), function (b) {
      b.setAttribute("aria-checked", String(b.dataset.theme === cur));
    });
  }

  function apply(key, save) {
    if (!THEMES.some(function (t) { return t.key === key; })) return;
    document.documentElement.setAttribute("data-theme", key);
    metaTag().setAttribute("content", theme(key).meta);
    if (save !== false) {
      try { localStorage.setItem(KEY, key); } catch (e) { /* storage blocked */ }
    }
    paintMenu();
    document.dispatchEvent(new CustomEvent("task-theme", { detail: { theme: key } }));
  }

  /* ---------- appbar entry: a dot button next to 账户, opening a small palette panel ---------- */
  function build() {
    var bar = document.querySelector(".appbar");
    var account = document.getElementById("accountButton");
    if (!bar || !account || document.getElementById("themeButton")) return;

    var btn = document.createElement("button");
    btn.id = "themeButton";
    btn.type = "button";
    btn.className = "theme-button";
    btn.setAttribute("aria-label", "选择主题色");
    btn.setAttribute("aria-haspopup", "true");
    btn.innerHTML = '<span class="theme-dot" aria-hidden="true"></span><span>主题</span>';

    var menu = document.createElement("div");
    menu.id = "themeMenu";
    menu.className = "theme-menu hidden";
    menu.setAttribute("role", "radiogroup");
    menu.setAttribute("aria-label", "主题色");
    menu.innerHTML = '<p class="theme-menu-head">主题色</p><div class="theme-menu-grid">' +
      THEMES.map(function (t) {
        return '<button type="button" class="theme-option" role="radio" data-theme="' + t.key + '" aria-checked="false">' +
          '<span class="theme-dot" style="background:' + t.dot + '" aria-hidden="true"></span>' +
          "<span>" + t.name + "</span></button>";
      }).join("") + "</div>";

    bar.appendChild(menu);
    account.parentNode.insertBefore(btn, account);

    btn.addEventListener("click", function (ev) {
      ev.stopPropagation();
      menu.classList.toggle("hidden");
      if (!menu.classList.contains("hidden")) paintMenu();
    });

    menu.addEventListener("click", function (ev) {
      var pick = ev.target.closest && ev.target.closest(".theme-option");
      if (!pick) return;
      ev.stopPropagation();
      apply(pick.dataset.theme);
      menu.classList.add("hidden");
    });

    document.addEventListener("click", function (ev) {
      if (menu.classList.contains("hidden")) return;
      if (ev.target.closest && (ev.target.closest("#themeMenu") || ev.target.closest("#themeButton"))) return;
      menu.classList.add("hidden");
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { apply(read(), false); build(); });
  } else {
    apply(read(), false);
    build();
  }

  B.theme = { list: THEMES, current: read, apply: apply };
})();
