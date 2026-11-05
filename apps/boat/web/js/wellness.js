/* WP2.10 / M02-F10,F11: health four-cards on the records screen, openGym scope,
   day switching, editable history, water reminder (this screen only), and the
   "建议，可改" post-exercise hydration suggestion that requires a tap. */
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

  let host = null;
  let day = B.dayKey ? B.dayKey() : new Date().toISOString().slice(0, 10);
  let current = null;

  /* Sub-page order requested for the Wellness module. The four cards double as
     the sub-page switcher; the old grouped heading line is intentionally gone. */
  const SUBS = [
    { key: "exercise", label: "运动" },
    { key: "food", label: "饮食" },
    { key: "sleep", label: "睡眠" },
    { key: "water", label: "喝水" }
  ];
  let activeKind = "exercise";
  const subLabel = function (key) {
    const found = SUBS.filter(function (s) { return s.key === key; })[0];
    return found ? found.label : "";
  };

  function shiftDay(ymd, offset) {
    const parts = ymd.split("-").map(Number);
    const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    d.setUTCDate(d.getUTCDate() + offset);
    return d.toISOString().slice(0, 10);
  }

  function minutesLabel(min) {
    if (!min) return "0";
    const h = Math.floor(min / 60);
    const m = min % 60;
    return h ? h + "h" + (m ? m + "m" : "") : m + "m";
  }

  function cardsHtml(s) {
    const kcal = s.summary || {};
    const defs = {
      exercise: { value: escape(kcal.exercise_min || 0) + '<small>分钟</small>', sub: "约 " + escape(kcal.exercise_kcal || 0) + " kcal" },
      food: { value: escape(kcal.kcal || 0) + '<small>kcal · 估算</small>', sub: "区间 " + escape(kcal.kcal_low || 0) + "–" + escape(kcal.kcal_high || 0) },
      sleep: { value: escape(minutesLabel(kcal.sleep_min)), sub: escape(kcal.sleep_bedtime || "—") + " → " + escape(kcal.sleep_wake || "—") },
      water: { value: escape(kcal.water_ml || 0) + '<small>ml / ' + escape(kcal.water_goal_ml || 0) + "</small>", sub: escape(kcal.water_ratio || 0) + "% 目标" }
    };
    return '<div class="og-cards" role="tablist" aria-label="健康子页面">' +
      SUBS.map(function (sub) {
        const active = sub.key === activeKind;
        return '<button type="button" role="tab" aria-selected="' + active + '" class="og-card' + (active ? " active" : "") + '" data-kind="' + sub.key + '">' +
          '<span class="og-card-label">' + sub.label + '</span>' +
          '<span class="og-value">' + defs[sub.key].value + "</span>" +
          '<div class="og-sub">' + defs[sub.key].sub + "</div></button>";
      }).join("") + "</div>";
  }

  function entriesHtml(entries, kind) {
    const filtered = (entries || []).filter(function (entry) { return entry.kind === kind; });
    if (!filtered.length) {
      return '<div class="og-empty">这一天还没有' + subLabel(kind) + "记录。" +
        (kind === "food" ? "在对话里说一句就能记，比如「午饭吃了米饭和鸡胸」。" : "想起来就记一笔，不必凑满目标。") + "</div>";
    }
    return filtered.map(function (entry) {
      const detail = entry.detail || {};
      let label = entry.kind;
      if (entry.kind === "food") label = "饮食 · " + (detail.items || []).map(function (i) { return i.name; }).join("、") + " · 约 " + entry.kcal + " kcal";
      if (entry.kind === "water") label = "喝水 · " + entry.water_ml + " ml";
      if (entry.kind === "sleep") label = "睡眠 · " + entry.sleep_min + " 分钟";
      if (entry.kind === "exercise") label = "运动 · " + (detail.activity || "") + " · " + entry.exercise_min + " 分钟 · 约 " + entry.kcal + " kcal";
      const gramsInput = entry.kind === "food" && detail.items && detail.items.length
        ? '<input type="number" min="1" max="5000" value="' + escape(detail.items[0].grams) + '" data-grams="' + escape(entry.id) + '" aria-label="克重">'
        : "";
      return '<div class="og-entry"><span>' + escape(label) + "</span>" + gramsInput +
        '<button type="button" data-delete="' + escape(entry.id) + '">删除</button></div>';
    }).join("");
  }

  function render(data) {
    if (!host) return;
    current = data;
    day = data.day || day;
    const summary = data.summary || {};
    const week = data.week || [];
    host.innerHTML = cardsHtml(data) +
      '<div class="og-week">' + week.map(function (w) {
        return '<button type="button" data-day="' + escape(w.day) + '" class="' + (w.selected ? "og-active" : "") + '">' + escape(w.weekday) + "<strong>" + escape(w.date) + "</strong></button>";
      }).join("") + "</div>" +
      '<div class="og-toolbar"><button type="button" data-shift="-1">‹ 前一天</button><input type="date" id="boatHealthDay" value="' + escape(day) + '"><button type="button" data-shift="1">后一天 ›</button></div>' +
      (data.suggestion ? '<div class="og-suggestion">运动后可以多喝 ' + escape(data.suggestion.add_ml) + ' ml，' + escape(data.suggestion.label) + '。<button type="button" class="og-action og-primary" id="boatApplySuggestion">应用建议</button></div>' : "") +
      '<div class="og-hint">喝水提醒只在这里出现，不推送。记录只做记录，不给建议。</div>' +
      '<div class="og-section-label">' + subLabel(activeKind) + " · 记一笔</div>" +
      (activeKind === "food"
        ? '<div class="og-hint">饮食走对话：说一句「午饭吃了米饭和鸡胸」就能记，估算的热量会回到上面的饮食卡。</div>'
        : '<div class="og-form"><select id="boatEntryKind">' +
            '<option value="exercise"' + (activeKind === "exercise" ? " selected" : "") + ">运动</option>" +
            '<option value="sleep"' + (activeKind === "sleep" ? " selected" : "") + ">睡眠</option>" +
            '<option value="water"' + (activeKind === "water" ? " selected" : "") + ">喝水</option>" +
          "</select>" +
          '<input id="boatEntryAmount" type="number" min="1" placeholder="毫升 / 分钟"><input id="boatEntryNote" maxlength="40" placeholder="白水 / 散步 / 时长"><button type="button" class="og-action og-primary" id="boatEntryAdd">记下</button></div>') +
      '<div class="og-section-label">' + subLabel(activeKind) + " · 这一天的记录</div>" +
      '<div class="og-entries">' + entriesHtml(data.entries || [], activeKind) + "</div>";

    host.querySelectorAll("[data-kind]").forEach(function (card) {
      card.addEventListener("click", function () {
        activeKind = card.getAttribute("data-kind");
        if (current) render(current);
      });
    });
    host.querySelectorAll("[data-day]").forEach(function (button) {
      button.addEventListener("click", function () { day = button.getAttribute("data-day"); refresh(); });
    });
    host.querySelectorAll("[data-shift]").forEach(function (button) {
      button.addEventListener("click", function () { day = shiftDay(day, Number(button.getAttribute("data-shift"))); refresh(); });
    });
    const dateInput = document.getElementById("boatHealthDay");
    if (dateInput) dateInput.addEventListener("change", function () { if (dateInput.value) { day = dateInput.value; refresh(); } });
    const apply = document.getElementById("boatApplySuggestion");
    if (apply) apply.addEventListener("click", function () {
      api("/api/wellness/days/" + encodeURIComponent(day) + "/water-goal", { method: "POST", body: JSON.stringify({ apply_suggestion: true }) })
        .then(refresh).catch(function () {});
    });
    const add = document.getElementById("boatEntryAdd");
    if (add) add.addEventListener("click", addManual);
    host.querySelectorAll("[data-delete]").forEach(function (button) {
      button.addEventListener("click", function () {
        api("/api/entries/" + encodeURIComponent(button.getAttribute("data-delete")), { method: "DELETE" }).then(refresh).catch(function () {});
      });
    });
    host.querySelectorAll("[data-grams]").forEach(function (input) {
      input.addEventListener("change", function () {
        const grams = Number(input.value);
        if (!grams || grams <= 0) return;
        api("/api/entries/" + encodeURIComponent(input.getAttribute("data-grams")) + "/grams", {
          method: "POST", body: JSON.stringify({ index: 0, grams: grams })
        }).then(refresh).catch(function () {});
      });
    });
  }

  async function addManual() {
    if (!host) return;
    const kind = document.getElementById("boatEntryKind").value;
    const amount = Number(document.getElementById("boatEntryAmount").value);
    const note = document.getElementById("boatEntryNote").value.trim();
    if (!Number.isFinite(amount) || amount <= 0) return;
    const body = kind === "water"
      ? { kind: "water", day: day, ml: amount, beverage: note || "白水" }
      : kind === "sleep"
        ? { kind: "sleep", day: day, minutes: amount }
        : { kind: "exercise", day: day, activity: note || "运动", minutes: amount, skip_weight: true };
    try {
      await api("/api/entries", { method: "POST", body: JSON.stringify(body) });
      await refresh();
    } catch (error) {
      if (error.code === "onboarding_required" && B.emit) B.emit("onboarding-required");
    }
  }

  async function refresh() {
    if (!host) return;
    try {
      render(await api("/api/wellness/day?day=" + encodeURIComponent(day)));
    } catch (error) {
      if (error.status === 401) return;
      if (error.code === "onboarding_required") { if (B.emit) B.emit("onboarding-required"); return; }
      host.innerHTML = '<div class="og-empty">记录暂时读不出来，稍后再试。</div>';
    }
  }

  function init() {
    const cal = document.getElementById("calScreen");
    if (!cal) return;
    cal.classList.add("og-enabled");
    host = document.createElement("div");
    host.id = "boatHealth";
    cal.insertBefore(host, cal.firstChild);
    refresh();
    if (B.event) {
      B.event.addEventListener("boat-record", refresh);
      B.event.addEventListener("auth", refresh);
      B.event.addEventListener("onboarded", refresh);
    }
  }

  B.wellness = { init: init, refresh: refresh, shiftDay: shiftDay, render: render };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
