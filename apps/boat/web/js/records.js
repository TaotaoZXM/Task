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
  let expenseRequest = 0;
  let routineDay = dayKey();
  let routineRequest = 0;
  let diaryDraft;
  let diaryDay;
  const diaryDrafts = new Map();
  let reportRequest = 0;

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
    const request = ++expenseRequest;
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
    if (request !== expenseRequest) return;
    body.innerHTML =
      '<div id="boatExpenseDate"></div><div class="boat-expense-filter"><select id="boatExpenseCategory" aria-label="筛选收支分类"><option value="">全部分类</option>' +
      (data.categories || []).map(function (c) { return '<option value="' + escape(c) + '"' + (c === expenseCategory ? ' selected' : '') + '>' + escape(c) + '</option>'; }).join('') + '</select></div>' +
      '<div class="boat-ledger-totals" aria-label="所选日期收支合计">' +
        '<div><span>支出</span><strong>' + escape(data.totalYuan || "0.00") + '<small>元</small></strong></div>' +
        '<div><span>收入</span><strong>' + escape(data.incomeYuan || "0.00") + '<small>元</small></strong></div></div>' +
      '<div class="boat-compose"><div class="boat-section-heading"><h3>记一笔</h3><span>也可以在 AI 对话中说一句</span></div>' +
      '<div class="boat-row boat-ledger-form-row"><span class="boat-kind-toggle" id="boatExpenseKind">' +
      '<button type="button" data-kind="expense"' + (expenseKind === "expense" ? ' class="active"' : "") + ">支出</button>" +
      '<button type="button" data-kind="income"' + (expenseKind === "income" ? ' class="active"' : "") + ">收入</button></span>" +
      '<input id="boatExpenseAmount" aria-label="收支金额" inputmode="decimal" placeholder="金额" style="width:80px">' +
      '<select id="boatExpenseNewCategory" aria-label="新记录分类"><option value="">分类可选</option>' +
      ((expenseKind === "income" ? data.incomeCategories : data.expenseCategories) || []).map(function (c) { return '<option value="' + escape(c) + '">' + escape(c) + "</option>"; }).join("") +
      "</select></div>" +
      '<div class="boat-row boat-ledger-form-row"><input id="boatExpenseNote" aria-label="收支明细" maxlength="80" placeholder="明细" style="flex:1;min-width:0">' +
      '<button class="boat-primary" type="button" id="boatExpenseAdd">记下</button></div>' +
      '<div id="boatExpenseStatus" class="boat-inline-status" role="status"></div></div>' +
      '<div class="boat-section-heading boat-history-heading"><h3>当日流水</h3><span>' + escape((data.items || []).length) + ' 笔</span></div>' +
      (data.items || []).map(function (item) {
        const income = item.kind === "income";
        return '<div class="boat-row boat-ledger-entry' + (income ? " boat-income-line" : "") + '">' +
          '<div class="boat-entry-copy"><strong>' + escape(item.note || item.category || (income ? "收入" : "支出")) + '</strong>' +
          '<small>' + escape(item.category || "未分类") + ' · ' + escape(item.day) + '</small></div>' +
          '<strong class="boat-entry-amount">' + (income ? "+" : "−") + escape(item.amount) + '</strong>' +
          '<button type="button" data-exp-delete="' + escape(item.id) + '" aria-label="删除' + escape(item.note || item.category || "这笔记录") + '">删除</button></div>';
      }).join("") +
      (data.items && data.items.length ? "" : '<div class="boat-empty-state"><strong>这一天还没有收支</strong><p>在上面记一笔，或去 AI 对话里说一句。</p></div>');

    if (B.dates) B.dates.mount(document.getElementById("boatExpenseDate"), "expense", "收支");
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
        body.querySelectorAll("#boatExpenseKind [data-kind]").forEach(function (item) {
          const active = item.getAttribute("data-kind") === expenseKind;
          item.classList.toggle("active", active);
          item.setAttribute("aria-pressed", String(active));
        });
        const category = document.getElementById("boatExpenseNewCategory");
        category.innerHTML = '<option value="">分类可选</option>' +
          ((expenseKind === "income" ? data.incomeCategories : data.expenseCategories) || []).map(function (value) {
            return '<option value="' + escape(value) + '">' + escape(value) + '</option>';
          }).join("");
      });
    });
    const add = document.getElementById("boatExpenseAdd");
    if (add) add.addEventListener("click", async function () {
      const amount = document.getElementById("boatExpenseAmount").value;
      const note = document.getElementById("boatExpenseNote").value;
      const category = document.getElementById("boatExpenseNewCategory").value;
      const status = document.getElementById("boatExpenseStatus");
      if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) { status.textContent = "请填写大于 0 的金额"; return; }
      add.disabled = true;
      status.textContent = "正在保存…";
      try {
        await api("/api/expenses", { method: "POST", body: JSON.stringify({ amount: amount, note: note, category: category || null, kind: expenseKind, day: expenseDay }) });
        renderExpenses();
      } catch (error) { status.textContent = error.message || "没有保存成功，内容已保留，请重试"; }
      finally { add.disabled = false; }
    });
    body.querySelectorAll("[data-exp-delete]").forEach(function (button) {
      button.addEventListener("click", function () {
        api("/api/expenses/" + encodeURIComponent(button.getAttribute("data-exp-delete")), { method: "DELETE" }).then(renderExpenses).catch(function () {
          document.getElementById("boatExpenseStatus").textContent = "删除失败，请稍后重试";
        });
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

  async function renderRoutines(options) {
    const body = document.getElementById("boatRoutineBody");
    if (!body) return;
    const request = ++routineRequest;
    let data;
    try {
      data = await api("/api/routines?day=" + encodeURIComponent(routineDay));
    } catch (error) {
      if (error.status === 401) return;
      body.innerHTML = '<div class="boat-muted">清单暂时读不出来，请稍后再试。</div>';
      return;
    }
    if (request !== routineRequest) return;
    // Refresh checklist state without discarding an editor the user has open.
    const editor = body.querySelector("details.boat-routine-form");
    const keepDraft = editor && editor.open && !(options && options.resetEditor);
    const draft = keepDraft ? {
      title: document.getElementById("boatRoutineTitle").value,
      steps: Array.from(document.querySelectorAll("#boatRoutineSteps .boat-step-input")).map(function (input) { return input.value; })
    } : null;
    const items = data.items || [];
    const done = Number(data.doneCount || 0);
    body.innerHTML =
      '<div id="boatRoutineDate"></div>' +
      '<div class="boat-routine-progress"><div><strong>已完成 ' + escape(done) + ' 项</strong><span>共 ' + escape(items.length) + ' 项</span></div>' +
      '<progress value="' + done + '" max="' + Math.max(items.length, 1) + '" aria-label="清单完成进度"></progress></div>' +
      '<div class="boat-routine-list">' + items.map(function (item) {
        const steps = Array.isArray(item.steps) ? item.steps : [];
        const stepLines = item.checked && steps.length
          ? '<div class="boat-steps">' + steps.map(function (step, index) {
              return '<div class="boat-step-line"><b>step' + (index + 1) + "</b>" + escape(step) + "</div>";
            }).join("") + "</div>"
          : "";
        return '<article class="boat-routine-item' + (item.checked ? " is-complete" : "") + '"><div class="boat-row">' +
          '<label class="boat-routine-check"><input type="checkbox" data-rt-check="' + escape(item.id) + '"' + (item.checked ? " checked" : "") + '><span><strong>' + escape(item.title) + '</strong>' +
          '<small>' + (steps.length ? escape(steps.length) + " 个步骤" : "日常清单") + (item.checked ? " · 已完成" : "") + '</small></span></label>' +
          '<button type="button" data-rt-remove="' + escape(item.id) + '" aria-label="归档' + escape(item.title) + '">归档</button></div>' + stepLines + '</article>';
      }).join("") + (items.length ? "" : '<div class="boat-empty-state"><strong>从一个日常开始</strong><p>护肤、收拾桌面，或睡前的小步骤。</p></div>') + '</div>' +
      '<details class="boat-routine-form"><summary>＋ 新建清单</summary><div class="boat-routine-editor">' +
      '<label class="boat-field-label" for="boatRoutineTitle">清单名称</label>' +
      '<input id="boatRoutineTitle" maxlength="80" placeholder="例如：睡前整理">' +
      '<div class="boat-section-heading"><span>步骤（可选）</span><span>最多 10 步</span></div>' +
      '<div id="boatRoutineSteps">' + routineStepRow(1) + routineStepRow(2) + routineStepRow(3) + "</div>" +
      '<div class="boat-editor-actions"><button class="boat-primary" type="button" id="boatRoutineStepAdd">＋ 加一步</button><button class="boat-primary" type="button" id="boatRoutineAdd">保存清单</button></div>' +
      '<p class="boat-subnote">勾选完成后，会展开这份清单的步骤。</p></div></details>' +
      '<div id="boatRoutineStatus" class="boat-inline-status" role="status"></div>';

    if (B.dates) B.dates.mount(document.getElementById("boatRoutineDate"), "routine", "清单");
    body.querySelectorAll("[data-rt-shift]").forEach(function (button) {
      button.addEventListener("click", function () { routineDay = shift(routineDay, Number(button.getAttribute("data-rt-shift"))); renderRoutines(); });
    });
    const dateInput = document.getElementById("boatRoutineDay");
    if (dateInput) dateInput.addEventListener("change", function () { if (dateInput.value) { routineDay = dateInput.value; renderRoutines(); } });
    const stepsHolder = document.getElementById("boatRoutineSteps");
    if (draft) {
      const details = body.querySelector("details.boat-routine-form");
      details.open = true;
      document.getElementById("boatRoutineTitle").value = draft.title;
      stepsHolder.innerHTML = draft.steps.map(function (_value, index) { return routineStepRow(index + 1); }).join("");
      stepsHolder.querySelectorAll(".boat-step-input").forEach(function (input, index) { input.value = draft.steps[index]; });
    }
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
      const status = document.getElementById("boatRoutineStatus");
      if (!title) { status.textContent = "请先填写清单名称"; return; }
      const steps = Array.from(document.querySelectorAll("#boatRoutineSteps .boat-step-input"))
        .map(function (input) { return input.value.trim(); })
        .filter(Boolean);
      add.disabled = true;
      status.textContent = "正在保存…";
      try {
        await api("/api/routines", { method: "POST", body: JSON.stringify({ title: title, steps: steps }) });
        await renderRoutines({ resetEditor: true });
      } catch (error) { status.textContent = error.message || "没有保存成功，清单内容已保留"; }
      finally { add.disabled = false; }
    });
    body.querySelectorAll("[data-rt-check]").forEach(function (box) {
      box.addEventListener("change", function () {
        api("/api/routines/" + encodeURIComponent(box.getAttribute("data-rt-check")) + "/check", {
          method: "PUT", body: JSON.stringify({ day: routineDay, checked: box.checked })
        }).then(renderRoutines).catch(function () {
          box.checked = !box.checked;
          document.getElementById("boatRoutineStatus").textContent = "完成状态未保存，请重试";
        });
      });
    });
    body.querySelectorAll("[data-rt-remove]").forEach(function (button) {
      button.addEventListener("click", function () {
        api("/api/routines/" + encodeURIComponent(button.getAttribute("data-rt-remove")), { method: "DELETE" }).then(renderRoutines).catch(function () {
          document.getElementById("boatRoutineStatus").textContent = "归档失败，请稍后重试";
        });
      });
    });
  }

  /* ---------------- Daily report + diary (M01-F5) ---------------- */
  async function renderReport() {
    const body = document.getElementById("boatReportBody");
    if (!body) return;
    const request = ++reportRequest;
    const reportDay = B.dates ? B.dates.get("today") : dayKey();
    let data;
    try {
      data = await api("/api/report?day=" + encodeURIComponent(reportDay));
    } catch (error) {
      if (error.status === 401) return;
      body.innerHTML = '<div class="boat-muted">战报暂时读不出来。</div>';
      return;
    }
    if (request !== reportRequest) return;
    if (diaryDay !== reportDay) { diaryDay = reportDay; diaryDraft = diaryDrafts.get(reportDay); }
    if (diaryDraft === undefined) diaryDraft = data.diary || "";
    body.innerHTML = '<div class="boat-report-narrative">' + escape(data.narrative || "今天的记录会在这里汇成一份回顾。") + "</div>" +
      '<div class="boat-section-heading boat-diary-heading"><h3>留两句日记</h3><span>写给自己</span></div>' +
      '<textarea id="boatDiary" maxlength="500" rows="3" style="width:100%;box-sizing:border-box;margin-top:10px" placeholder="想写两句就写两句（500 字以内）">' + escape(diaryDraft) + "</textarea>" +
      '<div class="boat-editor-actions"><button class="boat-primary" type="button" id="boatDiarySave">保存日记</button>' +
      '<button class="boat-primary" type="button" id="boatReportRefresh">重新生成</button></div>';
    const diary = document.getElementById("boatDiary");
    const save = document.getElementById("boatDiarySave");
    const status = document.createElement("div");
    status.className = "boat-muted";
    status.setAttribute("role", "status");
    body.appendChild(status);
    diary.addEventListener("input", function () {
      diaryDraft = diary.value;
      diaryDrafts.set(reportDay, diaryDraft);
      status.textContent = "尚未保存";
    });
    save.addEventListener("click", async function () {
      const value = diary.value;
      diaryDraft = value;
      save.disabled = true;
      status.textContent = "保存中…";
      try {
        await api("/api/report/diary", { method: "PATCH", body: JSON.stringify({ day: reportDay, diary: value }) });
        status.textContent = diary.value === value ? "已保存" : "已有新修改，记得再次保存";
      } catch (error) {
        status.textContent = "保存失败，内容已保留，请重试";
      } finally {
        save.disabled = false;
      }
    });
    document.getElementById("boatReportRefresh").addEventListener("click", function () {
      api("/api/report", { method: "POST", body: JSON.stringify({ day: reportDay }) }).then(renderReport).catch(function () {});
    });
  }

  /* ---------------- Export / delete (F-S6) ---------------- */
  function renderAccount() {
    const body = document.getElementById("boatAccountBody");
    if (!body) return;
    body.innerHTML = '<section class="boat-account-section"><h3>带走你的记录</h3><p class="boat-muted">下载任务、健康、收支和日常清单数据。</p>' +
      '<button class="boat-primary" type="button" id="boatExport">导出全部数据</button></section>' +
      '<details class="boat-account-delete"><summary>删除账号与全部数据</summary><p class="boat-muted">删除后无法恢复。请输入“删除”确认。</p>' +
      '<div class="boat-editor-actions"><input id="boatDeleteConfirm" maxlength="10" aria-label="输入删除确认" placeholder="输入「删除」"><button class="boat-primary" type="button" id="boatDelete">永久删除账号</button></div></details>' +
      '<div class="boat-inline-status" id="boatAccountStatus" role="status"></div>';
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
    if (B.dates) {
      B.dates.subscribe("expense", function (value) { expenseDay=value;renderExpenses();if(B.expenseSubs?.current()==="categories")B.expenseSubs.activate("categories"); });
      B.dates.subscribe("routine", function (value) { routineDay=value;renderRoutines(); });
      B.dates.subscribe("today", renderReport);
    }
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
      B.event.addEventListener("auth", function () { diaryDraft = undefined; diaryDrafts.clear(); renderExpenses(); renderRoutines(); renderReport(); });
      B.event.addEventListener("onboarded", function () { renderExpenses(); renderRoutines(); renderReport(); });
    }
  }

  B.records = { expenseDay: function () { return expenseDay; }, init: init, renderExpenses: renderExpenses, renderRoutines: renderRoutines, renderReport: renderReport, shift: shift };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
