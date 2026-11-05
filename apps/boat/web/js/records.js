/* WP2.11 / WP2.7 / WP2.8: expense day review + category filter, per-day Routine
   completion, daily report + diary, and export / delete-account entries.
   The legacy inline expense/routine widgets are hidden (not renamed or moved),
   which keeps the five html.indexOf() slice tests valid. */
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
  const dayKey = B.dayKey || function () { return new Date().toISOString().slice(0, 10); };

  let expenseDay = dayKey();
  let expenseCategory = "";
  let expenseKind = "expense";
  let routineDay = dayKey();

  function hide(id) {
    const el = document.getElementById(id);
    if (el) el.style.display = "none";
  }

  function panel(screenId, id, title) {
    const screen = document.getElementById(screenId);
    if (!screen || document.getElementById(id)) return null;
    const box = document.createElement("div");
    box.className = "boat-panel";
    box.id = id;
    box.innerHTML = "<h3>" + escape(title) + "</h3><div class=\"boat-panel-body\"></div>";
    screen.appendChild(box);
    return box.querySelector(".boat-panel-body");
  }

  function shift(ymd, offset) {
    const p = ymd.split("-").map(Number);
    const d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    d.setUTCDate(d.getUTCDate() + offset);
    return d.toISOString().slice(0, 10);
  }

  /* ---------------- Expenses (M04-F2) ---------------- */
  async function renderExpenses() {
    const body = document.getElementById("boatLedgerBody");
    if (!body) return;
    let data;
    try {
      const query = "?day=" + encodeURIComponent(expenseDay) + (expenseCategory ? "&category=" + encodeURIComponent(expenseCategory) : "");
      data = await api("/api/expenses" + query);
    } catch (error) {
      if (error.status === 401) return;
      if (error.code === "onboarding_required" && B.emit) B.emit("onboarding-required");
      body.innerHTML = '<div class="boat-muted">流水暂时读不出来。</div>';
      return;
    }
    body.innerHTML =
      '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">' +
      '<button class="boat-primary" type="button" data-exp-shift="-1">‹</button>' +
      '<input type="date" id="boatExpenseDay" value="' + escape(expenseDay) + '">' +
      '<button class="boat-primary" type="button" data-exp-shift="1">›</button>' +
      '<select id="boatExpenseCategory"><option value="">全部分类</option>' +
      (data.categories || []).map(function (c) { return '<option value="' + escape(c) + '"' + (c === expenseCategory ? " selected" : "") + ">" + escape(c) + "</option>"; }).join("") +
      "</select></div>" +
      '<div style="margin:10px 0;font-size:20px;font-weight:650">支出 ' + escape(data.totalYuan) +
      " 元<small style=\"font-size:12px;font-weight:500;color:#7e887f;margin-left:8px\">收入 " + escape(data.incomeYuan || "0.00") + " 元</small></div>" +
      '<div class="boat-row boat-ledger-form-row"><span class="boat-kind-toggle" id="boatExpenseKind">' +
      '<button type="button" data-kind="expense"' + (expenseKind === "expense" ? ' class="active"' : "") + ">支出</button>" +
      '<button type="button" data-kind="income"' + (expenseKind === "income" ? ' class="active"' : "") + ">收入</button></span>" +
      '<input id="boatExpenseAmount" inputmode="decimal" placeholder="金额" style="width:80px">' +
      '<select id="boatExpenseNewCategory"><option value="">分类可选</option>' +
      ((expenseKind === "income" ? data.incomeCategories : data.expenseCategories) || []).map(function (c) { return '<option value="' + escape(c) + '">' + escape(c) + "</option>"; }).join("") +
      "</select></div>" +
      '<div class="boat-row boat-ledger-form-row"><input id="boatExpenseNote" maxlength="80" placeholder="明细" style="flex:1;min-width:0">' +
      '<button class="boat-primary" type="button" id="boatExpenseAdd">记下</button></div>' +
      (data.items || []).map(function (item) {
        const income = item.kind === "income";
        return '<div class="boat-row' + (income ? " boat-income-line" : "") + '"><span>' + escape(item.day) + " · " +
          (income ? "+" : "") + escape(item.amount) + " 元" +
          (item.category ? " · " + escape(item.category) : "") + (item.note ? " · " + escape(item.note) : "") +
          '</span><button type="button" data-exp-delete="' + escape(item.id) + '">删除</button></div>';
      }).join("") +
      (data.items && data.items.length ? "" : '<div class="boat-muted">这一天还没有收支记录。</div>');

    body.querySelectorAll("[data-exp-shift]").forEach(function (button) {
      button.addEventListener("click", function () { expenseDay = shift(expenseDay, Number(button.getAttribute("data-exp-shift"))); renderExpenses(); });
    });
    const dateInput = document.getElementById("boatExpenseDay");
    if (dateInput) dateInput.addEventListener("change", function () { if (dateInput.value) { expenseDay = dateInput.value; renderExpenses(); } });
    const cat = document.getElementById("boatExpenseCategory");
    if (cat) cat.addEventListener("change", function () { expenseCategory = cat.value; renderExpenses(); });
    body.querySelectorAll("#boatExpenseKind [data-kind]").forEach(function (button) {
      button.addEventListener("click", function () {
        expenseKind = button.getAttribute("data-kind") === "income" ? "income" : "expense";
        renderExpenses();
      });
    });
    const add = document.getElementById("boatExpenseAdd");
    if (add) add.addEventListener("click", async function () {
      const amount = document.getElementById("boatExpenseAmount").value;
      const note = document.getElementById("boatExpenseNote").value;
      const category = document.getElementById("boatExpenseNewCategory").value;
      if (!amount) return;
      try {
        await api("/api/expenses", { method: "POST", body: JSON.stringify({ amount: amount, note: note, category: category || null, kind: expenseKind, day: expenseDay }) });
        renderExpenses();
      } catch (error) { /* leave the form for correction */ }
    });
    body.querySelectorAll("[data-exp-delete]").forEach(function (button) {
      button.addEventListener("click", function () {
        api("/api/expenses/" + encodeURIComponent(button.getAttribute("data-exp-delete")), { method: "DELETE" }).then(renderExpenses).catch(function () {});
      });
    });
  }

  /* ---------------- Routines (M05-F2) ---------------- */
  function routineStepRow(n) {
    return '<div class="boat-row boat-step-row"><span class="boat-step-no">step' + n + "</span>" +
      '<input class="boat-step-input" maxlength="60" placeholder="第 ' + n + ' 步做什么" style="flex:1;min-width:0">' +
      (n > 1 ? '<button type="button" class="boat-step-remove" aria-label="删除这一步">×</button>' : "") +
      "</div>";
  }

  function renumberRoutineSteps(holder) {
    const list = holder || document.getElementById("boatRoutineSteps");
    if (!list) return;
    Array.from(list.children).forEach(function (row, index) {
      const label = row.querySelector(".boat-step-no");
      if (label) label.textContent = "step" + (index + 1);
      const input = row.querySelector(".boat-step-input");
      if (input) input.placeholder = "第 " + (index + 1) + " 步做什么";
    });
  }

  function bindRoutineSteps(holder) {
    if (!holder || holder.dataset.bound === "1") return;
    holder.dataset.bound = "1";
    holder.addEventListener("click", function (event) {
      const target = event.target.closest(".boat-step-remove");
      if (!target) return;
      const row = target.closest(".boat-step-row");
      if (row) row.remove();
      renumberRoutineSteps(holder);
    });
  }

  async function renderRoutines() {
    const body = document.getElementById("boatRoutineBody");
    if (!body) return;
    let data;
    try {
      data = await api("/api/routines?day=" + encodeURIComponent(routineDay));
    } catch (error) {
      if (error.status === 401) return;
      body.innerHTML = '<div class="boat-muted">清单暂时读不出来。</div>';
      return;
    }
    body.innerHTML =
      '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">' +
      '<button class="boat-primary" type="button" data-rt-shift="-1">‹</button>' +
      '<input type="date" id="boatRoutineDay" value="' + escape(routineDay) + '">' +
      '<button class="boat-primary" type="button" data-rt-shift="1">›</button>' +
      '<span class="boat-muted">今日已完成 ' + escape(data.doneCount) + " 项</span></div>" +
      '<div class="boat-panel boat-subpanel boat-routine-form">' +
      "<h3>加一项 Routine</h3>" +
      '<div class="boat-row"><input id="boatRoutineTitle" maxlength="80" placeholder="名称，例如 睡前整理" style="flex:1;min-width:0"></div>' +
      '<div id="boatRoutineSteps">' + routineStepRow(1) + routineStepRow(2) + routineStepRow(3) + "</div>" +
      '<div class="boat-row"><button class="boat-primary" type="button" id="boatRoutineStepAdd">＋ 加一步</button><button class="boat-primary" type="button" id="boatRoutineAdd">添加</button></div>' +
      '<p class="boat-subnote">步骤按顺序保存，最多 10 步；勾选完成一天后，这一项会在清单里按 step1、step2…… 分行展开。</p>' +
      "</div>" +
      (data.items || []).map(function (item) {
        const steps = Array.isArray(item.steps) ? item.steps : [];
        const stepLines = item.checked && steps.length
          ? '<div class="boat-steps">' + steps.map(function (step, index) {
              return '<div class="boat-step-line"><b>step' + (index + 1) + "</b>" + escape(step) + "</div>";
            }).join("") + "</div>"
          : "";
        return '<div class="boat-row"><input type="checkbox" data-rt-check="' + escape(item.id) + '"' + (item.checked ? " checked" : "") + '><span>' + escape(item.title) + '</span><button type="button" data-rt-remove="' + escape(item.id) + '">归档</button></div>' + stepLines;
      }).join("") +
      (data.items && data.items.length ? "" : '<div class="boat-muted">还没有清单，先加一件小事就好。</div>');

    body.querySelectorAll("[data-rt-shift]").forEach(function (button) {
      button.addEventListener("click", function () { routineDay = shift(routineDay, Number(button.getAttribute("data-rt-shift"))); renderRoutines(); });
    });
    const dateInput = document.getElementById("boatRoutineDay");
    if (dateInput) dateInput.addEventListener("change", function () { if (dateInput.value) { routineDay = dateInput.value; renderRoutines(); } });
    const stepsHolder = document.getElementById("boatRoutineSteps");
    bindRoutineSteps(stepsHolder);
    const stepAdd = document.getElementById("boatRoutineStepAdd");
    if (stepAdd) stepAdd.addEventListener("click", function () {
      const holder = document.getElementById("boatRoutineSteps");
      if (!holder || holder.children.length >= 10) return;
      holder.insertAdjacentHTML("beforeend", routineStepRow(holder.children.length + 1));
      renumberRoutineSteps(holder);
    });
    const add = document.getElementById("boatRoutineAdd");
    if (add) add.addEventListener("click", async function () {
      const title = document.getElementById("boatRoutineTitle").value.trim();
      if (!title) return;
      const steps = Array.from(document.querySelectorAll("#boatRoutineSteps .boat-step-input"))
        .map(function (input) { return input.value.trim(); })
        .filter(Boolean);
      await api("/api/routines", { method: "POST", body: JSON.stringify({ title: title, steps: steps }) }).catch(function () {});
      renderRoutines();
    });
    body.querySelectorAll("[data-rt-check]").forEach(function (box) {
      box.addEventListener("change", function () {
        api("/api/routines/" + encodeURIComponent(box.getAttribute("data-rt-check")) + "/check", {
          method: "PUT", body: JSON.stringify({ day: routineDay, checked: box.checked })
        }).then(renderRoutines).catch(function () {});
      });
    });
    body.querySelectorAll("[data-rt-remove]").forEach(function (button) {
      button.addEventListener("click", function () {
        api("/api/routines/" + encodeURIComponent(button.getAttribute("data-rt-remove")), { method: "DELETE" }).then(renderRoutines).catch(function () {});
      });
    });
  }

  /* ---------------- Daily report + diary (M01-F5) ---------------- */
  async function renderReport() {
    const body = document.getElementById("boatReportBody");
    if (!body) return;
    let data;
    try {
      data = await api("/api/report?day=" + encodeURIComponent(dayKey()));
    } catch (error) {
      if (error.status === 401) return;
      body.innerHTML = '<div class="boat-muted">战报暂时读不出来。</div>';
      return;
    }
    body.innerHTML = '<div style="line-height:1.7;font-size:13px;white-space:pre-wrap">' + escape(data.narrative || "") + "</div>" +
      '<textarea id="boatDiary" maxlength="500" rows="3" style="width:100%;box-sizing:border-box;margin-top:10px" placeholder="想写两句就写两句（500 字以内）">' + escape(data.diary || "") + "</textarea>" +
      '<div style="display:flex;gap:8px;margin-top:8px"><button class="boat-primary" type="button" id="boatDiarySave">保存日记</button>' +
      '<button class="boat-primary" type="button" id="boatReportRefresh">重新生成</button></div>';
    document.getElementById("boatDiarySave").addEventListener("click", function () {
      api("/api/report/diary", { method: "PATCH", body: JSON.stringify({ day: dayKey(), diary: document.getElementById("boatDiary").value }) }).catch(function () {});
    });
    document.getElementById("boatReportRefresh").addEventListener("click", function () {
      api("/api/report", { method: "POST", body: JSON.stringify({ day: dayKey() }) }).then(renderReport).catch(function () {});
    });
  }

  /* ---------------- Export / delete (F-S6) ---------------- */
  function renderAccount() {
    const body = document.getElementById("boatAccountBody");
    if (!body) return;
    body.innerHTML = '<p class="boat-muted">一键导出自己的数据，或永久删除账号。</p>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="boat-primary" type="button" id="boatExport">导出数据</button>' +
      '<input id="boatDeleteConfirm" maxlength="10" placeholder="输入「删除」" style="width:110px"><button class="boat-primary" type="button" id="boatDelete">删除账号</button></div>' +
      '<div class="boat-muted" id="boatAccountStatus"></div>';
    document.getElementById("boatExport").addEventListener("click", async function () {
      try {
        const data = await api("/api/export");
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "boat-export-" + dayKey() + ".json";
        link.click();
        URL.revokeObjectURL(url);
      } catch (error) {
        document.getElementById("boatAccountStatus").textContent = error.message || "导出失败";
      }
    });
    document.getElementById("boatDelete").addEventListener("click", async function () {
      const value = document.getElementById("boatDeleteConfirm").value.trim();
      if (value !== "删除") {
        document.getElementById("boatAccountStatus").textContent = "请输入「删除」两个字确认";
        return;
      }
      try {
        await api("/api/account", { method: "DELETE", body: JSON.stringify({ confirm: "删除" }) });
        if (typeof window.signOut === "function") window.signOut();
        location.reload();
      } catch (error) {
        document.getElementById("boatAccountStatus").textContent = error.message || "删除失败";
      }
    });
  }

  function init() {
    hide("expenseForm"); hide("expenseList"); hide("expenseEmpty");
    hide("routineForm"); hide("routineList"); hide("routineEmpty");
    const ledger = panel("ledgerScreen", "boatLedger", "开销流水 · 按日回看");
    if (ledger) ledger.id = "boatLedgerBody";
    const routine = panel("routineScreen", "boatRoutine", "生活秩序 · 今日完成");
    if (routine) routine.id = "boatRoutineBody";
    const report = panel("todayScreen", "boatReport", "今日战报与日记");
    if (report) report.id = "boatReportBody";
    const account = panel("meScreen", "boatAccount", "数据与账号");
    if (account) account.id = "boatAccountBody";
    renderExpenses();
    renderRoutines();
    renderReport();
    renderAccount();
    if (B.event) {
      B.event.addEventListener("boat-record", function () { renderExpenses(); renderRoutines(); });
      B.event.addEventListener("auth", function () { renderExpenses(); renderRoutines(); renderReport(); });
      B.event.addEventListener("onboarded", function () { renderExpenses(); renderRoutines(); renderReport(); });
    }
  }

  B.records = { init: init, renderExpenses: renderExpenses, renderRoutines: renderRoutines, renderReport: renderReport, shift: shift };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
