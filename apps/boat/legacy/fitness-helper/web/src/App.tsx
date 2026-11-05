import { FormEvent, useEffect, useMemo, useState } from "react";
import { NavLink, Navigate, Route, Routes, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ApiError, api, clock, grams, type Bootstrap, type Entry, type FoodItem, type User } from "./api";

type Me = { user: User | null; loading: boolean; error: string; reload: () => void };

function useMe(): Me {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    setLoading(true);
    api<{ user: User }>("/api/me")
      .then((data) => {
        if (live) {
          setUser(data.user);
          setError("");
        }
      })
      .catch((err: ApiError) => {
        if (!live) return;
        if (err.status === 401) setUser(null);
        else setError(err.message);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [tick]);
  return { user, loading, error, reload: () => setTick((n) => n + 1) };
}

export function App() {
  const me = useMe();
  if (me.loading) return <div className="app"><div className="center">正在打开…</div></div>;
  if (me.error) {
    return (
      <div className="app">
        <div className="center">
          <p>{me.error}</p>
          <button className="primary" onClick={me.reload}>重试</button>
        </div>
      </div>
    );
  }
  if (!me.user) {
    return (
      <div className="app">
        <Routes>
          <Route path="*" element={<Login onDone={me.reload} />} />
        </Routes>
      </div>
    );
  }
  if (!me.user.onboarding_completed) {
    return (
      <div className="app">
        <Onboarding onDone={me.reload} />
      </div>
    );
  }
  return (
    <div className="app">
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/chat" element={<Chat user={me.user} onUser={me.reload} />} />
        <Route path="/day/:day" element={<Day user={me.user} />} />
        <Route path="/me" element={<Me user={me.user} onDone={me.reload} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <nav className="tabs">
        <NavLink to="/" end className={({ isActive }) => (isActive ? "active" : "")}>记录</NavLink>
        <NavLink to="/chat" className={({ isActive }) => (isActive ? "active" : "")}>对话</NavLink>
        <NavLink to={`/day/${me.user ? "today" : ""}`} className={({ isActive }) => (isActive ? "active" : "")}>日历</NavLink>
        <NavLink to="/me" className={({ isActive }) => (isActive ? "active" : "")}>我的</NavLink>
      </nav>
    </div>
  );
}

function Login({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(`/api/auth/${mode === "login" ? "login" : "register"}`, {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "登录失败");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="screen solo" onSubmit={submit}>
      <div className="brand">
        <i className="mark" />
        <h1>健康</h1>
        <p>Wellness · 只记饮食、运动、喝水和睡眠</p>
      </div>
      {error && <p className="error">{error}</p>}
      <label className="field"><span>邮箱</span><input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
      <label className="field"><span>密码</span><input type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} /></label>
      <button className="primary" disabled={busy}>{mode === "login" ? "登录" : "注册"}</button>
      <p>
        <button type="button" className="texty" onClick={() => setMode(mode === "login" ? "register" : "login")}>
          {mode === "login" ? "没有账号？注册" : "已有账号？登录"}
        </button>
      </p>
      <p className="fine">首版：邮箱登录。没有验证码，也没有找回密码。</p>
    </form>
  );
}

const BANDS = ["18岁以下", "18–25", "26–35", "36–45", "46–55", "56岁以上"];

function Onboarding({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(1);
  const [gender, setGender] = useState<"female" | "male" | "custom" | "">("");
  const [customWater, setCustomWater] = useState(1600);
  const [birthYear, setBirthYear] = useState("");
  const [band, setBand] = useState("");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function finish(cloud: boolean) {
    setBusy(true);
    setError("");
    try {
      await api("/api/onboarding", {
        method: "POST",
        body: JSON.stringify({
          gender,
          water_goal_ml: gender === "custom" ? customWater : undefined,
          birth_year: birthYear ? Number(birthYear) : null,
          age_band: band || null,
          cloud_consent: cloud,
        }),
      });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "没有保存");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="screen solo">
      <div className="top">
        <h2>开始之前</h2>
        <span className="steps">{step}/3</span>
      </div>
      {error && <p className="error">{error}</p>}
      {step === 1 && (
        <>
          <p>你好，我先问几件最必要的事，用来设喝水目标和语气。不会问病史或用药。</p>
          <p className="label">你的性别是？</p>
          <div className="row">
            {([["female", "女"], ["male", "男"], ["custom", "自选水量"]] as const).map(([id, label]) => (
              <button key={id} type="button" className={gender === id ? "choice on" : "choice"} onClick={() => setGender(id)}>{label}</button>
            ))}
          </div>
          {gender === "custom" && (
            <label className="field" style={{ marginTop: 12 }}><span>每天喝水目标（毫升）</span><input type="number" value={customWater} onChange={(e) => setCustomWater(Number(e.target.value))} /></label>
          )}
          <p className="fine">女 1500 ml，男 1700 ml，来自膳食指南 2022 的饮水量。</p>
          <button className="primary" disabled={!gender} onClick={() => setStep(2)}>下一步</button>
        </>
      )}
      {step === 2 && (
        <>
          <p>出生年份或年龄段？</p>
          <label className="field"><span>出生年份</span><input inputMode="numeric" placeholder="例如 1998" value={birthYear} onChange={(e) => setBirthYear(e.target.value.replace(/[^\d]/g, "").slice(0, 4))} /></label>
          <div className="row" style={{ flexWrap: "wrap" }}>
            {BANDS.map((item) => (
              <button key={item} type="button" className={band === item ? "choice on" : "choice"} onClick={() => setBand(item)}>{item}</button>
            ))}
          </div>
          <button className="primary" disabled={!birthYear && !band} onClick={() => setStep(3)}>下一步</button>
        </>
      )}
      {step === 3 && (
        <>
          <p>云端处理同意（必选）</p>
          <p>饮食和睡眠相关的话会送到云端大模型，用来记成记录。这里不做减脂或补剂咨询。不同意则无法使用对话。</p>
          <label className="check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> 我同意</label>
          <button className="primary" disabled={!consent || busy} onClick={() => finish(true)}>进入首页</button>
          <button className="texty" disabled={busy} onClick={() => finish(false)}>不同意，对话先不用</button>
        </>
      )}
    </div>
  );
}

function useDay(initial?: string) {
  const [search, setSearch] = useSearchParams();
  const param = initial && initial !== "today" ? initial : search.get("day") || "";
  const [data, setData] = useState<Bootstrap | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const day = param;
  async function load(next = day) {
    setLoading(true);
    try {
      const query = next ? `?day=${next}` : "";
      const body = await api<Bootstrap>(`/api/bootstrap${query}`);
      setData(body);
      setError("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "没有加载到今天");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
  }, [day]);
  function shift(delta: number) {
    if (!data) return;
    const [y, m, d] = data.day.split("-").map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    date.setUTCDate(date.getUTCDate() + delta);
    const next = date.toISOString().slice(0, 10);
    if (initial) return next;
    setSearch(next === data.today ? {} : { day: next });
    return next;
  }
  return { data, error, loading, reload: () => load(), shift, setSearch };
}

function UsageBar({ usage }: { usage: Bootstrap["usage"] }) {
  const pct = Math.min(100, Math.round((usage.yuan / usage.limit) * 100));
  return (
    <div className="usage">
      <div className="line"><span>本月用量</span><strong>¥{usage.yuan_text} / {usage.limit.toFixed(2)}</strong></div>
      <div className="track"><span style={{ width: `${pct}%` }} /></div>
      {usage.warn && <div className="warnbox">本月额度已用八成</div>}
      {usage.blocked && <div className="stopbox">本月额度已用完，对话已暂停</div>}
    </div>
  );
}

function Home() {
  const nav = useNavigate();
  const state = useDay();
  const [ml, setMl] = useState(300);
  const [open, setOpen] = useState<"water" | "sleep" | "exercise" | "">("");
  const [sleepH, setSleepH] = useState(7);
  const [sleepM, setSleepM] = useState(0);
  const [bedtime, setBedtime] = useState("");
  const [wakeAt, setWakeAt] = useState("");
  const [customActivity, setCustomActivity] = useState("");
  const [activity, setActivity] = useState("跑步");
  const [minutes, setMinutes] = useState(30);
  const [kcal, setKcal] = useState("");
  const [kg, setKg] = useState("");
  const [needWeight, setNeedWeight] = useState(false);
  const [error, setError] = useState("");
  if (state.loading && !state.data) return <div className="screen">正在汇总今天…</div>;
  if (state.error && !state.data) return <div className="screen"><p className="error">{state.error}</p><button className="primary" onClick={state.reload}>重试</button></div>;  if (!state.data) return null;
  const { summary, suggestion, usage } = state.data;
  async function act(path: string, body: unknown) {
    setError("");
    try {
      await api(path, { method: "POST", body: JSON.stringify(body) });
      setOpen("");
      setNeedWeight(false);
      state.reload();
    } catch (err) {
      if (err instanceof ApiError && err.code === "need_weight") {
        setNeedWeight(true);
      }
      setError(err instanceof ApiError ? err.message : "没有记上");
    }
  }  return (
    <div className="screen">
      <div className="top">
        <button className="iconbtn" aria-label="前一天" onClick={() => state.shift(-1)}>←</button>
        <h2>{state.data.is_today ? `今天 ${state.data.label}` : state.data.label}</h2>
        <button className="iconbtn" aria-label="后一天" onClick={() => state.shift(1)}>→</button>
      </div>
      <button className="texty" onClick={() => nav(`/day/${state.data!.day}`)}>日历</button>
      <UsageBar usage={usage} />
      {error && <p className="error">{error}</p>}
      <section className="metric">
        <header><span>喝水</span><span>{summary.water_ratio}%</span></header>
        <div className="num">{Math.round(summary.water_ml)} <small>/ {summary.water_goal_ml} ml</small></div>
        <div className="track"><span style={{ width: `${Math.min(100, summary.water_ratio)}%` }} /></div>
        <p className="hint">{summary.water_ml >= summary.water_goal_ml ? "今天的喝水目标已经完成" : `还差 ${Math.max(0, summary.water_goal_ml - Math.round(summary.water_ml))} ml`}</p>
        <div className="actions">
          <button className="ghost" onClick={() => act("/api/entries", { kind: "water", day: state.data!.day, ml: 200, beverage: "白水" })}>＋200 ml</button>
          <button className="ghost" onClick={() => setOpen(open === "water" ? "" : "water")}>＋自定义</button>
        </div>
        {open === "water" && (
          <div className="actions">
            <input type="number" value={ml} onChange={(e) => setMl(Number(e.target.value))} />
            <button className="primary" onClick={() => act("/api/entries", { kind: "water", day: state.data!.day, ml, beverage: "白水" })}>记下</button>
          </div>
        )}
      </section>
      <button className="metric" onClick={() => nav(`/day/${state.data!.day}`)}>
        <header><span>饮食</span>{summary.food_estimated && <span className="tag">估算</span>}</header>
        {summary.kcal > 0 || summary.food_estimated ? (
          <>
            <div className="num">约 {summary.kcal} <small>kcal</small></div>
            <div className="macros">蛋白质 {grams(summary.protein_g)} g · 碳水 {grams(summary.carb_g)} g · 脂肪 {grams(summary.fat_g)} g</div>
          </>
        ) : <p className="hint">今天还没有饮食</p>}
      </button>
      <section className="metric">
        <header><span>睡眠时长</span><button className="texty" onClick={() => setOpen(open === "sleep" ? "" : "sleep")}>记下</button></header>
        <div className="num" style={{ fontSize: 24 }}>{summary.sleep_min ? clock(summary.sleep_min) : "还没记"}</div>
        {(summary.sleep_bedtime || summary.sleep_wake) && (
          <p className="hint">{summary.sleep_bedtime ? `入睡 ${summary.sleep_bedtime}` : "入睡未记"}{summary.sleep_wake ? ` · 起床 ${summary.sleep_wake}` : ""}</p>
        )}
        {open === "sleep" && (
          <div>
            <div className="actions">
              <button className="ghost" onClick={() => act("/api/entries", { kind: "sleep", day: state.data!.day, bedtime: "now" })}>我睡了</button>
              <button className="ghost" onClick={() => act("/api/entries", { kind: "sleep", day: state.data!.day, wake: "now" })}>我醒了</button>
            </div>
            <div className="actions">
              <input type="time" aria-label="入睡" value={bedtime} onChange={(e) => setBedtime(e.target.value)} />
              <input type="time" aria-label="起床" value={wakeAt} onChange={(e) => setWakeAt(e.target.value)} />
              <button className="primary" onClick={() => act("/api/entries", { kind: "sleep", day: state.data!.day, bedtime: bedtime || null, wake: wakeAt || null, minutes: bedtime || wakeAt ? null : sleepH * 60 + sleepM })}>记下时间</button>
            </div>
            <div className="actions">
              <input type="number" aria-label="小时" value={sleepH} onChange={(e) => setSleepH(Number(e.target.value))} />
              <input type="number" aria-label="分钟" value={sleepM} onChange={(e) => setSleepM(Number(e.target.value))} />
              <button className="ghost" onClick={() => act("/api/entries", { kind: "sleep", day: state.data!.day, minutes: sleepH * 60 + sleepM })}>只记时长</button>
            </div>
          </div>
        )}
      </section>
      <section className="metric">
        <header><span>运动</span><button className="texty" onClick={() => setOpen(open === "exercise" ? "" : "exercise")}>记下</button></header>
        <div className="num" style={{ fontSize: 22 }}>{summary.exercise_min ? `${summary.exercise_min} 分钟` : "还没记"} {summary.exercise_kcal ? <small>· {summary.exercise_estimated ? "约 " : ""}{summary.exercise_kcal} kcal{summary.exercise_estimated ? " 估算" : ""}</small> : null}</div>
        {open === "exercise" && (
          <div>
            <div className="row">
              {["散步", "跑步", "力量", "骑行", "瑜伽", "攀岩"].map((item) => (
                <button key={item} className={activity === item ? "choice on" : "choice"} onClick={() => { setActivity(item); setCustomActivity(""); }}>{item}</button>
              ))}
            </div>
            <div className="actions">
              <input type="text" placeholder="其他运动" value={customActivity} onChange={(e) => setCustomActivity(e.target.value)} />
              <input type="number" aria-label="运动分钟" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
              <input type="number" placeholder="消耗，可空" value={kcal} onChange={(e) => setKcal(e.target.value)} />
              <button className="primary" onClick={() => act("/api/entries", { kind: "exercise", day: state.data!.day, activity: customActivity.trim() || activity, minutes, kcal: kcal === "" ? null : Number(kcal), weight_kg: kg ? Number(kg) : undefined })}>记下</button>
            </div>
            {(needWeight || !kcal) && (
              <div className="actions">
                <input type="number" placeholder="体重公斤" value={kg} onChange={(e) => setKg(e.target.value)} />
                <button className="ghost" onClick={() => act("/api/entries", { kind: "exercise", day: state.data!.day, activity, minutes, kcal: kcal === "" ? null : Number(kcal), skip_weight: true })}>跳过，按 58 公斤</button>
              </div>
            )}
            <p className="fine">没写消耗时按 MET × 体重 × 小时估算。攀岩按登岩 MET 8。不在列表里的运动会记下来，按未分类 4.0。跳过体重就用 58 公斤，并标估算。</p>
          </div>
        )}
      </section>      {suggestion && (
        <div className="warnbox">
          运动已记录。可以把今日喝水目标上调到 {suggestion.target_ml} ml（建议每 30 分钟约＋300 ml）。{suggestion.label}
          <div className="actions">
            <button className="ghost" onClick={() => act(`/api/days/${state.data!.day}/water-goal`, { apply_suggestion: true })}>按建议上调</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Chat({ user, onUser }: { user: User; onUser: () => void }) {
  const [params] = useSearchParams();
  const day = params.get("day") || "";
  const [messages, setMessages] = useState<Array<{ id: string; role: string; content: string; meta?: { cards?: Array<{ type: string; entry_id?: string; items?: FoodItem[]; kcal?: number; protein_g?: number; carb_g?: number; fat_g?: number; estimated?: boolean; water_ml?: number; minutes?: number; text?: string }> } }>>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [usage, setUsage] = useState<Bootstrap["usage"] | null>(null);
  async function load() {
    const data = await api<{ messages: typeof messages }>("/api/messages");
    setMessages(data.messages);  }
  useEffect(() => { load().catch(() => setError("对话没有加载出来")); }, []);
  async function send(raw = text) {
    const content = raw.trim();
    if (!content) return;
    setBusy(true);
    setError("");
    setText("");
    try {
      await api("/api/chat", { method: "POST", body: JSON.stringify({ text: content, day: day || undefined }) });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "没有发出去");
      setText(content);
    } finally {
      setBusy(false);
    }
  }
  function mic() {
    const SR = (window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec }).SpeechRecognition
      || (window as unknown as { webkitSpeechRecognition?: new () => SpeechRec }).webkitSpeechRecognition;
    if (!SR) {
      setError("当前浏览器不能语音转写，请直接打字");
      return;
    }
    const rec = new SR();
    rec.lang = "zh-CN";
    rec.onresult = (event) => {
      const said = event.results[0][0].transcript;
      setText(said);
      setListening(false);
    };
    rec.onerror = () => { setListening(false); setError("没有听清，请再试或直接打字"); };
    rec.onend = () => setListening(false);
    setListening(true);
    rec.start();
  }
  async function agree() {
    await api("/api/consent", { method: "POST", body: JSON.stringify({ cloud_consent: true }) });
    onUser();
  }
  if (!user.cloud_consent) {
    return (
      <div className="screen">
        <h2>对话先不能用</h2>
        <p>记饮食和睡眠时，话会送到云端大模型。你还没有同意。同意之后可以恢复。手动记的喝水、睡眠和运动不受影响。</p>
        <button className="primary" onClick={agree}>同意并开启对话</button>
      </div>
    );
  }
  return (
    <div className="screen">
      <div className="top"><h2>对话</h2>{day && <span className="fine">记到 {day}</span>}</div>
      {usage && <UsageBar usage={usage} />}
      {error && <p className="error">{error}</p>}
      {!messages.length && <p className="hint">直接说今天吃了什么、喝了多少、运动多久，或「我睡了」「我醒了」。这里只做记录，没有冥想和助眠音乐。</p>}
      <div className="thread">        {messages.map((message) => (
          <div key={message.id} className={message.role === "user" ? "bubble user" : "bubble assistant"}>
            <div style={{ whiteSpace: "pre-wrap" }}>{message.content}</div>
            {message.meta?.cards?.map((card) => <FoodCard key={card.entry_id || card.type} card={card} onChanged={load} />)}
          </div>
        ))}
      </div>
      <div className="pad" />
      <form className="composer" onSubmit={(event) => { event.preventDefault(); send(); }}>
        <button type="button" className="mic" onClick={mic} aria-label="语音">{listening ? "…" : "麦"}</button>
        <input value={text} placeholder="记一笔饮食、运动、喝水或睡眠" onChange={(e) => setText(e.target.value)} />
        <button disabled={busy} type="submit">发送</button>
      </form>
    </div>
  );
}

type SpeechRec = {
  lang: string;
  start: () => void;
  onresult: (event: { results: Array<Array<{ transcript: string }>> }) => void;
  onerror: () => void;
  onend: () => void;
};

function FoodCard({ card, onChanged }: { card: { type: string; entry_id?: string; items?: FoodItem[]; kcal?: number; protein_g?: number; carb_g?: number; fat_g?: number; estimated?: boolean; water_ml?: number; minutes?: number; text?: string }; onChanged: () => void }) {
  const [edit, setEdit] = useState(false);
  const [gramsInput, setGramsInput] = useState<number[]>(card.items?.map((item) => item.grams) || []);
  if (card.type !== "food" || !card.items) return null;
  async function save() {
    if (!card.entry_id) return;
    for (let index = 0; index < gramsInput.length; index += 1) {
      if (gramsInput[index] !== card.items![index].grams) {
        await api(`/api/entries/${card.entry_id}/grams`, { method: "POST", body: JSON.stringify({ index, grams: gramsInput[index] }) });
      }
    }
    setEdit(false);
    onChanged();
  }
  return (
    <div className="card">
      {card.items.map((item, index) => (
        <p key={`${item.name}-${index}`}>
          {item.name} {edit ? <input type="number" value={gramsInput[index]} onChange={(e) => setGramsInput((prev) => prev.map((value, i) => i === index ? Number(e.target.value) : value))} /> : `${item.grams_estimated ? "约 " : ""}${item.grams} g`}
          {" · "}{item.lookup === "table" ? "查表" : "模型估算"}
        </p>
      ))}
      <p>合计约 {card.kcal} kcal · 估算</p>
      <p className="macros">蛋白质 {grams(card.protein_g || 0)} g · 碳水 {grams(card.carb_g || 0)} g · 脂肪 {grams(card.fat_g || 0)} g</p>
      <div className="actions">
        {edit ? <button className="primary" onClick={save}>重算</button> : <button className="ghost" onClick={() => setEdit(true)}>改克重</button>}
        <button className="ghost" onClick={() => setEdit(false)}>确认</button>
      </div>
    </div>
  );
}

function Day({ user }: { user: User }) {
  const params = useParams();
  const nav = useNavigate();
  const raw = params.day === "today" ? "" : params.day || "";
  const state = useDay(raw || undefined);
  const [monthOpen, setMonthOpen] = useState(false);
  const [marks, setMarks] = useState<string[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!state.data) return;
    api<{ days: string[] }>(`/api/month?month=${state.data.day.slice(0, 7)}`).then((res) => setMarks(res.days)).catch(() => undefined);
  }, [state.data?.day]);
  const cells = useMemo(() => {
    if (!state.data) return [];
    const [y, m] = state.data.day.split("-").map(Number);
    const first = new Date(Date.UTC(y, m - 1, 1));
    const start = first.getUTCDay() === 0 ? 6 : first.getUTCDay() - 1;
    const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const items: Array<string | null> = Array.from({ length: start }, () => null);
    for (let d = 1; d <= count; d += 1) items.push(`${state.data.day.slice(0, 7)}-${String(d).padStart(2, "0")}`);
    return items;
  }, [state.data?.day]);
  if (!state.data) return <div className="screen">{state.error || "正在打开这一天…"}</div>;
  const data = state.data;
  async function remove(id: string) {
    await api(`/api/entries/${id}`, { method: "DELETE" });
    state.reload();
  }
  async function saveGrams(entry: Entry, index: number, gramsValue: number) {
    setError("");
    try {
      await api(`/api/entries/${entry.id}/grams`, { method: "POST", body: JSON.stringify({ index, grams: gramsValue }) });
      state.reload();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "没有重算");
    }
  }
  return (
    <div className="screen">
      <div className="top">
        <button className="iconbtn" aria-label="前一天" onClick={() => nav(`/day/${shiftDay(data.day, -1)}`)}>←</button>
        <h2>{data.label}</h2>
        <button className="iconbtn" aria-label="后一天" onClick={() => nav(`/day/${shiftDay(data.day, 1)}`)}>→</button>
      </div>
      <button className="texty" onClick={() => setMonthOpen((v) => !v)}>{monthOpen ? "收起月历" : "月历"}</button>
      <div className="week">
        {data.week.map((item) => (
          <button key={item.day} className={item.day === data.day ? "on" : ""} onClick={() => nav(`/day/${item.day}`)}>
            <small>{item.weekday}</small>{item.date}
          </button>
        ))}
      </div>
      {monthOpen && (
        <div className="month">
          {["一", "二", "三", "四", "五", "六", "日"].map((label) => <small key={label} style={{ textAlign: "center" }}>{label}</small>)}
          {cells.map((item, index) => item ? (
            <button key={item} className={item === data.day ? "on" : ""} onClick={() => nav(`/day/${item}`)}>
              {Number(item.slice(-2))}
              {marks.includes(item) && <i className="dot" />}
            </button>
          ) : <span key={`e-${index}`} />)}
        </div>
      )}
      {error && <p className="error">{error}</p>}
      <p className="split"><span>喝水</span><strong>{Math.round(data.summary.water_ml)}/{data.summary.water_goal_ml} ml</strong></p>
      <p className="split"><span>饮食</span><strong>{data.summary.kcal ? `约 ${data.summary.kcal} kcal · 估算` : "没有"}</strong></p>
      <p className="macros">蛋白质 {grams(data.summary.protein_g)} g · 碳水 {grams(data.summary.carb_g)} g · 脂肪 {grams(data.summary.fat_g)} g</p>
      <p className="split"><span>睡眠时长</span><strong>{data.summary.sleep_min ? clock(data.summary.sleep_min) : "没有"}</strong></p>
      {(data.summary.sleep_bedtime || data.summary.sleep_wake) && (
        <p className="fine">{data.summary.sleep_bedtime ? `入睡 ${data.summary.sleep_bedtime}` : ""}{data.summary.sleep_wake ? ` · 起床 ${data.summary.sleep_wake}` : ""}</p>
      )}
      <p className="split"><span>运动</span><strong>{data.summary.exercise_min ? `${data.summary.exercise_min} 分钟 · ${data.summary.exercise_estimated ? "约 " : ""}${data.summary.exercise_kcal} kcal` : "没有"}</strong></p>
      <h3>流水</h3>
      {!data.entries.length && <p className="hint">这一天还是空的。可以补记，也可以去对话里说。</p>}
      {data.entries.map((entry) => (
        <article key={entry.id} className="log">
          <div className="when">{entry.created_at.slice(11, 16)} · {entry.kind === "food" ? "饮食" : entry.kind === "water" ? "喝水" : entry.kind === "sleep" ? "睡眠" : "运动"}</div>
          {entry.kind === "food" && entry.detail.items?.map((item, index) => (
            <p key={index}>
              {item.name}
              <input style={{ width: 88, marginLeft: 8 }} type="number" defaultValue={item.grams} onBlur={(e) => saveGrams(entry, index, Number(e.target.value))} /> g
              · {item.lookup === "table" ? "查表" : "模型估算"} · {item.kcal} kcal
            </p>
          ))}
          {entry.kind === "water" && <p>{entry.detail.beverage || "喝水"} {entry.water_ml} ml</p>}
          {entry.kind === "sleep" && <p>{entry.sleep_min ? clock(entry.sleep_min) : "时长未记"}{entry.detail.bedtime ? ` · 入睡 ${entry.detail.bedtime}` : ""}{entry.detail.wake ? ` · 起床 ${entry.detail.wake}` : ""}</p>}
          {entry.kind === "exercise" && <p>{entry.detail.activity} {entry.exercise_min} 分钟 · {entry.estimated ? "约 " : ""}{entry.kcal} kcal{entry.estimated ? " · 估算" : ""}</p>}
          <button className="texty" onClick={() => remove(entry.id)}>删除</button>
        </article>
      ))}
      <div className="actions">
        <button className="ghost" onClick={() => nav(`/chat?day=${data.day}`)}>用对话补记</button>
      </div>
      <p className="fine">{user.email}</p>
    </div>
  );
}

function shiftDay(day: string, delta: number) {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

function Me({ user, onDone }: { user: User; onDone: () => void }) {
  const [usage, setUsage] = useState<Bootstrap["usage"] | null>(null);
  const [water, setWater] = useState(user.water_goal_ml || 1500);
  const [weight, setWeight] = useState(user.weight_kg ? String(user.weight_kg) : "");
  const [token, setToken] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    api<{ usage: Bootstrap["usage"] }>("/api/usage").then((res) => setUsage(res.usage)).catch(() => setError("用量没有加载"));
  }, []);
  async function saveProfile() {
    setError("");
    try {
      await api("/api/profile", { method: "PATCH", body: JSON.stringify({ water_goal_ml: water, weight_kg: weight || undefined }) });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "没有保存");
    }
  }
  async function download() {
    const data = await api<Record<string, unknown>>("/api/export");
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "c02-export.json";
    link.click();
    URL.revokeObjectURL(url);
  }
  async function remove() {
    await api("/api/account", { method: "DELETE", body: JSON.stringify({ confirm: "删除" }) });
    onDone();
  }
  return (
    <div className="screen">
      <h2>我的</h2>
      <p>账号 {user.email}</p>
      {error && <p className="error">{error}</p>}
      <section className="metric">
        <header>本月大模型用量</header>
        <div className="num">¥{usage?.yuan_text || "0.00"} <small>/ 50.00</small></div>
        <p className="fine">Token 约 {usage?.tokens || 0}</p>
        {usage?.warn && <div className="warnbox">本月额度已用八成</div>}
        {usage?.blocked && <div className="stopbox">本月额度已用完，对话已暂停</div>}
      </section>
      <label className="field"><span>喝水基础目标（毫升）</span><input type="number" value={water} onChange={(e) => setWater(Number(e.target.value))} /></label>
      <label className="field"><span>体重（公斤，估算运动消耗用）</span><input type="number" value={weight} placeholder={user.weight_skipped ? "已跳过，按 58" : "还没记"} onChange={(e) => setWeight(e.target.value)} /></label>
      <button className="primary" onClick={saveProfile}>保存</button>
      <div className="actions" style={{ marginTop: 18 }}>
        <button className="ghost" onClick={download}>导出我的数据</button>
      </div>
      <p className="fine">下载 JSON。不含密码。</p>
      {!confirm ? (
        <button className="texty" onClick={() => setConfirm(true)}>删除账号与数据</button>
      ) : (
        <div className="error">
          不可恢复。记录、对话和用量都会删掉。
          <div className="actions">
            <button className="ghost" onClick={remove}>确认删除，不可恢复</button>
            <button className="ghost" onClick={() => setConfirm(false)}>留下</button>
          </div>
        </div>
      )}
      <h3>机器人令牌</h3>
      <p className="fine">以后的实体机器人走单独的对话接口，用 Bearer 令牌，不走浏览器 Cookie。</p>
      <button className="ghost" onClick={async () => {
        const created = await api<{ token: string }>("/api/robot-tokens", { method: "POST", body: JSON.stringify({ label: "机器人" }) });
        setToken(created.token);
      }}>创建令牌</button>
      {token && <p className="card">只显示一次：{token}</p>}
      <p className="fine">关于：健康 Wellness · 只做记录。可穿戴心率、血氧、压力本期不接入。</p>
      <button className="texty" onClick={async () => { await api("/api/auth/logout", { method: "POST" }); onDone(); }}>退出登录</button>
    </div>
  );
}
