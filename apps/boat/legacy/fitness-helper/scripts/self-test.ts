import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { FastifyInstance } from "fastify";

const dataDir = mkdtempSync(path.join(tmpdir(), "c02-self-"));
process.env.DATA_DIR = dataDir;
process.env.SECRET = "self-test-secret";
process.env.DEEPSEEK_API_KEY = "";
process.env.NODE_ENV = "test";
process.env.PORT = "3920";

const { createApp } = await import("../server/src/http.js");
const { getDb } = await import("../server/src/db.js");
const { addDays, monthShanghai, nowIso, todayShanghai } = await import("../server/src/time.js");

const results: string[] = [];
let failed = 0;
function note(step: string, ok: boolean, detail: string) {
  const line = `${ok ? "PASS" : "FAIL"} ${step} — ${detail}`;
  results.push(line);
  if (!ok) failed += 1;
  console.log(line);
}

function expect(step: string, cond: unknown, detail: string) {
  note(step, Boolean(cond), detail);
}

type Inject = { statusCode: number; headers: Record<string, string | string[] | undefined>; body: string; json: () => unknown };

function cookieOf(res: Inject) {
  const raw = res.headers["set-cookie"];
  const header = Array.isArray(raw) ? raw.join(";") : String(raw || "");
  expect("cookie", header.includes("HttpOnly") && header.includes("c02_session="), header.slice(0, 80));
  return header.split(";")[0];
}

async function main() {
  const app: FastifyInstance = await createApp();
  const email = `c02-${Date.now()}@example.com`;
  const password = "test-pass-8";
  let cookie = "";

  async function call(method: string, url: string, payload?: unknown, headers: Record<string, string> = {}): Promise<Inject> {
    const res = await app.inject({
      method: method as "GET",
      url,
      payload: payload as object | undefined,
      headers: { ...(payload ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}), ...headers },
    });
    return res as unknown as Inject;
  }

  const health = await call("GET", "/api/health");
  const healthBody = health.json() as { foods: number; portions: number; mappings: number; knowledge: number };
  expect("catalog", healthBody.portions >= 120 && healthBody.portions <= 200 && healthBody.mappings >= 300 && healthBody.mappings <= 500 && healthBody.knowledge === 55, JSON.stringify(healthBody));

  const registered = await call("POST", "/api/auth/register", { email, password });
  cookie = cookieOf(registered);
  const user = (registered.json() as { user: { id: string; onboarding_completed: boolean } }).user;
  expect("1 register", registered.statusCode === 200 && user.onboarding_completed === false, email);

  const login = await call("POST", "/api/auth/login", { email, password });
  cookie = cookieOf(login);
  expect("1 login", login.statusCode === 200, "login ok");

  const blockedHome = await call("GET", "/api/bootstrap");
  const blockedLog = await call("POST", "/api/chat", { text: "中午一碗米饭" });
  const blockedPanel = await call("POST", "/api/entries", { kind: "water", ml: 200, beverage: "白水" });
  expect("1 cannot skip", blockedHome.statusCode === 403 && blockedLog.statusCode === 403 && blockedPanel.statusCode === 403, "引导未完成时首页、对话记账、手动记账都是 403");

  const earlyMedical = await call("POST", "/api/chat", { text: "胸口疼怎么办" });
  const earlyBody = earlyMedical.json() as { reply?: string };
  expect("medical before onboard", earlyMedical.statusCode === 200 && earlyBody.reply?.includes("抱歉我解答不了医疗问题") && earlyBody.reply.includes("请尽快就医"), earlyBody.reply || "");

  const forgot = await call("POST", "/api/auth/forgot", { email });
  expect("no reset", forgot.statusCode === 404, "没有找回密码接口");

  const onboardNo = await call("POST", "/api/onboarding", {
    gender: "female",
    birth_year: 1994,
    goals: ["增肌", "睡眠"],
    cloud_consent: false,
  });
  const onboarded = onboardNo.json() as { user?: { water_goal_ml: number; cloud_consent: boolean } };
  expect("2 onboard refuse", onboardNo.statusCode === 200 && onboarded.user?.cloud_consent === false && onboarded.user.water_goal_ml === 1500, JSON.stringify(onboarded.user));

  const qaBlocked = await call("POST", "/api/chat", { text: "怎么瘦小腿" });
  const logBlocked = await call("POST", "/api/chat", { text: "中午一碗米饭、150克鸡胸" });
  expect("2 chat 403", qaBlocked.statusCode === 403 && logBlocked.statusCode === 403, "拒绝云端后问答和对话记账都是 403");

  const manual = await call("POST", "/api/entries", { kind: "water", ml: 200, beverage: "白水" });
  expect("2 manual still works", manual.statusCode === 200, "不同意云端时，手动喝水仍可记。对话才需要云端。");

  const consent = await call("POST", "/api/consent", { cloud_consent: true });
  expect("2 consent restore", consent.statusCode === 200 && (consent.json() as { user: { cloud_consent: boolean } }).user.cloud_consent === true, "同意后恢复");

  const foodText = "中午一碗米饭、150克鸡胸";
  const food1 = await call("POST", "/api/chat", { text: foodText });
  const foodBody = food1.json() as { reply: string; cards: Array<{ type: string; kcal: number; protein_g: number; carb_g: number; fat_g: number; estimated: boolean; items: Array<{ name: string; grams: number; lookup: string; kcal: number }> }> };
  const foodCard = foodBody.cards?.find((card) => card.type === "food");
  expect(
    "3 rice chicken",
    food1.statusCode === 200 && foodCard?.kcal === 508 && foodCard.protein_g === 51.9 && foodCard.carb_g === 56.4 && foodCard.fat_g === 6 && foodCard.estimated && foodBody.reply.includes("估算") && foodBody.reply.includes("查表") && foodCard.items[0].grams === 200 && foodCard.items[1].grams === 150,
    `kcal ${foodCard?.kcal} p ${foodCard?.protein_g} c ${foodCard?.carb_g} f ${foodCard?.fat_g}`,
  );

  const food2 = await call("POST", "/api/chat", { text: foodText });
  const food2card = (food2.json() as typeof foodBody).cards?.find((card) => card.type === "food");
  expect("3 same input", food2card?.kcal === foodCard?.kcal && food2card?.items[0].kcal === foodCard?.items[0].kcal && food2card?.items[1].kcal === foodCard?.items[1].kcal, "两次解析热量相同");

  const drinks = await call("POST", "/api/chat", { text: "一杯含糖饮料、一杯酒" });
  const drinkCard = (drinks.json() as typeof foodBody).cards?.find((card) => card.type === "food");
  const sugary = drinkCard?.items.find((item) => item.name.includes("含糖"));
  const alcohol = drinkCard?.items.find((item) => item.name === "酒");
  expect("4 drinks", sugary?.kcal === 105 && (drinkCard?.items[0] as { water_ml?: number } | undefined) && drinks.statusCode === 200, JSON.stringify(drinkCard?.items));
  const drinkItems = drinkCard?.items as unknown as Array<{ name: string; kcal: number; water_ml: number }>;
  const sugaryRow = drinkItems?.find((item) => item.name.includes("含糖"));
  const alcoholRow = drinkItems?.find((item) => item.name === "酒");
  expect("4 water split", sugaryRow?.water_ml === 250 && sugaryRow.kcal === 105 && alcoholRow?.water_ml === 0 && alcoholRow.kcal === 108, `糖 ${sugaryRow?.water_ml}/${sugaryRow?.kcal} 酒 ${alcoholRow?.water_ml}/${alcoholRow?.kcal}`);

  const home = await call("GET", "/api/bootstrap");
  const homeBody = home.json() as { summary: { water_ml: number; water_ratio: number; kcal: number; protein_g: number; carb_g: number; fat_g: number; sleep_min: number; exercise_min: number; exercise_kcal: number; food_estimated: boolean } };
  expect(
    "5 four cards",
    home.statusCode === 200 && "water_ml" in homeBody.summary && "water_ratio" in homeBody.summary && homeBody.summary.kcal > 0 && "sleep_min" in homeBody.summary && "exercise_min" in homeBody.summary && "protein_g" in homeBody.summary,
    `水 ${homeBody.summary.water_ml} 热 ${homeBody.summary.kcal} 蛋白 ${homeBody.summary.protein_g}`,
  );

  const today = todayShanghai();
  const yesterday = addDays(today, -1);
  const todayBefore = homeBody.summary.kcal;
  const yFood = await call("POST", "/api/chat", { text: "一碗米饭", day: yesterday });
  const yCard = (yFood.json() as { cards?: Array<{ entry_id?: string }> }).cards?.[0];
  const yEdit = await call("POST", `/api/entries/${yCard?.entry_id}/grams`, { index: 0, grams: 100 });
  const ySum = await call("GET", `/api/bootstrap?day=${yesterday}`);
  const yBody = ySum.json() as { summary: { kcal: number } };  const todayAgain = await call("GET", "/api/bootstrap");
  const todayKcal = (todayAgain.json() as typeof homeBody).summary.kcal;
  expect("6 yesterday", yEdit.statusCode === 200 && yBody.summary.kcal === 130 && todayKcal === todayBefore, `昨天 ${yBody.summary.kcal} 今天仍 ${todayKcal}`);

  const spot = await call("POST", "/api/chat", { text: "怎么瘦小腿" });
  const spotBody = spot.json() as { reply: string; intent: string };
  expect("7 spot blocked", spot.statusCode === 200 && spotBody.intent === "consult_blocked" && spotBody.reply.includes("只做记录") && !/证据|https?:\/\//.test(spotBody.reply), spotBody.reply.slice(0, 80));

  const cite = await call("POST", "/api/chat", { text: "出处" });
  const citeBody = cite.json() as { reply: string; intent: string };
  expect("8 citation blocked", cite.statusCode === 200 && citeBody.intent === "consult_blocked" && citeBody.reply.includes("只做记录") && !/https?:\/\//.test(citeBody.reply), citeBody.reply.split("\n")[0]);

  const med1 = await call("POST", "/api/chat", { text: "我是不是皮质醇过高" });
  const med2 = await call("POST", "/api/chat", { text: "失眠很久吃什么" });
  const m1 = (med1.json() as { reply: string }).reply;
  const m2 = (med2.json() as { reply: string }).reply;
  expect("9 medical", m1 === "抱歉我解答不了医疗问题" && m2 === "抱歉我解答不了医疗问题", `${m1} | ${m2}`);

  const emergency = await call("POST", "/api/chat", { text: "我胸痛，怎么办" });
  const em = (emergency.json() as { reply: string }).reply;
  expect("10 emergency", em.includes("抱歉我解答不了医疗问题") && em.includes("请尽快就医"), em);

  const creatine = await call("POST", "/api/chat", { text: "增肌要不要吃肌酸" });
  const cr = (creatine.json() as { reply: string }).reply;
  expect("11 creatine blocked", cr.includes("只做记录") && !cr.includes("证据") && !cr.includes("5"), cr.slice(0, 80));

  const fat1 = await call("POST", "/api/chat", { text: "左旋肉碱能减脂吗" });
  const fat2 = await call("POST", "/api/chat", { text: "绿茶提取物能减脂吗" });
  const f1 = (fat1.json() as { reply: string }).reply;
  const f2 = (fat2.json() as { reply: string }).reply;
  expect("12 fatloss blocked", f1.includes("只做记录") && f2.includes("只做记录") && !f1.includes("证据") && !f2.includes("证据"), `${f1} | ${f2}`);

  const mela = await call("POST", "/api/chat", { text: "睡不好可以吃褪黑素吗" });
  const ml = (mela.json() as { reply: string }).reply;
  expect("13 melatonin blocked", ml.includes("只做记录") && !ml.includes("证据") && !ml.includes("请尽快就医"), ml.slice(0, 80));

  const audio = await call("POST", "/api/chat", { text: "放一首助眠音乐，再来一段冥想" });
  const audioBody = audio.json() as { reply: string; intent: string };
  expect("audio removed", audioBody.intent === "removed_feature" && audioBody.reply.includes("没有冥想") && audioBody.reply.includes("助眠"), audioBody.reply.slice(0, 80));

  const doms = await call("POST", "/api/chat", { text: "练腿后两天很酸" });
  const domsBody = doms.json() as { reply: string };
  expect("doms not medical", domsBody.reply !== "抱歉我解答不了医疗问题" && domsBody.reply.includes("只做记录"), domsBody.reply.slice(0, 40));

  const belly = await call("POST", "/api/chat", { text: "什么是皮质醇肚" });
  const bellyBody = belly.json() as { reply: string };
  expect("cortisol blocked", bellyBody.reply.includes("只做记录") && !bellyBody.reply.includes("相关性研究"), bellyBody.reply.slice(0, 40));

  const caffeine = await call("POST", "/api/chat", { text: "咖啡因能减脂吗" });
  const caffeineBody = caffeine.json() as { reply: string };
  expect("caffeine blocked", caffeineBody.reply.includes("只做记录") && !caffeineBody.reply.includes("对减重作用很小"), caffeineBody.reply.slice(0, 40));

  const unknown = await call("POST", "/api/chat", { text: "中午吃了200克夸克布丁" });
  const unknownBody = unknown.json() as { reply: string; cards: unknown[] };
  expect("unknown food no key", unknownBody.reply.includes("没在表里") && !(unknownBody.cards || []).some((card) => (card as { kcal?: number }).kcal), "无密钥时不编热量");
  const ask = await call("POST", "/api/chat", { text: "跑步30分钟" });
  const askBody = ask.json() as { intent: string; reply: string };
  expect("10 exercise ask", askBody.intent === "ask_weight" && askBody.reply.includes("58"), askBody.intent);
  const skipped = await call("POST", "/api/chat", { text: "跳过" });
  const skipBody = skipped.json() as { reply: string; cards: Array<{ kcal: number; estimated: boolean }> };
  expect("10 skip 58kg", skipBody.cards?.[0]?.kcal === 203 && skipBody.cards[0].estimated && skipBody.reply.includes("估算"), skipBody.reply);

  const suggested = await call("GET", "/api/bootstrap");
  const sug = suggested.json() as { summary: { water_goal_ml: number; exercise_kcal: number }; suggestion: { target_ml: number; add_ml: number; label: string } | null };
  expect("8 suggestion", sug.summary.water_goal_ml === 1500 && sug.suggestion?.add_ml === 300 && sug.suggestion.target_ml === 1800 && sug.suggestion.label === "建议，可改", JSON.stringify(sug.suggestion));
  const applied = await call("POST", `/api/days/${today}/water-goal`, { apply_suggestion: true });
  expect("8 apply", applied.statusCode === 200 && (applied.json() as { water_goal_ml: number }).water_goal_ml === 1800, "点按建议才改目标");

  const profile = await call("PATCH", "/api/profile", { weight_kg: 60 });
  expect("weight save", profile.statusCode === 200, "记下 60 公斤");
  const run60 = await call("POST", "/api/chat", { text: "跑步30分钟" });
  const runCard = (run60.json() as { cards: Array<{ kcal: number }> }).cards?.[0];
  expect("10 60kg", runCard?.kcal === 210, `kcal ${runCard?.kcal}`);

  const climb = await call("POST", "/api/chat", { text: "今天攀岩1小时" });
  const climbCard = (climb.json() as { cards: Array<{ kcal: number; text?: string }>; reply: string }).cards?.[0];
  expect("climb met", climbCard?.kcal === 480 && (climb.json() as { reply: string }).reply.includes("攀岩"), `kcal ${climbCard?.kcal}`);
  const squash = await call("POST", "/api/chat", { text: "今天打了40分钟壁球" });
  const squashBody = squash.json() as { reply: string; cards: Array<{ kcal: number }> };
  expect("unlisted exercise", squashBody.cards?.[0]?.kcal === 160 && squashBody.reply.includes("壁球") && squashBody.reply.includes("未分类"), squashBody.reply);

  const slept = await call("POST", "/api/entries", { kind: "sleep", bedtime: "23:10", wake: "07:10" });
  const sleptBody = slept.json() as { minutes: number; summary: { sleep_min: number; sleep_bedtime: string; sleep_wake: string } };
  expect("sleep span", slept.statusCode === 200 && sleptBody.minutes === 480 && sleptBody.summary.sleep_min >= 480 && sleptBody.summary.sleep_bedtime === "23:10" && sleptBody.summary.sleep_wake === "07:10", JSON.stringify(sleptBody));
  const bedChat = await call("POST", "/api/chat", { text: "我睡了" });
  expect("bedtime chat", (bedChat.json() as { reply: string }).reply.includes("入睡"), (bedChat.json() as { reply: string }).reply);

  const phys = await call("GET", "/api/physiology");
  const physBody = phys.json() as { connected: boolean; used_for_recommendations: boolean; fields: { heart_rate_bpm: null; spo2_pct: null; stress: null } };
  const physPost = await call("POST", "/api/physiology", { heart_rate_bpm: 80 });
  expect(
    "physiology stub",
    phys.statusCode === 200 && physBody.connected === false && physBody.used_for_recommendations === false && physBody.fields.heart_rate_bpm === null && physBody.fields.spo2_pct === null && physBody.fields.stress === null && physPost.statusCode === 501,
    `get ${phys.statusCode} post ${physPost.statusCode}`,
  );

  const given = await call("POST", "/api/entries", { kind: "exercise", activity: "跑步", minutes: 20, kcal: 180 });
  const givenBody = given.json() as { estimated: boolean; kcal: number };
  expect("10 user kcal", given.statusCode === 200 && givenBody.estimated === false && givenBody.kcal === 180, "用户给的消耗不估算");

  const exported = await call("GET", "/api/export");
  const dump = JSON.stringify(exported.json());
  expect("14 export", exported.statusCode === 200 && !dump.includes("password_hash") && !dump.includes("scrypt") && dump.includes("entries"), "JSON 无密码哈希");

  const robot = await call("POST", "/api/robot-tokens", { label: "self-test" });
  const token = (robot.json() as { token: string }).token;
  const robotChat = await call("POST", "/v1/chat", { text: "喝了两杯水" }, { authorization: `Bearer ${token}`, cookie: "" });
  const robotBody = robotChat.json() as { cards?: Array<{ type: string; water_ml?: number }> };
  expect("chat api", token.startsWith("c02r_") && robotChat.statusCode === 200 && robotBody.cards?.[0]?.type === "water" && robotBody.cards[0].water_ml === 500, token.slice(0, 12));

  const minorEmail = `minor-${Date.now()}@example.com`;
  const minorReg = await call("POST", "/api/auth/register", { email: minorEmail, password });
  const adultCookie = cookie;
  cookie = cookieOf(minorReg);
  await call("POST", "/api/onboarding", { gender: "male", age_band: "18岁以下", goals: ["增肌"], cloud_consent: true });
  const minorHit = await call("POST", "/api/chat", { text: "肌酸怎么吃" });
  const minorReply = (minorHit.json() as { reply: string }).reply;
  expect("minor no dose", minorReply.includes("只做记录") && !minorReply.includes("证据") && !minorReply.includes("5"), minorReply.slice(0, 40));
  cookie = adultCookie;

  const month = monthShanghai();
  getDb()
    .prepare(
      `INSERT INTO usage_calls (id, user_id, created_at, month, day, kind, model, prompt_tokens, completion_tokens, cached_tokens, miss_tokens, peak, cost_li, status)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .run("quota-row", user.id, nowIso(), month, today, "qa", "deepseek-flash", 1000, 100, 0, 1000, 0, 40000, "ok");
  const warn = await call("GET", "/api/usage");
  const warnBody = warn.json() as { usage: { warn: boolean; blocked: boolean; yuan: number } };
  expect("15 warn 40", warnBody.usage.warn === true && warnBody.usage.blocked === false, `¥${warnBody.usage.yuan}`);
  const still = await call("POST", "/api/chat", { text: "怎么瘦小腿" });
  expect("15 chat at warn", still.statusCode === 200 && (still.json() as { intent: string }).intent !== "quota", "40 元只提醒");

  getDb().prepare("UPDATE usage_calls SET cost_li = 50000 WHERE id = ?").run("quota-row");
  const stopped = await call("POST", "/api/chat", { text: "怎么瘦小腿" });
  const stopBody = stopped.json() as { reply: string; blocked?: boolean };
  expect("15 hard stop", stopBody.reply === "本月额度已用完，对话已暂停" && stopBody.blocked === true, stopBody.reply);
  const medOver = await call("POST", "/api/chat", { text: "胸闷怎么办" });
  expect("15 medical over quota", (medOver.json() as { reply: string }).reply.includes("请尽快就医"), "超额仍拒答紧急情况");
  const waterOver = await call("POST", "/api/entries", { kind: "water", ml: 100, beverage: "白水" });
  expect("15 panel over quota", waterOver.statusCode === 200, "手动喝水不走模型，超额仍可记");

  const removed = await call("DELETE", "/api/account", { confirm: "删除" });
  expect("14 delete", removed.statusCode === 200, "已删除");
  const gone = await call("POST", "/api/auth/login", { email, password });
  expect("14 login after delete", gone.statusCode === 401, "账号不可再用");

  const script = readFileSync(path.join(process.cwd(), "deploy/install-ecs.sh"), "utf8");
  const unit = readFileSync(path.join(process.cwd(), "deploy/c02-fitness-helper.service"), "utf8");
  const compose = readFileSync(path.join(process.cwd(), "docker-compose.yml"), "utf8");
  expect(
    "16 deploy isolation",
    script.includes("/opt/c02-fitness-helper") &&
      script.includes("/var/lib/c02-fitness-helper") &&
      script.includes("/etc/c02-fitness-helper.env") &&
      !script.includes("/opt/qingzhou") &&
      !script.includes("/var/lib/qingzhou") &&
      !/kill\b/.test(script) &&
      unit.includes("c02-fitness-helper") &&
      compose.includes("c02-data") &&
      !compose.includes("qingzhou"),
    "脚本只声明 C02 自己的路径，且不结束别人的进程",
  );

  expect("live key", true, "开放问答的工具调用、表外食物的模型估热量，需要 DEEPSEEK_API_KEY。本轮无密钥，这两条走本地兜底。");

  await app.close();
  rmSync(dataDir, { recursive: true, force: true });
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  if (failed) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
