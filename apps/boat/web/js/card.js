/* Digital card on the "我的" screen: view, edit, copy and save as vCard. */
(function () {
  "use strict";
  const B = (window.Task = window.Task || {});
  const api = B.api || async function (path, options) {
    const opts = options || {};
    const response = await fetch(btUrl(path), Object.assign({}, opts, {
      credentials: "same-origin",
      headers: Object.assign({ "Content-Type": "application/json" }, opts.headers || {}),
    }));
    const data = await response.json().catch(function () { return {}; });
    if (!response.ok) {
      const error = new Error(data.message || data.error || "请求失败");
      error.status = response.status;
      error.code = data.error;
      throw error;
    }
    return data;
  };
  const esc = B.escape || function (value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };

  const STYLE = [
    ".dc-card{margin:16px 0;padding:18px;background:var(--surface,#fff);border:1px solid var(--line,#e8e8e8);border-radius:14px}",
    ".dc-head{display:flex;align-items:center;gap:12px}",
    ".dc-avatar{display:grid;place-items:center;flex:none;width:48px;height:48px;background:var(--soft,#f3f3f3);border-radius:50%;font-size:20px}",
    ".dc-identity{min-width:0}",
    ".dc-name{font-size:15px;font-weight:600;line-height:1.3;word-break:break-all}",
    ".dc-title{margin-top:3px;color:var(--muted,#777);font-size:11px;line-height:1.4}",
    ".dc-bio{margin-top:12px;color:var(--muted,#666);font-size:11px;line-height:1.6;white-space:pre-wrap;word-break:break-word}",
    ".dc-contact{margin-top:10px;display:grid;gap:4px;color:var(--muted,#666);font-size:10px;word-break:break-all}",
    ".dc-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:14px;padding-top:12px;border-top:1px solid var(--line,#eee);text-align:center}",
    ".dc-stat strong{display:block;font-size:15px;font-weight:600}",
    ".dc-stat span{color:var(--muted,#888);font-size:9px}",
    ".dc-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}",
    ".dc-actions button{flex:1;min-width:84px;padding:9px 10px;color:var(--text,#333);background:var(--soft,#f5f5f5);border:0;border-radius:8px;font-size:11px;cursor:pointer}",
    ".dc-actions button.dc-primary{color:#fff;background:var(--accent,#222)}",
    ".dc-status{min-height:14px;margin-top:8px;color:var(--muted,#777);font-size:10px}",
    ".dc-overlay{position:absolute;z-index:40;inset:0;display:flex;align-items:center;padding:16px;background:rgba(41,41,41,.28)}",
    ".dc-overlay.hidden{display:none}",
    ".dc-sheet{width:100%;max-height:92%;overflow:auto;padding:18px;background:#fff;border-radius:12px;box-shadow:0 18px 40px rgba(41,41,41,.18)}",
    ".dc-sheet h2{margin:0;font-size:17px}",
    ".dc-form{display:grid;gap:11px;margin-top:14px}",
    ".dc-form label{display:grid;gap:5px;color:var(--muted,#777);font-size:10px}",
    ".dc-form input,.dc-form textarea{width:100%;box-sizing:border-box;padding:9px;color:var(--text,#333);background:#fff;border:1px solid var(--line,#e5e5e5);border-radius:7px;font-size:12px;resize:vertical}",
    ".dc-check{display:flex!important;align-items:center;gap:7px;color:var(--text,#333)!important;font-size:11px!important}",
    ".dc-check input{width:auto}",
    ".dc-sheet-actions{display:flex;gap:8px;margin-top:15px}",
    ".dc-sheet-actions button{flex:1;padding:10px;border:0;border-radius:7px;font-size:11px;cursor:pointer}",
    ".dc-save{color:#fff;background:var(--accent,#222)}",
    ".dc-cancel{background:var(--soft,#f2f2f2)}",
  ].join("");

  let host;
  let current = null;
  let loading = false;

  function injectStyle() {
    if (document.getElementById("digitalCardStyle")) return;
    const style = document.createElement("style");
    style.id = "digitalCardStyle";
    style.textContent = STYLE;
    document.head.appendChild(style);
  }

  function text(value) { return String(value == null ? "" : value); }

  function render() {
    if (!host) return;
    const card = current && current.card ? current.card : {};
    const stats = current && current.stats ? current.stats : {};
    const name = text(card.name);
    const contact = [];
    if (card.email) contact.push("邮箱 · " + card.email);
    if (card.phone) contact.push("电话 · " + card.phone);
    if (card.website) contact.push("网址 · " + card.website);
    host.innerHTML =
      '<div class="dc-head"><div class="dc-avatar">' + esc(name.slice(0, 1) || "友") + '</div>' +
      '<div class="dc-identity"><div class="dc-name">' + esc(name || "数字名片") + '</div>' +
      '<div class="dc-title">' + esc(card.title || "完善你的名片，让别人认识你") + '</div></div></div>' +
      (card.bio ? '<div class="dc-bio">' + esc(card.bio) + '</div>' : "") +
      (contact.length ? '<div class="dc-contact">' + contact.map(function (line) { return "<div>" + esc(line) + "</div>"; }).join("") + '</div>' : "") +
      '<div class="dc-stats">' +
      '<div class="dc-stat"><strong>' + Number(stats.open || 0) + '</strong><span>进行中</span></div>' +
      '<div class="dc-stat"><strong>' + Number(stats.done || 0) + '</strong><span>已完成</span></div>' +
      '<div class="dc-stat"><strong>' + Number(stats.ideas || 0) + '</strong><span>灵感</span></div>' +
      '<div class="dc-stat"><strong>' + Number(stats.checklists || 0) + '</strong><span>清单</span></div>' +
      '</div>' +
      '<div class="dc-actions"><button type="button" data-dc="edit" class="dc-primary">编辑名片</button>' +
      '<button type="button" data-dc="copy">复制文本</button>' +
      '<button type="button" data-dc="vcard">保存 vCard</button></div>' +
      '<div class="dc-status" id="dcStatus" role="status"></div>';
  }

  function status(message) {
    const el = document.getElementById("dcStatus");
    if (el) el.textContent = message || "";
  }

  async function load() {
    if (loading) return;
    loading = true;
    try {
      current = await api("/api/card");
      render();
    } catch (error) {
      status(error && error.message ? error.message : "名片加载失败");
    } finally {
      loading = false;
    }
  }

  function openEditor() {
    const card = (current && current.card) || {};
    const overlay = document.createElement("div");
    overlay.className = "dc-overlay";
    overlay.id = "dcOverlay";
    overlay.innerHTML =
      '<div class="dc-sheet"><h2>编辑数字名片</h2>' +
      '<form class="dc-form">' +
      '<label>显示名称<input name="name" maxlength="24" value="' + esc(card.name || "") + '" placeholder="怎么称呼你"></label>' +
      '<label>一句话介绍<input name="title" maxlength="40" value="' + esc(card.title || "") + '" placeholder="例如：教师 / 效率工具爱好者"></label>' +
      '<label>关于我<textarea name="bio" maxlength="140" rows="3" placeholder="几句介绍自己">' + esc(card.bio || "") + '</textarea></label>' +
      '<label>电话<input name="phone" maxlength="30" value="' + esc(card.phone || "") + '"></label>' +
      '<label>网址<input name="website" maxlength="120" value="' + esc(card.website || "") + '" placeholder="https://example.com"></label>' +
      '<label class="dc-check"><input type="checkbox" name="showEmail"' + (card.showEmail ? " checked" : "") + '> 在名片中公开邮箱</label>' +
      '<div class="dc-sheet-actions"><button type="button" class="dc-cancel" data-dc="close">取消</button>' +
      '<button type="submit" class="dc-save">保存</button></div></form></div>';
    document.querySelector(".phone") ? document.querySelector(".phone").appendChild(overlay) : document.body.appendChild(overlay);
    overlay.querySelector('[data-dc="close"]').onclick = function () { overlay.remove(); };
    overlay.onclick = function (event) { if (event.target === overlay) overlay.remove(); };
    overlay.querySelector("form").onsubmit = async function (event) {
      event.preventDefault();
      const form = event.currentTarget;
      const payload = {
        name: form.name.value,
        title: form.title.value,
        bio: form.bio.value,
        phone: form.phone.value,
        website: form.website.value,
        showEmail: form.showEmail.checked,
      };
      const button = form.querySelector('button[type="submit"]');
      button.disabled = true;
      try {
        const result = await api("/api/card", { method: "PATCH", body: JSON.stringify(payload) });
        current = Object.assign({}, current, { card: result.card });
        overlay.remove();
        render();
        status("名片已保存");
      } catch (error) {
        status(error && error.message ? error.message : "保存失败");
      } finally {
        button.disabled = false;
      }
    };
  }

  function plainText() {
    const card = (current && current.card) || {};
    const lines = [text(card.name), text(card.title)].filter(Boolean);
    if (card.bio) lines.push("", text(card.bio));
    const contact = [];
    if (card.email) contact.push("邮箱 " + card.email);
    if (card.phone) contact.push("电话 " + card.phone);
    if (card.website) contact.push("网址 " + card.website);
    if (contact.length) lines.push("", contact.join(" · "));
    return lines.join("\n");
  }

  async function copyText() {
    const value = plainText();
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(value);
      else {
        const area = document.createElement("textarea");
        area.value = value;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        document.execCommand("copy");
        area.remove();
      }
      status("名片文本已复制");
    } catch (error) {
      status("复制失败，请手动选择名片内容");
    }
  }

  function escapeVCard(value) {
    return text(value).replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
  }

  function saveVCard() {
    const card = (current && current.card) || {};
    const name = text(card.name) || "数字名片";
    const lines = [
      "BEGIN:VCARD", "VERSION:3.0", "FN:" + escapeVCard(name), "N:" + escapeVCard(name) + ";;;;",
      "ORG:" + escapeVCard(card.title), "NOTE:" + escapeVCard(card.bio),
    ];
    if (card.email) lines.push("EMAIL;TYPE=INTERNET:" + escapeVCard(card.email));
    if (card.phone) lines.push("TEL;TYPE=CELL:" + escapeVCard(card.phone));
    if (card.website) lines.push("URL:" + escapeVCard(card.website));
    lines.push("END:VCARD");
    const blob = new Blob([lines.join("\r\n") + "\r\n"], { type: "text/vcard;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "digital-card.vcf";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    status("vCard 已保存");
  }

  function init() {
    injectStyle();
    const me = document.getElementById("meScreen");
    const anchor = document.getElementById("meAccount");
    if (!me || !anchor) return;
    host = document.createElement("section");
    host.id = "digitalCard";
    host.className = "dc-card";
    host.setAttribute("aria-label", "数字名片");
    anchor.parentNode.insertBefore(host, anchor.nextSibling);
    host.addEventListener("click", function (event) {
      const button = event.target.closest("[data-dc]");
      if (!button) return;
      const action = button.dataset.dc;
      if (action === "edit") openEditor();
      if (action === "copy") void copyText();
      if (action === "vcard") saveVCard();
    });
    if (B.event) {
      B.event.addEventListener("auth", function () { void load(); });
      B.event.addEventListener("onboarded", function () { void load(); });
    }
    void load();
  }

  B.card = { init: init, load: load, plainText: plainText };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
