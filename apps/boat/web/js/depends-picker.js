/* 前置任务下拉选择器。
   隐藏的 <select id="newTaskDepends" multiple> 仍是数据源（保持与现有保存逻辑兼容），
   这里只负责把它呈现成一个下拉菜单：点开 → 勾选 → 收起，样式沿用应用现有的表单语言。 */
(function () {
  "use strict";
  var tr = function (key, fallback) {
    return (window.UpLoopI18n && window.UpLoopI18n.t) ? window.UpLoopI18n.t(key, fallback) : fallback;
  };

  if (window.UpLoopI18n && window.UpLoopI18n.register) {
    window.UpLoopI18n.register({
      zh: {
        "form.depends.none": "选择任务（可不选）",
        "form.depends.clear": "清空选择",
        "form.depends.empty": "还没有可选任务",
        "form.depends.count": "已选 {count} 项"
      },
      en: {
        "form.depends.none": "Select tasks (optional)",
        "form.depends.clear": "Clear",
        "form.depends.empty": "No tasks to pick",
        "form.depends.count": "{count} selected"
      }
    });
  }

  function bindField(field) {
    if (!field || field.dataset.dependsBound === "1") return;
    var trigger = field.querySelector(".depends-trigger");
    var menu = field.querySelector(".depends-menu");
    var value = trigger ? trigger.querySelector("span") : null;
    var select = field.querySelector("select");
    var count = field.querySelector(".depends-count");
    if (!trigger || !menu || !select || !value) return;
    field.dataset.dependsBound = "1";

    function options() {
      return Array.prototype.slice.call(select.options);
    }

    function selectedOptions() {
      return options().filter(function (option) { return option.selected; });
    }

    function syncLabel() {
      var picked = selectedOptions();
      if (!picked.length) {
        value.textContent = tr("form.depends.none", "选择任务");
      } else if (picked.length === 1) {
        value.textContent = picked[0].textContent;
      } else {
        value.textContent = tr("form.depends.count", "已选 {count} 项").replace("{count}", String(picked.length));
      }
      if (count) {
        count.textContent = picked.length
          ? tr("form.depends.count", "已选 {count} 项").replace("{count}", String(picked.length))
          : "";
      }
    }

    function renderMenu() {
      var list = options();
      if (!list.length) {
        menu.innerHTML = '<div class="depends-empty">' + tr("form.depends.empty", "还没有可选任务") + "</div>";
        return;
      }
      var hasPicked = list.some(function (option) { return option.selected; });
      var clearRow = hasPicked
        ? '<button type="button" class="depends-option depends-clear" data-clear>' +
          '<span class="tick" aria-hidden="true">×</span><span>' + tr("form.depends.clear", "清空选择") + "</span></button>"
        : "";
      menu.innerHTML = clearRow + list.map(function (option, index) {
        var on = option.selected;
        return '<button type="button" class="depends-option' + (on ? " is-selected" : "") +
          '" role="option" aria-selected="' + on + '" data-index="' + index + '">' +
          '<span class="tick" aria-hidden="true">' + (on ? "✓" : "") + "</span>" +
          "<span>" + option.textContent + "</span></button>";
      }).join("");
      var clear = menu.querySelector("[data-clear]");
      if (clear) {
        clear.onclick = function (event) {
          event.preventDefault();
          options().forEach(function (option) { option.selected = false; });
          select.dispatchEvent(new Event("change", { bubbles: true }));
          renderMenu();
          syncLabel();
        };
      }
      Array.prototype.forEach.call(menu.querySelectorAll("[data-index]"), function (button) {
        button.onclick = function (event) {
          event.preventDefault();
          var option = select.options[Number(button.getAttribute("data-index"))];
          if (!option) return;
          option.selected = !option.selected;
          select.dispatchEvent(new Event("change", { bubbles: true }));
          renderMenu();
          syncLabel();
        };
      });
    }

    function open() {
      renderMenu();
      menu.classList.remove("hidden");
      trigger.setAttribute("aria-expanded", "true");
    }

    function close() {
      menu.classList.add("hidden");
      trigger.setAttribute("aria-expanded", "false");
    }

    trigger.addEventListener("click", function (event) {
      event.preventDefault();
      if (menu.classList.contains("hidden")) open();
      else close();
    });

    document.addEventListener("click", function (event) {
      if (menu.classList.contains("hidden")) return;
      if (menu.contains(event.target) || trigger.contains(event.target)) return;
      close();
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && !menu.classList.contains("hidden")) close();
    });

    select.addEventListener("change", syncLabel);
    if (window.UpLoopI18n && window.UpLoopI18n.onChange) {
      window.UpLoopI18n.onChange(function () {
        syncLabel();
        if (!menu.classList.contains("hidden")) renderMenu();
      });
    }
    syncLabel();
  }

  function bind(scope) {
    var root = scope && scope.querySelectorAll ? scope : document;
    var fields = [];
    if (root.matches && root.matches(".depends-field")) fields.push(root);
    if (root.querySelectorAll) {
      Array.prototype.forEach.call(root.querySelectorAll(".depends-field"), function (field) { fields.push(field); });
    }
    fields.forEach(bindField);
  }

  window.Task = window.Task || {};
  window.Task.dependsPicker = { bind: bind };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { bind(document); });
  else bind(document);
})();
