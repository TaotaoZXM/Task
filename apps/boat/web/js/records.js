/* WP2.11 / WP2.7 / WP2.8: expense day review + category filter, per-day Routine
   completion, daily report + diary, and export / delete-account entries.
   The legacy inline expense/routine widgets are hidden (not renamed or moved),
   which keeps the five html.indexOf() slice tests valid. */
(function () {
  "use strict";
  const B = (window.Task = window.Task || {});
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
    box.className = "task-panel";
    box.id = id;
    box.innerHTML = "<h3>" + escape(title) + "</h3><div class=\"task-panel-body\"></div>";
    screen.appendChild(box);
    return box.querySelector(".task-panel-body");
  }

  function shift(ymd, offset) {
    const p = ymd.split("-").map(Number);
    const d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    d.setUTCDate(d.getUTCDate() + offset);
    return d.toISOString().slice(0, 10);
  }

  /* ---------------- Expenses (M04-F2) ---------------- */
  async function renderExpenses() {
    const body = document.getElementById("taskLedgerBody");
    if (!body) return;
    const request = ++expenseRequest;
    let data;
    try {
      const query = "?day=" + encodeURIComponent(expenseDay) + (expenseCategory ? "&category=" + encodeURIComponent(expenseCategory) : "");
      data = await api("/api/expenses" + query);
    } catch (error) {
      if (error.status === 401) return;
      if (error.code === "onboarding_required" && B.emit) B.emit("onboarding-required");
      body.innerHTML = '<div class="task-muted">流水暂时读不出来。</div>';
      return;
    }
    if (request !== expenseRequest) return;
    body.innerHTML =
      '<div id="taskExpenseDate"></div><div class="task-expense-filter"><select id="taskExpenseCategory" aria-label="筛选收支分类"><option value="">全部分类</option>' +
      (data.categories || []).map(function (c) { return '<option value="' + escape(c) + '"' + (c === expenseCategory ? ' selected' : '') + '>' + escape(c) + '</option>'; }).join('') + '</select></div>' +
      '<div class="task-ledger-totals" aria-label="所选日期收支合计">' +
        '<div><span>支出</span><strong>' + escape(data.totalYuan || "0.00") + '<small>元</small></strong></div>' +
        '<div><span>收入</span><strong>' + escape(data.incomeYuan || "0.00") + '<small>元</small></strong></div></div>' +
      '<div class="task-compose"><div class="task-section-heading"><h3>记一笔</h3><span>也可以在 AI 对话中说一句</span></div>' +
      '<div class="task-row task-ledger-form-row"><span class="task-kind-toggle" id="taskExpenseKind">' +
      '<button type="button" data-kind="expense"' + (expenseKind === "expense" ? ' class="active"' : "") + ">支出</button>" +
      '<button type="button" data-kind="income"' + (expenseKind === "income" ? ' class="active"' : "") + ">收入</button></span>" +
      '<input id="taskExpenseAmount" aria-label="收支金额" inputmode="decimal" placeholder="金额" style="width:80px">' +
      '<select id="taskExpenseNewCategory" aria-label="新记录分类"><option value="">分类可选</option>' +
      ((expenseKind === "income" ? data.incomeCategories : data.expenseCategories) || []).map(function (c) { return '<option value="' + escape(c) + '">' + escape(c) + "</option>"; }).join("") +
      "</select></div>" +
      '<div class="task-row task-ledger-form-row"><input id="taskExpenseNote" aria-label="收支明细" maxlength="80" placeholder="明细" style="flex:1;min-width:0">' +
      '<button class="task-primary" type="button" id="taskExpenseAdd">记下</button></div>' +
      '<div id="taskExpenseStatus" class="task-inline-status" role="status"></div></div>' +
      '<div class="task-section-heading task-history-heading"><h3>当日流水</h3><span>' + escape((data.items || []).length) + ' 笔</span></div>' +
      (data.items || []).map(function (item) {
        const income = item.kind === "income";
        return '<div class="task-row task-ledger-entry' + (income ? " task-income-line" : "") + '">' +
          '<div class="task-entry-copy"><strong>' + escape(item.note || item.category || (income ? "收入" : "支出")) + '</strong>' +
          '<small>' + escape(item.category || "未分类") + ' · ' + escape(item.day) + '</small></div>' +
          '<strong class="task-entry-amount">' + (income ? "+" : "−") + escape(item.amount) + '</strong>' +
          '<button type="button" data-exp-delete="' + escape(item.id) + '" aria-label="删除' + escape(item.note || item.category || "这笔记录") + '">删除</button></div>';
      }).join("") +
      (data.items && data.items.length ? "" : '<div class="task-empty-state"><strong>这一天还没有收支</strong><p>在上面记一笔，或去 AI 对话里说一句。</p></div>');

    if (B.dates) B.dates.mount(document.getElementById("taskExpenseDate"), "expense", "收支");
    body.querySelectorAll("[data-exp-shift]").forEach(function (button) {
      button.addEventListener("click", function () { expenseDay = shift(expenseDay, Number(button.getAttribute("data-exp-shift"))); renderExpenses(); });
    });
    const dateInput = document.getElementById("taskExpenseDay");
    if (dateInput) dateInput.addEventListener("change", function () { if (dateInput.value) { expenseDay = dateInput.value; renderExpenses(); } });
    const cat = document.getElementById("taskExpenseCategory");
    if (cat) cat.addEventListener("change", function () { expenseCategory = cat.value; renderExpenses(); });
    body.querySelectorAll("#taskExpenseKind [data-kind]").forEach(function (button) {
      button.addEventListener("click", function () {
        expenseKind = button.getAttribute("data-kind") === "income" ? "income" : "expense";
        body.querySelectorAll("#taskExpenseKind [data-kind]").forEach(function (item) {
          const active = item.getAttribute("data-kind") === expenseKind;
          item.classList.toggle("active", active);
          item.setAttribute("aria-pressed", String(active));
        });
        const category = document.getElementById("taskExpenseNewCategory");
        category.innerHTML = '<option value="">分类可选</option>' +
          ((expenseKind === "income" ? data.incomeCategories : data.expenseCategories) || []).map(function (value) {
            return '<option value="' + escape(value) + '">' + escape(value) + '</option>';
          }).join("");
      });
    });
    const add = document.getElementById("taskExpenseAdd");
    if (add) add.addEventListener("click", async function () {
      const amount = document.getElementById("taskExpenseAmount").value;
      const note = document.getElementById("taskExpenseNote").value;
      const category = document.getElementById("taskExpenseNewCategory").value;
      const status = document.getElementById("taskExpenseStatus");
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
          document.getElementById("taskExpenseStatus").textContent = "删除失败，请稍后重试";
        });
      });
    });
  }

  /* ---------------- Routines (M05-F2) ---------------- */
  function routineStepRow(n) {
    return '<div class="task-row task-step-row"><span class="task-step-no">step' + n + "</span>" +
      '<input class="task-step-input" maxlength="60" placeholder="第 ' + n + ' 步做什么" style="flex:1;min-width:0">' +
      (n > 1 ? '<button type="button" class="task-step-remove" aria-label="删除这一步">×</button>' : "") +
      "</div>";
  }

  function renumberRoutineSteps(holder) {
    const list = holder || document.getElementById("taskRoutineSteps");
    if (!list) return;
    Array.from(list.children).forEach(function (row, index) {
      const label = row.querySelector(".task-step-no");
      if (label) label.textContent = "step" + (index + 1);
      const input = row.querySelector(".task-step-input");
      if (input) input.placeholder = "第 " + (index + 1) + " 步做什么";
    });
  }

  function bindRoutineSteps(holder) {
    if (!holder || holder.dataset.bound === "1") return;
    holder.dataset.bound = "1";
    holder.addEventListener("click", function (event) {
      const target = event.target.closest(".task-step-remove");
      if (!target) return;
      const row = target.closest(".task-step-row");
      if (row) row.remove();
      renumberRoutineSteps(holder);
    });
  }

  async function renderRoutines(options) {
    const body = document.getElementById("taskRoutineBody");
    if (!body) return;
    const request = ++routineRequest;
    let data;
    try {
      data = await api("/api/routines?day=" + encodeURIComponent(routineDay));
    } catch (error) {
      if (error.status === 401) return;
      body.innerHTML = '<div class="task-muted">清单暂时读不出来，请稍后再试。</div>';
      return;
    }
    if (request !== routineRequest) return;
    if (B.emit) B.emit("routines-updated", { day: routineDay, items: data.items || [] });
    // Refresh checklist state without discarding an editor the user has open.
    const editor = body.querySelector("details.task-routine-form");
    const keepDraft = editor && editor.open && !(options && options.resetEditor);
    const draft = keepDraft ? {
      title: document.getElementById("taskRoutineTitle").value,
      steps: Array.from(document.querySelectorAll("#taskRoutineSteps .task-step-input")).map(function (input) { return input.value; })
    } : null;
    const items = data.items || [];
    const done = Number(data.doneCount || 0);
    body.innerHTML =
      '<div id="taskRoutineDate"></div>' +
      '<div class="task-routine-progress"><div><strong>已完成 ' + escape(done) + ' 项</strong><span>共 ' + escape(items.length) + ' 项</span></div>' +
      '<progress value="' + done + '" max="' + Math.max(items.length, 1) + '" aria-label="清单完成进度"></progress></div>' +
      '<div class="task-routine-list">' + items.map(function (item) {
        const steps = Array.isArray(item.steps) ? item.steps : [];
        const stepLines = item.checked && steps.length
          ? '<div class="task-steps">' + steps.map(function (step, index) {
              return '<div class="task-step-line"><b>step' + (index + 1) + "</b>" + escape(step) + "</div>";
            }).join("") + "</div>"
          : "";
        return '<article class="task-routine-item' + (item.checked ? " is-complete" : "") + '"><div class="task-row">' +
          '<label class="task-routine-check"><input type="checkbox" data-rt-check="' + escape(item.id) + '"' + (item.checked ? " checked" : "") + '><span><strong>' + escape(item.title) + '</strong>' +
          '<small>' + (steps.length ? escape(steps.length) + " 个步骤" : "日常清单") + (item.checked ? " · 已完成" : "") + '</small></span></label>' +
          '<button type="button" data-rt-remove="' + escape(item.id) + '" aria-label="归档' + escape(item.title) + '">归档</button></div>' + stepLines + '</article>';
      }).join("") + (items.length ? "" : '<div class="task-empty-state"><strong>从一个日常开始</strong><p>护肤、收拾桌面，或睡前的小步骤。</p></div>') + '</div>' +
      '<details class="task-routine-form"><summary>＋ 新建清单</summary><div class="task-routine-editor">' +
      '<label class="task-field-label" for="taskRoutineTitle">清单名称</label>' +
      '<input id="taskRoutineTitle" maxlength="80" placeholder="例如：睡前整理">' +
      '<div class="task-section-heading"><span>步骤（可选）</span><span>最多 10 步</span></div>' +
      '<div id="taskRoutineSteps">' + routineStepRow(1) + routineStepRow(2) + routineStepRow(3) + "</div>" +
      '<div class="task-editor-actions"><button class="task-primary" type="button" id="taskRoutineStepAdd">＋ 加一步</button><button class="task-primary" type="button" id="taskRoutineAdd">保存清单</button></div>' +
      '<p class="task-subnote">勾选完成后，会展开这份清单的步骤。</p></div></details>' +
      '<div id="taskRoutineStatus" class="task-inline-status" role="status"></div>';

    if (B.dates) B.dates.mount(document.getElementById("taskRoutineDate"), "routine", "清单");
    body.querySelectorAll("[data-rt-shift]").forEach(function (button) {
      button.addEventListener("click", function () { routineDay = shift(routineDay, Number(button.getAttribute("data-rt-shift"))); renderRoutines(); });
    });
    const dateInput = document.getElementById("taskRoutineDay");
    if (dateInput) dateInput.addEventListener("change", function () { if (dateInput.value) { routineDay = dateInput.value; renderRoutines(); } });
    const stepsHolder = document.getElementById("taskRoutineSteps");
    if (draft) {
      const details = body.querySelector("details.task-routine-form");
      details.open = true;
      document.getElementById("taskRoutineTitle").value = draft.title;
      stepsHolder.innerHTML = draft.steps.map(function (_value, index) { return routineStepRow(index + 1); }).join("");
      stepsHolder.querySelectorAll(".task-step-input").forEach(function (input, index) { input.value = draft.steps[index]; });
    }
    bindRoutineSteps(stepsHolder);
    const stepAdd = document.getElementById("taskRoutineStepAdd");
    if (stepAdd) stepAdd.addEventListener("click", function () {
      const holder = document.getElementById("taskRoutineSteps");
      if (!holder || holder.children.length >= 10) return;
      holder.insertAdjacentHTML("beforeend", routineStepRow(holder.children.length + 1));
      renumberRoutineSteps(holder);
    });
    const add = document.getElementById("taskRoutineAdd");
    if (add) add.addEventListener("click", async function () {
      const title = document.getElementById("taskRoutineTitle").value.trim();
      const status = document.getElementById("taskRoutineStatus");
      if (!title) { status.textContent = "请先填写清单名称"; return; }
      const steps = Array.from(document.querySelectorAll("#taskRoutineSteps .task-step-input"))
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
          document.getElementById("taskRoutineStatus").textContent = "完成状态未保存，请重试";
        });
      });
    });
    body.querySelectorAll("[data-rt-remove]").forEach(function (button) {
      button.addEventListener("click", function () {
        api("/api/routines/" + encodeURIComponent(button.getAttribute("data-rt-remove")), { method: "DELETE" }).then(renderRoutines).catch(function () {
          document.getElementById("taskRoutineStatus").textContent = "归档失败，请稍后重试";
        });
      });
    });
  }

  /* ---------------- Daily report + diary (M01-F5) ---------------- */
  async function renderReport() {
    const body = document.getElementById("taskReportBody");
    if (!body) return;
    const request = ++reportRequest;
    const reportDay = B.dates ? B.dates.get("today") : dayKey();
    let data;
    try {
      data = await api("/api/report?day=" + encodeURIComponent(reportDay));
    } catch (error) {
      if (error.status === 401) return;
      body.innerHTML = '<div class="task-muted">战报暂时读不出来。</div>';
      return;
    }
    if (request !== reportRequest) return;
    if (B.emit) B.emit("daily-summary", { day: reportDay, stats: data.stats || {} });
    if (diaryDay !== reportDay) { diaryDay = reportDay; diaryDraft = diaryDrafts.get(reportDay); }
    if (diaryDraft === undefined) diaryDraft = data.diary || "";
    const stats = data.stats || {};
    body.innerHTML = '<div class="task-report-narrative">' + escape(data.narrative || "今天的记录会在这里汇成一份回顾。") + "</div>" +
      '<div class="task-section-heading"><h3>当天完成的 Routines</h3></div>' +
      ((stats.routineTitles || []).map(title => '<div class="ws-routine-summary">✓ ' + escape(title) + '</div>').join('') || '<p class="task-muted">这一天还没有完成的日常。</p>') +
      '<div class="task-section-heading task-diary-heading"><h3>留两句日记</h3><span>写给自己</span></div>' +
      '<textarea id="taskDiary" maxlength="500" rows="3" style="width:100%;box-sizing:border-box;margin-top:10px" placeholder="想写两句就写两句（500 字以内）">' + escape(diaryDraft) + "</textarea>" +
      '<div class="task-editor-actions"><button class="task-primary" type="button" id="taskDiarySave">保存日记</button>' +
      '<button class="task-primary" type="button" id="taskReportRefresh">重新生成</button></div>';
    const diary = document.getElementById("taskDiary");
    const save = document.getElementById("taskDiarySave");
    const status = document.createElement("div");
    status.className = "task-muted";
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
    document.getElementById("taskReportRefresh").addEventListener("click", function () {
      api("/api/report", { method: "POST", body: JSON.stringify({ day: reportDay }) }).then(renderReport).catch(function () {});
    });
  }

  /* ---------------- Export / delete (F-S6) ---------------- */
  function renderAccount() {
    const body = document.getElementById("taskAccountBody");
    if (!body) return;
    body.innerHTML = '<section class="task-account-section"><h3>带走你的记录</h3><p class="task-muted">下载全部记录与保留的历史数据。</p>' +
      '<button class="task-primary" type="button" id="taskExport">导出全部数据</button></section>' +
      '<details class="task-account-delete"><summary>删除账号与全部数据</summary><p class="task-muted">删除后无法恢复。请输入“删除”确认。</p>' +
      '<div class="task-editor-actions"><input id="taskDeleteConfirm" maxlength="10" aria-label="输入删除确认" placeholder="输入「删除」"><button class="task-primary" type="button" id="taskDelete">永久删除账号</button></div></details>' +
      '<div class="task-inline-status" id="taskAccountStatus" role="status"></div>';
    document.getElementById("taskExport").addEventListener("click", async function () {
      try {
        const data = await api("/api/export");
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "task-export-" + dayKey() + ".json";
        link.click();
        URL.revokeObjectURL(url);
      } catch (error) {
        document.getElementById("taskAccountStatus").textContent = error.message || "导出失败";
      }
    });
    document.getElementById("taskDelete").addEventListener("click", async function () {
      const value = document.getElementById("taskDeleteConfirm").value.trim();
      if (value !== "删除") {
        document.getElementById("taskAccountStatus").textContent = "请输入「删除」两个字确认";
        return;
      }
      try {
        await api("/api/account", { method: "DELETE", body: JSON.stringify({ confirm: "删除" }) });
        if (typeof window.signOut === "function") window.signOut();
        location.reload();
      } catch (error) {
        document.getElementById("taskAccountStatus").textContent = error.message || "删除失败";
      }
    });
  }

  function init() {
    if (B.dates) {
      B.dates.subscribe("routine", function (value) { routineDay=value;renderRoutines(); });
      B.dates.subscribe("today", renderReport);
    }
    hide("expenseForm"); hide("expenseList"); hide("expenseEmpty");
    hide("routineForm"); hide("routineList"); hide("routineEmpty");
    const routine = panel("routineScreen", "taskRoutine", "生活秩序 · 今日完成");
    if (routine) routine.id = "taskRoutineBody";
    const report = panel("todayScreen", "taskReport", "今日战报与日记");
    if (report) report.id = "taskReportBody";
    const account = panel("meScreen", "taskAccount", "数据与账号");
    if (account) account.id = "taskAccountBody";
    renderRoutines();
    renderReport();
    renderAccount();
    if (B.event) {
      B.event.addEventListener("task-record", function () { renderRoutines(); });
      B.event.addEventListener("auth", function () { diaryDraft = undefined; diaryDrafts.clear(); renderRoutines(); renderReport(); });
      B.event.addEventListener("onboarded", function () { renderRoutines(); renderReport(); });
    }
  }

  B.records = { expenseDay: function () { return expenseDay; }, init: init, renderExpenses: renderExpenses, renderRoutines: renderRoutines, renderReport: renderReport, shift: shift };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
