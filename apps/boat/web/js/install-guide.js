/* UpLoop PWA install guide.
 * Nothing renders until the page calls window.UpLoopInstallGuide.mount().
 * Hidden when already installed (display-mode: standalone) and for 7 days
 * after the user dismisses it.
 */
(function () {
  "use strict";

  var STORAGE_KEY = "uploop.install.dismissed";
  var DISMISS_MS = 7 * 24 * 60 * 60 * 1000;
  var ROOT_ID = "uploop-install-guide";

  var tr = function (key, fallback) {
    return (window.UpLoopI18n && window.UpLoopI18n.t) ? window.UpLoopI18n.t(key, fallback) : fallback;
  };

  if (window.UpLoopI18n && window.UpLoopI18n.register) {
    window.UpLoopI18n.register({
      zh: {
        "install.title": "把 UpLoop 装成 App",
        "install.step.ios": "点底部分享按钮 → 添加到主屏幕",
        "install.step.android": "右上角菜单 → 安装应用",
        "install.step.desktop": "地址栏右侧的安装图标",
        "install.dismiss": "知道了",
        "install.close": "关闭安装提示",
        "install.root": "安装 UpLoop"
      },
      en: {
        "install.title": "Install UpLoop as an app",
        "install.step.ios": "Tap Share → Add to Home Screen",
        "install.step.android": "Menu → Install app",
        "install.step.desktop": "Click the install icon in the address bar",
        "install.dismiss": "Got it",
        "install.close": "Dismiss install prompt",
        "install.root": "Install UpLoop"
      }
    });
  }

  var STEPS = {
    ios: () => tr("install.step.ios", "点底部分享按钮 → 添加到主屏幕"),
    android: () => tr("install.step.android", "右上角菜单 → 安装应用"),
    desktop: () => tr("install.step.desktop", "地址栏右侧的安装图标")
  };

  var mounted = null;
  var sessionDismissed = false;

  function mediaMatches(query) {
    try {
      return typeof window.matchMedia === "function" && window.matchMedia(query).matches;
    } catch (error) {
      return false;
    }
  }

  function isStandalone() {
    return mediaMatches("(display-mode: standalone)") ||
      (window.navigator && window.navigator.standalone === true);
  }

  function userAgent() {
    return (window.navigator && window.navigator.userAgent) || "";
  }

  function isIosDevice() {
    var nav = window.navigator || {};
    if (/iPad|iPhone|iPod/.test(userAgent())) return true;
    /* iPadOS 13+ reports MacIntel, so touch support is the reliable signal. */
    return nav.platform === "MacIntel" &&
      typeof nav.maxTouchPoints === "number" && nav.maxTouchPoints > 1;
  }

  function isIosSafari() {
    var ua = userAgent();
    if (!isIosDevice()) return false;
    if (!/Safari\//.test(ua)) return false;
    return !/(CriOS|FxiOS|EdgiOS|OPiOS|Chrome\/)/.test(ua);
  }

  function isAndroidChrome() {
    var ua = userAgent();
    return /Android/i.test(ua) && /Chrome\//.test(ua) &&
      !/(EdgA|OPR|SamsungBrowser|Firefox)/.test(ua);
  }

  function isDesktopChromium() {
    var ua = userAgent();
    if (isIosDevice() || /Android/i.test(ua)) return false;
    if (!/(Windows NT|Macintosh|X11|CrOS)/.test(ua)) return false;
    if (/OPR\//.test(ua)) return false;
    return /(Edg|Chrome|Chromium)\//.test(ua);
  }

  function detectPlatform() {
    if (isIosSafari()) return "ios";
    if (isAndroidChrome()) return "android";
    if (isDesktopChromium()) return "desktop";
    return null;
  }

  function dismissedAt() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return 0;
      var value = Number(raw);
      /* An unreadable legacy value still means "dismissed". */
      return Number.isFinite(value) ? value : Date.now();
    } catch (error) {
      return 0;
    }
  }

  function isDismissed() {
    if (sessionDismissed) return true;
    var stamp = dismissedAt();
    return stamp > 0 && Date.now() - stamp < DISMISS_MS;
  }

  function rememberDismissal() {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(Date.now()));
    } catch (error) {
      /* Storage may be unavailable (private mode); the session flag still holds. */
    }
  }

  function buildCard(platform) {
    var root = document.createElement("aside");
    root.id = ROOT_ID;
    root.className = "uploop-install";
    root.setAttribute("role", "complementary");
    root.setAttribute("aria-label", tr("install.root", "安装 UpLoop"));
    root.setAttribute("data-platform", platform);

    var card = document.createElement("div");
    card.className = "uploop-install-card";

    var close = document.createElement("button");
    close.type = "button";
    close.className = "uploop-install-close";
    close.setAttribute("aria-label", tr("install.close", "关闭安装提示"));
    close.textContent = "×";

    var head = document.createElement("div");
    head.className = "uploop-install-head";

    var icon = document.createElement("span");
    icon.className = "uploop-install-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
      'stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v11"/>' +
      '<path d="m8 10 4 4 4-4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>';

    var copy = document.createElement("div");
    copy.className = "uploop-install-copy";

    var title = document.createElement("h2");
    title.className = "uploop-install-title";
    title.textContent = tr("install.title", "把 UpLoop 装成 App");

    var step = document.createElement("p");
    step.className = "uploop-install-step";
    step.textContent = STEPS[platform]();

    copy.appendChild(title);
    copy.appendChild(step);
    head.appendChild(icon);
    head.appendChild(copy);

    var primary = document.createElement("button");
    primary.type = "button";
    primary.className = "uploop-install-primary";
    primary.textContent = tr("install.dismiss", "知道了");

    card.appendChild(close);
    card.appendChild(head);
    card.appendChild(primary);
    root.appendChild(card);

    var removed = false;
    function dismiss() {
      if (removed) return;
      removed = true;
      sessionDismissed = true;
      rememberDismissal();
      root.classList.add("is-leaving");
      window.setTimeout(function () {
        if (root.parentNode) root.parentNode.removeChild(root);
        if (mounted === root) mounted = null;
      }, 180);
    }

    close.addEventListener("click", dismiss);
    primary.addEventListener("click", dismiss);
    return root;
  }

  function mount() {
    if (isStandalone() || isDismissed()) return null;
    if (mounted && mounted.parentNode) return mounted;

    var platform = detectPlatform();
    if (!platform) return null;

    if (!document.body) {
      document.addEventListener("DOMContentLoaded", function () { mount(); }, { once: true });
      return null;
    }

    var existing = document.getElementById(ROOT_ID);
    if (existing) {
      mounted = existing;
      return existing;
    }

    mounted = buildCard(platform);
    document.body.appendChild(mounted);
    return mounted;
  }

  if (window.UpLoopI18n && window.UpLoopI18n.onChange) {
    window.UpLoopI18n.onChange(function () {
      var node = document.getElementById(ROOT_ID);
      if (!node) return;
      var t = node.querySelector(".uploop-install-title");
      if (t) t.textContent = tr("install.title", "把 UpLoop 装成 App");
      var stepEl = node.querySelector(".uploop-install-step");
      var platform = node.getAttribute("data-platform") || "desktop";
      if (stepEl && STEPS[platform]) stepEl.textContent = STEPS[platform]();
      var primary = node.querySelector(".uploop-install-primary");
      if (primary) primary.textContent = tr("install.dismiss", "知道了");
      var closeBtn = node.querySelector(".uploop-install-close");
      if (closeBtn) closeBtn.setAttribute("aria-label", tr("install.close", "关闭安装提示"));
    });
  }

  window.UpLoopInstallGuide = { mount: mount };
})();
