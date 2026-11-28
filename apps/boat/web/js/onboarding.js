/* WP2.2 / F-S2: mandatory full-screen onboarding. Gender -> water -> birth YYYY-MM
   -> explicit cloud consent. NO goals, NO medical history, NO age band. */
(function () {
  "use strict";
  const B = (window.Task = window.Task || {});

  const tr = function (key, fallback) {
    return (window.UpLoopI18n && window.UpLoopI18n.t) ? window.UpLoopI18n.t(key, fallback) : fallback;
  };

  if (window.UpLoopI18n && window.UpLoopI18n.register) {
    window.UpLoopI18n.register({
      zh: {
        "onboarding.eyebrow": "开始之前",
        "onboarding.cloudTitle": "云端处理",
        "onboarding.cloudIntro": "使用 AI 对话和语音识别时，输入内容需要发送到云端处理。请明确选择。",
        "onboarding.consentYes": "同意",
        "onboarding.consentNo": "不同意",
        "onboarding.cloudOptOut": "不同意也可以手动管理任务、灵感和日常清单。",
        "onboarding.finish": "完成，开始使用",
        "onboarding.stepGender": "性别",
        "onboarding.stepWater": "喝水目标",
        "onboarding.stepBirth": "出生年月",
        "onboarding.stepConsent": "云端同意",
        "onboarding.genderIntro": "先认识一下。这里不会问目标，也不问病史。",
        "onboarding.genderFemale": "女",
        "onboarding.genderMale": "男",
        "onboarding.genderCustom": "自选",
        "onboarding.waterIntro": "每天想喝多少水？之后随时可以改。",
        "onboarding.waterLabel": "基础目标（毫升）",
        "onboarding.waterHint": "女 1500 / 男 1700，可填 500–6000。",
        "onboarding.birthIntro": "出生年月只用于记录，不会展示给其他人。",
        "onboarding.birthLabel": "出生年月",
        "onboarding.consentIntro": "对话记录需要云端处理才能使用。请明确选择，之后可以在「我的」里改。",
        "onboarding.consentScope": "不同意仍可手动记录喝水、运动和睡眠，但不能使用对话。",
        "onboarding.next": "下一步",
        "onboarding.errConsentRequired": "请明确选择是否同意",
        "onboarding.errSaveFailed": "保存失败，请再试一次",
        "onboarding.errPickOne": "请选择一项",
        "onboarding.errWaterRange": "请填 500 到 6000 毫升",
        "onboarding.errBirthRequired": "请填写出生年月",
        "onboarding.errRequestFailed": "请求失败"
      },
      en: {
        "onboarding.eyebrow": "Before we start",
        "onboarding.cloudTitle": "Cloud processing",
        "onboarding.cloudIntro": "When you use AI chat and voice recognition, your input needs to be processed in the cloud. Please choose explicitly.",
        "onboarding.consentYes": "Agree",
        "onboarding.consentNo": "Don't agree",
        "onboarding.cloudOptOut": "If you don't agree, you can still manage tasks, ideas, and daily checklists manually.",
        "onboarding.finish": "Finish and start",
        "onboarding.stepGender": "Gender",
        "onboarding.stepWater": "Water goal",
        "onboarding.stepBirth": "Birth month",
        "onboarding.stepConsent": "Cloud consent",
        "onboarding.genderIntro": "Let's get to know each other. We won't ask about goals or medical history.",
        "onboarding.genderFemale": "Female",
        "onboarding.genderMale": "Male",
        "onboarding.genderCustom": "Self-describe",
        "onboarding.waterIntro": "How much water do you want to drink each day? You can change this anytime.",
        "onboarding.waterLabel": "Base goal (ml)",
        "onboarding.waterHint": "Female 1500 / male 1700; enter 500–6000.",
        "onboarding.birthIntro": "Your birth month is only used for your records and is never shown to others.",
        "onboarding.birthLabel": "Birth month",
        "onboarding.consentIntro": "Chat records require cloud processing to work. Please choose explicitly; you can change this later under \"Me\".",
        "onboarding.consentScope": "If you don't agree, you can still log water, exercise, and sleep manually, but you can't use chat.",
        "onboarding.next": "Next",
        "onboarding.errConsentRequired": "Please choose whether you agree",
        "onboarding.errSaveFailed": "Couldn't save. Please try again.",
        "onboarding.errPickOne": "Please choose one",
        "onboarding.errWaterRange": "Enter 500 to 6000 ml",
        "onboarding.errBirthRequired": "Please enter your birth month",
        "onboarding.errRequestFailed": "Request failed"
      }
    });
  }

  B.api = B.api || async function taskApi(path, options) {
    const opts = options || {};
    const response = await fetch(btUrl(path), Object.assign({}, opts, {
      credentials: "same-origin",
      headers: Object.assign({ "Content-Type": "application/json" }, opts.headers || {})
    }));
    const data = await response.json().catch(function () { return {}; });
    if (!response.ok) {
      const error = new Error(data.message || data.error || tr("onboarding.errRequestFailed", "请求失败"));
      error.status = response.status;
      error.code = data.error;
      throw error;
    }
    return data;
  };

  B.event = B.event || new EventTarget();
  B.escape = B.escape || function (value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  };
  B.dayKey = B.dayKey || function (date) {
    const d = date || new Date();
    const pad = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  };
  B.emit = B.emit || function (name, detail) {
    B.event.dispatchEvent(new CustomEvent(name, { detail: detail }));
  };

  const draft = { gender: null, waterGoalMl: null, birthYm: "", cloudConsent: null };
  let step = 0;
  let overlay = null;

  function defaultsFor(gender) {
    return gender === "female" ? 1500 : gender === "male" ? 1700 : 1500;
  }

  function choices(items, key, onPick) {
    return '<div class="task-onboarding-choices">' + items.map(function (item) {
      const active = draft[key] === item.value ? " active" : "";
      return '<button type="button" data-pick="' + B.escape(key) + '" data-value="' + B.escape(item.value) + '" class="' + active.trim() + '">' + B.escape(item.label) + "</button>";
    }).join("") + "</div>";
  }

  function render() {
    if (!overlay) return;
    if (!B.features?.wellness) {
      overlay.innerHTML = '<div class="task-onboarding-card"><div class="eyebrow">' + tr("onboarding.eyebrow", "开始之前") + '</div><h2>' + tr("onboarding.cloudTitle", "云端处理") + '</h2>' +
        '<p>' + tr("onboarding.cloudIntro", "使用 AI 对话和语音识别时，输入内容需要发送到云端处理。请明确选择。") + '</p>' +
        choices([{ value: "yes", label: tr("onboarding.consentYes", "同意") }, { value: "no", label: tr("onboarding.consentNo", "不同意") }], "cloudConsent") +
        '<p class="task-muted">' + tr("onboarding.cloudOptOut", "不同意也可以手动管理任务、灵感和日常清单。") + '</p>' +
        '<div class="task-onboarding-error" id="taskOnboardError"></div><button class="task-onboarding-next" id="taskOnboardNext" type="button">' + tr("onboarding.finish", "完成，开始使用") + '</button></div>';
      overlay.querySelectorAll("[data-pick]").forEach(function (button) {
        button.addEventListener("click", function () { draft.cloudConsent = button.getAttribute("data-value"); render(); });
      });
      document.getElementById("taskOnboardNext").addEventListener("click", advance);
      return;
    }
    const steps = [
      tr("onboarding.stepGender", "性别"),
      tr("onboarding.stepWater", "喝水目标"),
      tr("onboarding.stepBirth", "出生年月"),
      tr("onboarding.stepConsent", "云端同意")
    ];
    let body = "";
    if (step === 0) {
      body = "<p>" + tr("onboarding.genderIntro", "先认识一下。这里不会问目标，也不问病史。") + "</p>" +
        choices([{ value: "female", label: tr("onboarding.genderFemale", "女") }, { value: "male", label: tr("onboarding.genderMale", "男") }, { value: "custom", label: tr("onboarding.genderCustom", "自选") }], "gender");
    } else if (step === 1) {
      body = '<p>' + tr("onboarding.waterIntro", "每天想喝多少水？之后随时可以改。") + '</p><label>' + tr("onboarding.waterLabel", "基础目标（毫升）") + '<input id="taskOnboardWater" type="number" min="500" max="6000" step="50" value="' + B.escape(draft.waterGoalMl || defaultsFor(draft.gender)) + '"></label><p class="task-muted">' + tr("onboarding.waterHint", "女 1500 / 男 1700，可填 500–6000。") + '</p>';
    } else if (step === 2) {
      body = '<p>' + tr("onboarding.birthIntro", "出生年月只用于记录，不会展示给其他人。") + '</p><label>' + tr("onboarding.birthLabel", "出生年月") + '<input id="taskOnboardBirth" type="month" value="' + B.escape(draft.birthYm) + '"></label>';
    } else {
      body = "<p>" + tr("onboarding.consentIntro", "对话记录需要云端处理才能使用。请明确选择，之后可以在「我的」里改。") + "</p>" +
        choices([{ value: "yes", label: tr("onboarding.consentYes", "同意") }, { value: "no", label: tr("onboarding.consentNo", "不同意") }], "cloudConsent") +
        '<p class="task-muted">' + tr("onboarding.consentScope", "不同意仍可手动记录喝水、运动和睡眠，但不能使用对话。") + '</p>';
    }
    overlay.innerHTML = '<div class="task-onboarding-card"><div class="eyebrow">' + tr("onboarding.eyebrow", "开始之前") + ' · ' + (step + 1) + "/4</div>" +
      "<h2>" + B.escape(steps[step]) + "</h2>" + body +
      '<div class="task-onboarding-error" id="taskOnboardError"></div>' +
      '<button class="task-onboarding-next" id="taskOnboardNext" type="button">' + (step === 3 ? tr("onboarding.finish", "完成，开始使用") : tr("onboarding.next", "下一步")) + "</button></div>";

    overlay.querySelectorAll("[data-pick]").forEach(function (button) {
      button.addEventListener("click", function () {
        const key = button.getAttribute("data-pick");
        draft[key] = button.getAttribute("data-value");
        if (key === "gender") draft.waterGoalMl = defaultsFor(draft.gender);
        render();
      });
    });
    const next = document.getElementById("taskOnboardNext");
    if (next) next.addEventListener("click", advance);
  }

  function fail(message) {
    const box = document.getElementById("taskOnboardError");
    if (box) box.textContent = message;
  }

  async function advance() {
    if (!B.features?.wellness) {
      if (!draft.cloudConsent) return fail(tr("onboarding.errConsentRequired", "请明确选择是否同意"));
      const button = document.getElementById("taskOnboardNext");
      button.disabled = true;
      try {
        await B.api("/api/onboarding", { method: "POST", body: JSON.stringify({ cloud_consent: draft.cloudConsent === "yes" }) });
        hide();
        B.emit("onboarded");
      } catch (error) { fail(error.message || tr("onboarding.errSaveFailed", "保存失败，请再试一次")); }
      finally { button.disabled = false; }
      return;
    }
    if (step === 0 && !draft.gender) return fail(tr("onboarding.errPickOne", "请选择一项"));
    if (step === 1) {
      const input = document.getElementById("taskOnboardWater");
      const ml = Number(input && input.value);
      if (!Number.isFinite(ml) || ml < 500 || ml > 6000) return fail(tr("onboarding.errWaterRange", "请填 500 到 6000 毫升"));
      draft.waterGoalMl = Math.round(ml);
    }
    if (step === 2) {
      const input = document.getElementById("taskOnboardBirth");
      const ym = input && input.value;
      if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return fail(tr("onboarding.errBirthRequired", "请填写出生年月"));
      draft.birthYm = ym;
    }
    if (step === 3) {
      if (!draft.cloudConsent) return fail(tr("onboarding.errConsentRequired", "请明确选择是否同意"));
      try {
        await B.api("/api/onboarding", {
          method: "POST",
          body: JSON.stringify({
            gender: draft.gender,
            water_goal_ml: draft.waterGoalMl,
            birth_ym: draft.birthYm,
            cloud_consent: draft.cloudConsent === "yes"
          })
        });
      } catch (error) {
        return fail(error.message || tr("onboarding.errSaveFailed", "保存失败，请再试一次"));
      }
      hide();
      B.emit("onboarded");
      return;
    }
    step += 1;
    render();
  }

  function show() {
    if (overlay) return;
    overlay = document.createElement("div");
    overlay.className = "task-onboarding";
    overlay.id = "taskOnboarding";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    document.body.appendChild(overlay);
    // No close button, no backdrop dismiss: PRD B1 says it cannot be skipped.
    render();
  }

  function hide() {
    if (overlay) overlay.remove();
    overlay = null;
  }

  async function check() {
    try {
      await B.api("/api/auth/me");
    } catch (error) {
      if (error.status === 401) { hide(); return; }
      return;
    }
    try {
      const profile = await B.api("/api/profile");
      if (profile.onboardingRequired) show();
      else hide();
    } catch (error) {
      if (error.status === 401) hide();
    }
  }

  B.onboarding = { check: check, show: show, hide: hide, draft: draft };
  B.event.addEventListener("auth", check);
  B.event.addEventListener("onboarding-required", show);

  // Existing qingzhou auth flow calls showAccountState / signOut; wrap them so
  // a freshly logged-in (legacy) account is forced into onboarding (WP2.2).
  const originalState = window.showAccountState;
  if (typeof originalState === "function") {
    window.showAccountState = function (user) {
      originalState(user);
      B.emit("auth", user);
    };
  }
  const originalSignOut = window.signOut;
  if (typeof originalSignOut === "function") {
    window.signOut = function () {
      const result = originalSignOut();
      hide();
      return result;
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", check);
  else check();
})();
