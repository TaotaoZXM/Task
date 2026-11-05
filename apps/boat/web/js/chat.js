/* WP2.1 / F-S3: keep the existing 轻启动 block, add a message stream + fixed
   input below it. VOICE/microphone is intentionally absent (PRD: hidden until
   implemented). No usage / quota / RMB text anywhere in this file. */
(function () {
  "use strict";
  const B = (window.BOAT = window.BOAT || {});
  const api = B.api || async function (path, options) {
    const opts = options || {};
    const response = await fetch(btUrl(path), Object.assign({}, opts, { credentials: "same-origin", headers: Object.assign({ "Content-Type": "application/json" }, opts.headers || {}) }));
    const data = await response.json().catch(function () { return {}; });
    if (!response.ok) { const e = new Error(data.message || data.error || "请求失败"); e.status = response.status; e.code = data.error; throw e; }
    return data;
  };
  const escape = B.escape || function (v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  const emit = B.emit || function () {};

  let list = null;
  let input = null;
  let busy = false;

  function cardText(card) {
    const type = card && card.type;
    if (type === "food") return "饮食 · 约 " + escape(card.kcal) + " kcal" + (card.estimated ? " · 估算" : "");
    if (type === "water") return "喝水 · " + escape(card.water_ml) + " ml";
    if (type === "sleep") return "睡眠 · " + escape(card.minutes == null ? "已记录" : card.minutes + " 分钟");
    if (type === "exercise") return "运动 · " + escape(card.text || "") + " · " + escape(card.kcal) + " kcal" + (card.estimated ? " · 估算" : "");
    if (type === "expense") return "开销 · " + escape(card.text || "");
    if (type === "tasks") return "可以先从这些里挑一件：" + escape(card.text || "");
    if (type === "focus") return "专注 · " + escape(card.text || "");
    if (type === "routine") return "Routine · " + escape(card.text || "");
    if (type === "report") return "今日战报 · " + escape(card.text || "");
    if (type === "task") return "任务 · " + escape(card.text || "");
    return escape(card && card.text ? card.text : "");
  }

  function appendMessage(role, text, cards, hint) {
    if (!list) return;
    const row = document.createElement("div");
    row.className = "boat-msg " + (role === "user" ? "user" : "assistant");
    row.textContent = text;
    (cards || []).forEach(function (card) {
      const box = document.createElement("div");
      box.className = "boat-card";
      box.textContent = cardText(card);
      if ((card.type === "tasks" || card.type === "focus" || card.type === "task") && B.focus && B.focus.start) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "og-action";
        button.textContent = "开专注";
        button.addEventListener("click", function () { B.focus.start(); });
        box.appendChild(button);
      }
      row.appendChild(box);
    });
    if (hint) {
      const small = document.createElement("small");
      small.textContent = hint;
      row.appendChild(small);
    }
    list.appendChild(row);
    list.scrollTop = list.scrollHeight;
  }

  async function loadHistory() {
    try {
      const data = await api("/api/messages");
      (data.messages || []).forEach(function (message) {
        const cards = message.meta && message.meta.cards ? message.meta.cards : [];
        appendMessage(message.role, message.content, cards);
      });
    } catch (error) {
      if (error.status === 401) return;
    }
  }

  async function maybeRemind() {
    const key = "boat-review-reminder-" + (B.dayKey ? B.dayKey() : new Date().toISOString().slice(0, 10));
    if (localStorage.getItem(key)) return;
    try {
      const data = await api("/api/report/reminder");
      if (data.shouldRemind) {
        appendMessage("assistant", "今天还没写战报。想回看一下的话，可以说「战报」，或者打开记录页看看。", [], "应用内提醒");
        localStorage.setItem(key, "1");
      }
    } catch (error) { /* reminder is optional */ }
  }

  async function send() {
    if (busy || !input) return;
    const text = input.value.trim();
    if (!text) return;
    if (typeof window.requireAccount === "function" && !window.requireAccount()) return;
    busy = true;
    input.value = "";
    appendMessage("user", text, []);
    try {
      const result = await api("/api/chat", { method: "POST", body: JSON.stringify({ text: text }) });
      appendMessage("assistant", result.reply || "记下了。", result.cards || []);
      emit("boat-record", result);
    } catch (error) {
      if (error.code === "onboarding_required" || error.code === "cloud_consent_required") emit("onboarding-required");
      appendMessage("assistant", error.message || "这句话没记上，稍后再试一次。", []);
    } finally {
      busy = false;
      input.focus();
    }
  }

  function init() {
    const start = document.getElementById("startScreen");
    if (!start) return;
    const wrap = document.createElement("div");
    wrap.className = "boat-chat";
    wrap.id = "boatChat";
    wrap.innerHTML = '<div class="section-label">和 BOAT 说一句</div><div class="boat-chat-list" id="boatChatList"></div>' +
      '<form class="boat-chat-form" id="boatChatForm"><input id="boatChatInput" maxlength="2000" autocomplete="off" placeholder="吃了什么、花了多少，或「现在做什么」"><button type="submit">发送</button></form>';
    start.appendChild(wrap);
    list = document.getElementById("boatChatList");
    input = document.getElementById("boatChatInput");
    const form = document.getElementById("boatChatForm");
    form.addEventListener("submit", function (event) { event.preventDefault(); send(); });
    input.addEventListener("focus", function () {
      if (typeof window.requireAccount === "function") window.requireAccount();
    });
    loadHistory().then(maybeRemind);
    if (B.event) {
      B.event.addEventListener("onboarded", loadHistory);
      B.event.addEventListener("boat-record", function () { if (B.wellness && B.wellness.refresh) B.wellness.refresh(); });
      B.event.addEventListener("auth", loadHistory);
    }
  }

  B.chat = { init: init, send: send, appendMessage: appendMessage, cardText: cardText };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
