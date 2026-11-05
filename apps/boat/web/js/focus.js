/* WP2.9 / HW-F3: Focus Timer. The server owns time; the client only renders a
   countdown calibrated against `serverNow`, so a sleeping tab cannot drift.
   Background choice is localStorage-only (never stored in the database). */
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

  const BACKGROUNDS = [
    { name: "松绿", css: "linear-gradient(160deg,#367769,#1d3b34)" },
    { name: "夜蓝", css: "linear-gradient(160deg,#2f4a6d,#16233a)" },
    { name: "暖砂", css: "linear-gradient(160deg,#a9794f,#4a3324)" }
  ];
  const BG_KEY = "boat-focus-bg";
  let overlay = null;
  let session = null;
  let offsetMs = 0;
  let timer = null;

  function background() {
    const index = Number(localStorage.getItem(BG_KEY) || 0);
    return BACKGROUNDS[Number.isFinite(index) && index >= 0 && index < BACKGROUNDS.length ? index : 0];
  }

  function serverNow() { return Date.now() + offsetMs; }

  function elapsedSeconds() {
    if (!session) return 0;
    if (session.status !== "running") return Number(session.elapsedSec || 0);
    const started = new Date(session.startedAt).getTime();
    return Number(session.elapsedSec || 0) + Math.max(0, Math.floor((serverNow() - started) / 1000));
  }

  function clock(seconds) {
    const s = Math.max(0, Math.round(seconds));
    const mm = String(Math.floor(s / 60)).padStart(2, "0");
    const ss = String(s % 60).padStart(2, "0");
    return mm + ":" + ss;
  }

  function render() {
    if (!overlay || !session) return;
    const remaining = Math.max(0, Number(session.plannedSec) - elapsedSeconds());
    const time = overlay.querySelector(".boat-focus-time");
    if (time) time.textContent = clock(remaining);
    const status = overlay.querySelector(".boat-focus-status");
    if (status) status.textContent = session.status === "paused" ? "已暂停" : session.status === "running" ? "进行中" : "已结束";
    overlay.querySelector(".boat-focus-card").style.background = background().css;
  }

  function stopTimer() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  function show() {
    if (overlay) return;
    overlay = document.createElement("div");
    overlay.className = "boat-focus-overlay";
    overlay.id = "boatFocus";
    overlay.innerHTML = '<div class="boat-focus-card"><div class="eyebrow">FOCUS</div>' +
      '<div class="boat-focus-time">00:00</div><div class="boat-focus-status"></div>' +
      '<div class="boat-focus-actions"><button type="button" data-focus="pause">暂停</button>' +
      '<button type="button" data-focus="resume">继续</button><button type="button" data-focus="finish">结束</button>' +
      '<button type="button" data-focus="abandon">放弃</button><button type="button" data-focus="close">收起</button></div>' +
      '<div class="boat-focus-actions">' + BACKGROUNDS.map(function (bg, i) {
        return '<button type="button" class="boat-focus-bg" data-bg="' + i + '">' + bg.name + "</button>";
      }).join("") + "</div></div>";
    document.body.appendChild(overlay);
    overlay.querySelectorAll("[data-focus]").forEach(function (button) {
      button.addEventListener("click", function () { act(button.getAttribute("data-focus")); });
    });
    overlay.querySelectorAll("[data-bg]").forEach(function (button) {
      button.addEventListener("click", function () {
        localStorage.setItem(BG_KEY, button.getAttribute("data-bg"));
        render();
      });
    });
    render();
    stopTimer();
    timer = setInterval(render, 250);
  }

  function hide() {
    stopTimer();
    if (overlay) overlay.remove();
    overlay = null;
  }

  async function act(action) {
    if (action === "close") { hide(); return; }
    if (!session) return;
    try {
      const data = await api("/api/focus/" + encodeURIComponent(session.id) + "/" + action, { method: "POST", body: "{}" });
      session = data.session;
      offsetMs = new Date(data.session.serverNow).getTime() - Date.now();
      if (session.status === "done" || session.status === "abandoned") {
        session = null;
        hide();
      } else render();
    } catch (error) { /* keep the overlay; retry with another tap */ }
  }

  async function start(seconds) {
    try {
      const data = await api("/api/focus", {
        method: "POST", body: JSON.stringify({ planned_sec: Number(seconds) || 25 * 60, source: "web" })
      });
      session = data.session;
      offsetMs = new Date(data.session.serverNow).getTime() - Date.now();
      show();
    } catch (error) {
      if (error.code === "onboarding_required" && B.emit) B.emit("onboarding-required");
    }
  }

  async function restore() {
    try {
      const data = await api("/api/focus/current");
      offsetMs = new Date(data.serverNow).getTime() - Date.now();
      if (data.session) { session = data.session; show(); }
    } catch (error) { /* not logged in yet */ }
  }

  B.focus = { start: start, restore: restore, show: show, hide: hide, clock: clock, backgrounds: BACKGROUNDS };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", restore);
  else restore();
})();
