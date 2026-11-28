/* UpLoop i18n core: 中文 / English.
   Usage:
     window.UpLoopI18n.t("nav.plan")            -> 当前语言文案（找不到返回 key）
     window.UpLoopI18n.t("x.y", "原文")          -> 找不到时回退到原文
     window.UpLoopI18n.register({ zh: {...}, en: {...} })  // 各模块可追加词条
     window.UpLoopI18n.setLang("en")             // 持久化 + 自动重绘 data-i18n 节点
   页面静态文案用 data-i18n / data-i18n-ph / data-i18n-aria 标注即可。 */
(function () {
  "use strict";
  var STORAGE_KEY = "uploop.lang";
  var listeners = [];
  var dict = { zh: {}, en: {} };
  var lang = "zh";

  var CORE = {
    zh: {
      "nav.main": "主导航",
      "nav.ai": "AI",
      "nav.plan": "Plan",
      "nav.task": "Task",
      "nav.review": "Review",
      "nav.home": "Plan",
      "nav.today": "Review",
      "common.done": "知道了",
      "common.cancel": "取消",
      "common.save": "保存",
      "common.close": "关闭",
      "common.account": "账户",
      "common.signOut": "退出登录",
      "common.language": "语言",
      "common.add": "新增",
      "ws.today": "今天",
      "ws.todo": "To-do",
      "ws.done": "Done",
      "ws.checklist": "Checklist",
      "plan.greeting": "现在状态如何，<br><span>要不要先开始？</span>",
      "plan.placeholder": "说一句想做的事，或直接打字",
      "task.title": "My Tasks",
      "idea.intro": "先记下来，之后再安排",
      "idea.placeholder": "刚刚想到什么？",
      "idea.save": "保存灵感",
      "done.addEvent": "＋ 新增完成事件",
      "done.lede": "回看已经完成的事，也可以补记一件小事。",
      "done.tasks": "已完成任务",
      "done.reviews": "任务复盘",
      "done.project": "项目",
      "done.history": "查看过往完成任务",
      "delete.title": "确认删除",
      "delete.close": "关闭删除确认",
      "delete.lede": "删除后无法恢复，确认删除这项内容吗？",
      "delete.confirm": "确认删除",
      "auth.close": "关闭账户弹窗",
      "auth.lede": "登录后，任务会在不同浏览器和设备间保持同步",
      "auth.email": "邮箱",
      "auth.password": "密码",
      "auth.passwordHint": "至少 8 位",
      "auth.submit": "登录",
      "auth.username": "用户名",
      "auth.usernameHint": "怎么称呼你",
      "auth.finish": "完成",
      "auth.signup": "创建新账号",
      "auth.reset": "发送密码重置邮件",
      "auth.signupTitle": "创建 UpLoop 账号",
      "auth.signinTitle": "登录 UpLoop",
      "plan.title": "Plan",
      "review.title": "Review",
      "review.lede": "回看记录，也看见自己做到了什么。",
      "review.prevMonth": "上个月",
      "review.nextMonth": "下个月",
      "review.selected": "这一天留下的记录",
      "review.wd0": "日", "review.wd1": "一", "review.wd2": "二", "review.wd3": "三",
      "review.wd4": "四", "review.wd5": "五", "review.wd6": "六"
    },
    en: {
      "nav.main": "Main navigation",
      "nav.ai": "AI",
      "nav.plan": "Plan",
      "nav.task": "Task",
      "nav.review": "Review",
      "nav.home": "Plan",
      "nav.today": "Review",
      "common.done": "Got it",
      "common.cancel": "Cancel",
      "common.save": "Save",
      "common.close": "Close",
      "common.account": "Account",
      "common.signOut": "Sign out",
      "common.language": "Language",
      "common.add": "Add",
      "ws.today": "Today",
      "ws.todo": "To-do",
      "ws.done": "Done",
      "ws.checklist": "Checklist",
      "plan.greeting": "How's it going,<br><span>shall we start?</span>",
      "plan.placeholder": "Say what you want to get done, or type it",
      "task.title": "My Tasks",
      "idea.intro": "Save it now, plan it later",
      "idea.placeholder": "What just came to mind?",
      "idea.save": "Save idea",
      "done.addEvent": "+ Log a completion",
      "done.lede": "Look back at what you finished, or log a small one.",
      "done.tasks": "Completed",
      "done.reviews": "Reviews",
      "done.project": "Project",
      "done.history": "View past completions",
      "delete.title": "Delete this?",
      "delete.close": "Close delete dialog",
      "delete.lede": "This cannot be undone. Delete it?",
      "delete.confirm": "Delete",
      "auth.close": "Close account dialog",
      "auth.lede": "Sign in to keep your tasks in sync across devices",
      "auth.email": "Email",
      "auth.password": "Password",
      "auth.passwordHint": "At least 8 characters",
      "auth.submit": "Sign in",
      "auth.username": "Username",
      "auth.usernameHint": "What should we call you",
      "auth.finish": "Done",
      "auth.signup": "Create account",
      "auth.reset": "Email me a reset link",
      "auth.signupTitle": "Create an UpLoop account",
      "auth.signinTitle": "Sign in to UpLoop",
      "plan.title": "Plan",
      "review.title": "Review",
      "review.lede": "Look back at your day, and see what you got done.",
      "review.prevMonth": "Previous month",
      "review.nextMonth": "Next month",
      "review.selected": "What you left on this day",
      "review.wd0": "S", "review.wd1": "M", "review.wd2": "T", "review.wd3": "W",
      "review.wd4": "T", "review.wd5": "F", "review.wd6": "S"
    }
  };

  function merge(target, source) {
    if (!source) return;
    for (var k in source) {
      if (Object.prototype.hasOwnProperty.call(source, k)) target[k] = source[k];
    }
  }

  function detect() {
    try {
      var q = new URLSearchParams(window.location.search).get("lang");
      if (q === "en" || q === "zh") return q;
    } catch (e) {}
    try {
      var saved = localStorage.getItem(STORAGE_KEY);
      if (saved === "zh" || saved === "en") return saved;
    } catch (e) {}
    var nav = (navigator.language || "zh").toLowerCase();
    return nav.indexOf("zh") === 0 ? "zh" : "en";
  }

  function t(key, fallback) {
    var table = dict[lang] || {};
    if (Object.prototype.hasOwnProperty.call(table, key)) return table[key];
    var zh = dict.zh || {};
    if (Object.prototype.hasOwnProperty.call(zh, key)) return zh[key];
    return fallback == null ? key : fallback;
  }

  function apply(root) {
    var scope = root || document;
    var nodes = scope.querySelectorAll("[data-i18n]");
    for (var i = 0; i < nodes.length; i++) {
      var key = nodes[i].getAttribute("data-i18n");
      var html = t(key, nodes[i].getAttribute("data-i18n-fallback"));
      if (html != null) nodes[i].innerHTML = html;
    }
    var phs = scope.querySelectorAll("[data-i18n-ph]");
    for (var j = 0; j < phs.length; j++) {
      phs[j].setAttribute("placeholder", t(phs[j].getAttribute("data-i18n-ph"), phs[j].getAttribute("placeholder")));
    }
    var ars = scope.querySelectorAll("[data-i18n-aria]");
    for (var m = 0; m < ars.length; m++) {
      ars[m].setAttribute("aria-label", t(ars[m].getAttribute("data-i18n-aria"), ars[m].getAttribute("aria-label")));
    }
    var titles = scope.querySelectorAll("[data-i18n-title]");
    for (var n = 0; n < titles.length; n++) {
      titles[n].setAttribute("title", t(titles[n].getAttribute("data-i18n-title"), titles[n].getAttribute("title")));
    }
  }

  function setLang(next, opts) {
    if (next !== "en" && next !== "zh") return;
    if (next === lang && !(opts && opts.force)) {
      apply();
      return;
    }
    lang = next;
    try { localStorage.setItem(STORAGE_KEY, lang); } catch (e) {}
    document.documentElement.setAttribute("lang", lang === "zh" ? "zh-CN" : "en");
    document.documentElement.setAttribute("data-lang", lang);
    apply();
    for (var i = 0; i < listeners.length; i++) {
      try { listeners[i](lang); } catch (e) {}
    }
  }

  function onChange(fn) {
    if (typeof fn === "function") listeners.push(fn);
  }

  function register(entries) {
    if (!entries) return;
    merge(dict.zh, entries.zh);
    merge(dict.en, entries.en);
  }

  merge(dict.zh, CORE.zh);
  merge(dict.en, CORE.en);
  lang = detect();
  document.documentElement.setAttribute("lang", lang === "zh" ? "zh-CN" : "en");
  document.documentElement.setAttribute("data-lang", lang);

  window.UpLoopI18n = {
    t: t,
    apply: apply,
    setLang: setLang,
    getLang: function () { return lang; },
    onChange: onChange,
    register: register
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { apply(); });
  } else {
    apply();
  }
})();
