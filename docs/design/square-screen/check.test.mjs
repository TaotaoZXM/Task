import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const htmlPath = fileURLToPath(new URL("./index.html", import.meta.url));
const html = readFileSync(htmlPath, "utf8");
const scriptMatch = html.match(/<script>\n([\s\S]*?)\n  <\/script>/);
if (!scriptMatch) throw new Error("preview script missing");
const script = scriptMatch[1];

function parseCards(source) {
  const cards = [];
  const re = /<article class="([^"]*)" data-index="(\d+)">([\s\S]*?)<\/article>/g;
  let match;
  while ((match = re.exec(source))) {
    const body = match[3];
    const timer = { textContent: (body.match(/<p class="timer">([^<]*)<\/p>/) || [])[1] || "" };
    cards.push({
      className: match[1],
      index: Number(match[2]),
      title: (body.match(/<h2 class="title"[^>]*>([^<]*)<\/h2>/) || [])[1] || "",
      statusText: (body.match(/<p class="status">([^<]*)<\/p>/) || [])[1] || "",
      countText: (body.match(/<span class="count">([^<]*)<\/span>/) || [])[1] || "",
      onStars: (body.match(/class="star is-on"/g) || []).length,
      drawnStars: (body.match(/<svg class="star/g) || []).length,
      timer,
    });
  }
  return cards;
}

function boot() {
  let now = 1_700_000_000_000;
  const timers = [];
  const els = {};

  function createEl(id) {
    const el = {
      id,
      tagName: "DIV",
      textContent: "",
      className: "",
      disabled: false,
      clientWidth: 520,
      style: {},
      listeners: {},
      _html: "",
      cards: [],
      classList: null,
      addEventListener(type, fn) {
        (el.listeners[type] ||= []).push(fn);
      },
      setPointerCapture() {},
      closest() {
        return null;
      },
      querySelector(selector) {
        const found = selector.match(/\.card\[data-index="(\d+)"\] \.timer/);
        if (!found) return null;
        const card = el.cards.find((item) => item.index === Number(found[1]));
        return card ? card.timer : null;
      },
    };
    el.classList = {
      add(...names) {
        names.forEach((name) => el.classList._set.add(name));
      },
      remove(...names) {
        names.forEach((name) => el.classList._set.delete(name));
      },
      toggle(name, force) {
        const has = el.classList._set.has(name);
        const next = force === undefined ? !has : !!force;
        if (next) el.classList._set.add(name);
        else el.classList._set.delete(name);
        return next;
      },
      _set: new Set(),
    };
    Object.defineProperty(el, "innerHTML", {
      get() {
        return el._html;
      },
      set(value) {
        el._html = String(value);
        el.cards = parseCards(el._html);
      },
    });
    els[id] = el;
    return el;
  }

  ["stage", "device", "strip", "track", "sceneLabel", "posLabel", "btnFocus", "btnDone", "btnProgress", "live", "prevBtn", "nextBtn", "resetDemo"].forEach(createEl);

  const windowListeners = {};
  const documentListeners = {};
  const sandbox = {
    console,
    setInterval(fn) {
      const id = timers.length + 1;
      timers.push({ id, fn, cleared: false });
      return id;
    },
    clearInterval(id) {
      const timer = timers.find((item) => item.id === id);
      if (timer) timer.cleared = true;
    },
    Date: { now: () => now },
    document: {
      getElementById: (id) => els[id],
      addEventListener(type, fn) {
        (documentListeners[type] ||= []).push(fn);
      },
    },
    window: {
      innerHeight: 900,
      addEventListener(type, fn) {
        (windowListeners[type] ||= []).push(fn);
      },
    },
  };
  vm.runInContext(script, vm.createContext(sandbox));

  function click(id) {
    const el = els[id];
    assert.equal(el.disabled, false, `${id} is disabled`);
    for (const fn of el.listeners.click || []) fn({ target: el });
  }

  function key(keyName, tagName = "BODY") {
    const event = {
      key: keyName,
      target: { tagName },
      preventDefault() {
        event.defaultPrevented = true;
      },
    };
    for (const fn of documentListeners.keydown || []) fn(event);
    return event;
  }

  function pointer(type, x, y) {
    const event = {
      pointerId: 1,
      button: 0,
      clientX: x,
      clientY: y,
      target: els.track,
      preventDefault() {
        event.defaultPrevented = true;
      },
    };
    for (const fn of els.track.listeners[type] || []) fn(event);
  }

  return {
    els,
    click,
    key,
    pointer,
    advance(ms) {
      now += ms;
    },
    flush() {
      for (const timer of timers) {
        if (!timer.cleared) timer.fn();
      }
    },
    card: (index) => els.strip.cards[index],
  };
}

test("preview stays a self-contained porcelain example", () => {
  assert.match(html, /--canvas:\s*#f5f5f5/);
  assert.match(html, /--surface:\s*#ffffff/);
  assert.match(html, /--primary:\s*#2a4b8d/);
  assert.match(html, /--accent-text:\s*#233f78/);
  assert.match(html, /--accent-soft:\s*#edf2fa/);
  assert.match(html, /假定视口 320×320，非实机分辨率/);
  assert.match(html, /不是你的真实数据/);
  assert.match(script, /var FOCUS_SEC = 25 \* 60/);
  assert.match(html, /\.nav\s*\{[^}]*width:\s*44px;\s*height:\s*44px;/);
  assert.match(html, /grid-template-columns:\s*44px 1fr 44px/);
  assert.doesNotMatch(html, /\.nav\s*\{[^}]*36px/);
  assert.doesNotMatch(html, /<script[^>]+src=/i);
  assert.doesNotMatch(html, /https?:\/\//);
  assert.doesNotMatch(script, /localStorage|sessionStorage|indexedDB|fetch\(|XMLHttpRequest|WebSocket/);
  assert.doesNotMatch(html, /古风|宋体标题|emoji/);
});

test("example cards keep their own stars and never auto-complete", () => {
  const page = boot();
  assert.equal(page.els.sceneLabel.textContent, "生活");
  assert.equal(page.els.posLabel.textContent, "1 / 3");
  assert.equal(page.card(0).title, "给绿植浇水");
  assert.equal(page.card(0).countText, "2 次");
  assert.equal(page.card(0).onStars, 2);
  assert.equal(page.card(0).drawnStars, 5);
  assert.equal(page.card(1).title, "写周报初稿");
  assert.equal(page.card(1).countText, "0 次");
  assert.equal(page.card(2).title, "散步十五分钟");
  assert.equal(page.card(2).countText, "8 次");
  assert.equal(page.card(2).onStars, 5);
  assert.equal(page.card(2).drawnStars, 5);

  page.click("btnProgress");
  assert.equal(page.card(0).countText, "3 次");
  assert.equal(page.card(0).onStars, 3);
  assert.equal(page.card(0).className, "card");
  assert.equal(page.els.btnDone.textContent, "完成");
  assert.match(page.els.live.textContent, /未自动完成/);

  page.click("nextBtn");
  assert.equal(page.els.sceneLabel.textContent, "工作");
  assert.equal(page.card(1).countText, "0 次");
  page.click("btnProgress");
  assert.equal(page.card(1).countText, "1 次");
  assert.equal(page.card(0).countText, "3 次");

  page.key("ArrowRight");
  assert.equal(page.els.sceneLabel.textContent, "休息");
  assert.equal(page.card(2).countText, "8 次");
  page.click("btnProgress");
  assert.equal(page.card(2).countText, "9 次");
  assert.equal(page.card(2).onStars, 5);
  assert.equal(page.card(2).drawnStars, 5);
  assert.equal(page.card(2).className, "card");

  page.key("ArrowLeft");
  page.key("ArrowLeft");
  assert.equal(page.els.sceneLabel.textContent, "生活");
  assert.equal(page.card(0).countText, "3 次");
  assert.equal(page.card(1).countText, "1 次");

  const ignored = page.key("ArrowRight", "INPUT");
  assert.equal(ignored.defaultPrevented, undefined);
  assert.equal(page.els.sceneLabel.textContent, "生活");
});

test("pointer swipe changes cards only past the threshold", () => {
  const page = boot();
  page.pointer("pointerdown", 200, 80);
  page.pointer("pointermove", 160, 80);
  page.pointer("pointerup", 160, 80);
  assert.equal(page.els.sceneLabel.textContent, "生活");

  page.pointer("pointerdown", 200, 80);
  page.pointer("pointermove", 140, 82);
  page.pointer("pointerup", 140, 82);
  assert.equal(page.els.sceneLabel.textContent, "工作");

  page.pointer("pointerdown", 80, 80);
  page.pointer("pointermove", 80, 140);
  page.pointer("pointerup", 80, 140);
  assert.equal(page.els.sceneLabel.textContent, "工作");

  page.pointer("pointerdown", 40, 80);
  page.pointer("pointermove", 100, 80);
  page.pointer("pointerup", 100, 80);
  assert.equal(page.els.sceneLabel.textContent, "生活");

  page.click("prevBtn");
  assert.equal(page.els.sceneLabel.textContent, "休息");
  assert.equal(page.els.posLabel.textContent, "3 / 3");
});

test("focus pauses, resumes, and ends without completing or adding a star", () => {
  const page = boot();
  page.click("btnFocus");
  assert.equal(page.els.btnFocus.textContent, "暂停");
  assert.equal(page.els.btnFocus.className, "is-primary");
  assert.equal(page.card(0).className, "card is-focus is-running");
  assert.equal(page.card(0).statusText, "进行中");
  assert.equal(page.card(0).timer.textContent, "25:00");
  assert.equal(page.card(0).countText, "2 次");

  page.advance(5000);
  page.flush();
  assert.equal(page.card(0).timer.textContent, "24:55");

  page.click("btnFocus");
  assert.equal(page.els.btnFocus.textContent, "继续");
  assert.equal(page.card(0).statusText, "已暂停");
  page.advance(20000);
  page.flush();
  assert.equal(page.card(0).timer.textContent, "24:55");

  page.click("btnFocus");
  assert.equal(page.els.btnFocus.textContent, "暂停");
  assert.equal(page.card(0).statusText, "进行中");
  page.click("nextBtn");
  page.click("btnFocus");
  assert.equal(page.card(1).statusText, "进行中");
  page.advance(3000);
  page.flush();
  assert.equal(page.card(0).timer.textContent, "24:52");
  assert.equal(page.card(1).timer.textContent, "24:57");

  page.click("prevBtn");
  page.advance(24 * 60 * 1000 + 52000);
  page.flush();
  assert.equal(page.card(0).statusText, "已结束");
  assert.equal(page.card(0).timer.textContent, "00:00");
  assert.equal(page.card(0).countText, "2 次");
  assert.equal(page.card(0).className.includes("is-done"), false);
  assert.equal(page.els.btnDone.textContent, "完成");
  assert.equal(page.els.btnFocus.textContent, "专注");
  assert.match(page.els.live.textContent, /未自动完成，也未自动加星/);
  assert.equal(page.card(1).countText, "0 次");
});

test("complete, undo, and reset stay inside the example", () => {
  const page = boot();
  page.click("btnFocus");
  page.advance(4000);
  page.click("btnProgress");
  page.click("btnDone");
  assert.equal(page.els.btnDone.textContent, "撤销完成");
  assert.equal(page.els.btnDone.className, "is-undo");
  assert.equal(page.els.btnFocus.disabled, true);
  assert.equal(page.els.btnProgress.disabled, true);
  assert.equal(page.card(0).className, "card is-done");
  assert.equal(page.card(0).countText, "3 次");
  assert.match(page.card(0).className, /is-done/);
  assert.equal(page.card(0).className.includes("is-running"), false);
  assert.throws(() => page.click("btnProgress"), /disabled/);

  page.click("btnDone");
  assert.equal(page.els.btnDone.textContent, "完成");
  assert.equal(page.els.btnFocus.disabled, false);
  assert.equal(page.els.btnProgress.disabled, false);
  assert.equal(page.card(0).countText, "3 次");
  assert.equal(page.card(0).className.includes("is-done"), false);

  page.click("nextBtn");
  page.click("btnDone");
  page.click("resetDemo");
  assert.equal(page.els.sceneLabel.textContent, "生活");
  assert.equal(page.els.posLabel.textContent, "1 / 3");
  assert.equal(page.card(0).countText, "2 次");
  assert.equal(page.card(0).className, "card");
  assert.equal(page.card(0).timer.textContent, "25:00");
  assert.equal(page.card(1).countText, "0 次");
  assert.equal(page.card(1).className, "card");
  assert.equal(page.card(2).countText, "8 次");
  assert.equal(page.els.btnFocus.textContent, "专注");
  assert.equal(page.els.btnDone.textContent, "完成");
  assert.match(page.els.live.textContent, /已重置为示例数据/);
});
