# BOAT 统一应用（`apps/boat`）

按《C03 BOAT 代码优化方案 v4》在合并树上实现的统一应用：**Express + TypeScript + PostgreSQL**。
唯一依据是《A10 PRD v1.0（已确认）》。旧的 `apps/qingzhou` 与 `apps/fitness-helper` 已用 `git mv` **一行未改**地移入 `apps/boat/legacy/`：仓库层面只剩 `apps/boat/` 一个应用；归档既是回归基线，也是 §11 回滚所需的旧版本目录，**不参与运行时与部署**（详见 `legacy/README.md`）。

| 项 | 值 |
|---|---|
| 代码基线 | `main@fb21384` |
| 新增后端 | 40 个 TS 文件，约 5,900 行 |
| 新增前端 | 5 个独立 JS、1 个作用域 CSS + `index.html` 仅追加 6 行标签 |
| 验证 | `tsc --noEmit` 通过；新测试 **87/87**；旧基线未减少 |

---

## 1. 工作包对照

| WP | 内容 | 主要位置 |
|---|---|---|
| WP0 | 基线记录：qingzhou 32/44（12 项需真实 MySQL）、fitness typecheck 通过、self-test 55/55 | 未改动旧 app |
| WP1.1 | qingzhou 服务端 TS 化（`strict:true`）；`tsx` 运行与测试 | 全部 `server/src/**/*.ts` |
| WP1.2 | `pg` 连接池 + 可注入 `Db`、顺序迁移 + `schema_migrations`、毫秒乐观锁、MySQL→PG 迁移脚本与对账 | `db/pool.ts`、`db/migrate.ts`、`db/migrations/*.sql`、`scripts/migrate-mysql-to-pg.ts` |
| WP1.3 | 环境变量合并为 `DATABASE_URL` / `JWT_SECRET` / `DEVICE_TOKEN_SECRET` 等 | `env.ts`、`deploy/.env.example` |
| WP1.4 | 服务端任务上限校验；`expenses`、`routines` + `routine_checks` 拆表；旧字段忽略 | `state/routes.ts`、`ledger/`、`routine/` |
| WP1.5 | `sw.js` 缓存名 `boat-v2`（Cache Storage 桶名；此前误沿用 `qingzhou-vN`，已按项目名重命名），新 JS/CSS 全部预缓存；`activate` 只清理 `boat-*` 桶——Cache Storage 按 origin 共享，整桶清空会连 qingzhou 的离线缓存一起删掉 | `web/sw.js` |
| WP2.1 | 对话页保留轻启动，下加消息流与固定输入栏；无麦克风、无额度文案 | `web/js/chat.js` |
| WP2.2 | 四步强制引导（性别→水量→出生年月→云端同意），无目标/病史/年龄段 | `profile/routes.ts`、`web/js/onboarding.js` |
| WP2.3 | ¥50 上限配置化、超限固定句、对话接口不返回金额、仅管理员可查 | `usage/quota.ts` |
| WP2.4 | Wellness 逻辑移植、`repo.ts` 异步 PG 重写、路由重写、遗留咨询代码删除 | `wellness/` |
| WP2.5 | `boatr_` 设备令牌、独立撤销、限流 20 次/分、`/v1` CORS 白名单 | `devices/`、`auth/session.ts`、`chat/routes.ts` |
| WP2.6 | 规则优先 + 模型兜底的统一路由，同句多意图合并，轻启动服务端复刻 | `chat/intent.ts`、`chat/router.ts`、`tasks/recommend.ts` |
| WP2.7 | 一键导出（排除密码/令牌哈希/用量）、事务删号 | `account/routes.ts` |
| WP2.8 | 战报 stats 由代码算、narrative 模板+可选模型、日记、应用内复盘提醒 | `report/routes.ts` |
| WP2.9 | 服务端时间源的专注倒计时、暂停/继续/结束、刷新恢复、3 个本地背景 | `focus/routes.ts`、`web/js/focus.js` |
| WP2.10 | 记录页健康四卡、周条、切日、改后重算、openGym 作用域样式 | `web/js/wellness.js`、`web/css/opengym.css` |
| WP2.11 | 开销按日/分类回看、Routine 按日完成态 | `web/js/records.js` |
| WP3.1 | KB 区间/置信度/版本、个人修正链路、`lookup_miss` 原文 | `wellness/logic/kb.ts`、`kb/personal.ts` |
| WP3.2 | `life_events` 幂等投影、脏标记、夜间日摘要 | `memory/`、`scripts/nightly.ts` |
| WP3.3 / D1.13 | 画像晋升与向量检索：**按方案延后**，仅保留 `profile_facts` 表供隐私断言 | `002_memory.sql` |

---

## 2. 目录

```
apps/boat/
  server/src/
    index.ts                 应用装配（Nginx/路径/端口/JWT Cookie 形状不变）
    env.ts errors.ts http.ts
    db/          pool.ts（query/one/rows/tx + createFakeDb）、migrate.ts、migrations/
    auth/        session.ts（JWT + boatr_ 分支）、routes.ts、mail.ts、pages.ts、admin.ts
    state/ profile/ wellness/ chat/ tasks/ ledger/ routine/ focus/ report/
    devices/ account/ usage/ memory/ kb/
  server/scripts/  migrate-mysql-to-pg.ts、nightly.ts
  server/test/     core / intent / recommend / app（4 个 .test.ts，共 66 例）
  web/             index.html（原位）、js/、css/opengym.css、sw.js、图标
  deploy/          .env.example、boat.service、nginx-boat.conf、enable-https.sh、nightly.timer/service
  legacy/          qingzhou/ 与 fitness-helper/ 归档快照，非运行时（见 legacy/README.md）
```

> §5 目标架构的运行时目录仍是 `server/` + `web/`，未因归档而改变。`tsconfig.json` 的 `include`、`npm test` 的 glob、`sw.js` 预缓存、`express.static` 与 Nginx deny 名单都不覆盖 `legacy/`。

---

## 3. 运行与验证

前置：**Node ≥ 22**、一个 PostgreSQL 实例（本机/容器/RDS）。

```bash
cd apps/boat
npm ci
# .env 或环境变量：DATABASE_URL、JWT_SECRET(>=16)、DEVICE_TOKEN_SECRET
npm run migrate          # 默认只到 001_init.sql
npm start                # http://127.0.0.1:3100/
npm run typecheck        # tsc --noEmit
npm test                 # node --import tsx --test
npm run migrate:mysql -- --dry-run   # 需要 MYSQL_DATABASE_URL + DATABASE_URL
npm run nightly          # 002 未启用时为 no-op
```

**已实测（本机 2026-11-04）**

| 检查 | 结果 |
|---|---|
| `apps/boat` typecheck | 通过，0 错误 |
| `apps/boat` npm test | **66 / 66 通过** |
| 5 个前端 JS + sw.js `node --check` | 全部通过 |
| 旧 qingzhou `npm test` | 32 / 44（与基线一致；12 项失败全部因本机没有 MySQL） |
| 旧 fitness-helper typecheck / self-test | 通过 / **55 / 55** |

测试用 `createFakeDb()` 注入，**不需要真实数据库即可运行**。真实 PG 的联调、迁移演练仍需在有数据库的机器上做（见 §6）。

---

## 4. §1 决策表与 §13 待确认项：本轮按推荐执行

| 编号 | 执行结果 |
|---|---|
| D1.1 / D1.2 / D1.3 / D1.4 | 保留 Express、后端 TS 化、PostgreSQL、P1 一次性迁库 |
| D1.5 / D1.9 | 部分拆表；对话页保留轻启动 + 下方聊天（§4 定稿） |
| D1.6 | 不引入构建；`index.html` 现有代码原位不动 |
| D1.7 / D1.8 | 只用 qingzhou 账号；`boatr_` 长期可撤销令牌 |
| D1.10 / D1.11 | ECS + RDS + Nginx + systemd；¥50/40 告警/100% 停用，配置化 |
| D1.12 / D1.13 | 引导入 `user_profile`；向量检索不做 |
| Q1 | **未验证，阻塞 002**。默认 `MIGRATE_MAX=001`，P1 不受影响 |
| Q2–Q5、Q8–Q12 | 按推荐：白名单 CORS、50 元、20 次/分、首次打开复盘时生成战报、保留旧页面、不并入睡前清单、不进向量检索 |
| Q6 | openGym 具体色值设计未提供，CSS 中是**解释性实现**，待设计替换 |
| Q7 | 分类集合 餐饮／交通／购物／其他，助手推断后由用户确认 |

---

## 5. PRD 验收对照

| 验收 | 实现与验证位置 |
|---|---|
| B1 引导不可跳过、无目标步 | `profile/routes.ts` 拒绝 `goals` 等 8 类字段；`core.test.ts`；全屏遮罩无关闭入口 |
| B2 默认对话 Tab | 导航与 `shellNavFor` 原位保留；`recommend.test.ts` 断言函数未改名 |
| B3 全日链路 | `chat/router.ts` 规则分流；`intent.test.ts` 覆盖醒/轻启动/饮食/开销/Routine/战报/睡 |
| B4 导出删除、无额度 UI | `app.test.ts` 超限软停固定句无数字；`recommend.test.ts` 页面无 `¥`/额度数字 |
| W1 表外食物估算入库 | `wellness/chat.ts` + `parse_cache`；`intent.test.ts` |
| W2 含糖饮料／酒口径 | `countsAsWater` 与 `addManualDrink`；`intent.test.ts` |
| W3 四卡 | `web/js/wellness.js` |
| W4 攀岩 MET 8、未识别不丢弃 | `parse.ts` ACTIVITIES；`intent.test.ts` 两例 |
| W5 只记时间／时长 | `addSleep` 不做评价；`intent.test.ts` |
| W6 医疗拒答、紧急追加 | `wellness/logic/rules.ts`；`intent.test.ts` |
| P1/P2 生理 stub | 全仓仅 `index.ts` 一个 `GET /api/physiology`；`app.test.ts` 断言空值；推荐路径不读它 |
| 7.4 | 服务端任务上限、Done/灵感保留、战报、开销对话记账、Routine 勾选、设备 API 与专注接口齐备 |

---

## 6. 上线清单（§11）与回滚

> **BOAT 与 qingzhou 是两个独立应用。** BOAT 有自己的目录 `/opt/boat`、用户 `boat`、
> 服务 `boat.service`、配置 `/etc/boat.env`、PostgreSQL 库 `boat`、端口 `3100`、
> 域名与证书；qingzhou 的部署、数据库与进程一律不动。完整步骤见 `deploy/README.md`。

- [ ] 在 RDS PostgreSQL 执行 `SELECT * FROM pg_available_extensions WHERE name='ltree'`，确认 Q1
- [ ] BOAT 自己的 PG 库建好（`boat`），连接串只授予该库权限
- [ ] `JWT_SECRET` / `DEVICE_TOKEN_SECRET` 用 `openssl rand -hex 32` 新生成（不与 qingzhou 共用）
- [ ] 可选：需要 qingzhou 历史数据时，用**只读账号**跑一次性 `npm run migrate:mysql`，
      演练 ≥2 次（`--dry-run` + 实跑），确认 `mismatches` 为空、行数与 `state` SHA-256 对账一致；
      不需要历史数据则跳过，BOAT 从空库开始

部署顺序：①建 BOAT 的 PG 库 → ②`rsync apps/boat/` 到 `/opt/boat`（排除 `legacy/`）→
③`/etc/boat.env` → ④`boat.service` 启动（迁移自动执行）→ ⑤`nginx-boat.conf` + 证书 →
⑥冒烟（含 `curl /api/health`、注册登录、记一笔收入与支出、Task 宫格、Today 的 Cal）。
全程不需要停 qingzhou。

回滚：BOAT 回上一版代码并 `systemctl restart boat`；与 qingzhou 无关。
发版：每次前端改动 bump `sw.js` 的 `CACHE`（当前 `boat-v2`）；旧 PWA 的 `localStorage`
里仍有 `expenses/routines`，服务端会忽略这些字段并返回 `ignoredFields`。

---

## 7. 未验证 / 仍缺的事项（如实标注）

1. **本机没有 MySQL / PostgreSQL 服务**，方案 §15 同样未跑通。所有 DB 相关行为用 `createFakeDb` 单测覆盖，**未做真实库联调、未做迁移演练**。
2. `auth-security.test.mjs` 依赖真实 MySQL（`qingzhou_test`），本机 12 项失败是基线固有问题，不是本次改动引入。
3. DeepSeek 当前价格与接口行为【未验证】，`pricing.ts` 的价格表是原样移植，上线前人工核对。
4. 真实 `DEEPSEEK_API_KEY` 的模型兜底、表外食物模型估热、战报模型文案在本机未跑（无密钥），均有无密钥降级路径。
5. openGym 精确色值/字号（Q6）、小方屏通讯协议（A12）、硬件本体：PRD 要求首版必交，本次只交付了共用的后端 API 与鉴权/限流/计量。
6. WP3.3 周反思与画像晋升随 A14 另评审；向量检索按 D1.13 不做。
7. 单进程内存限流，多进程部署需换共享存储（§14 已记录）。

---

## 8. 与方案 v4 的有意偏离（逐条说明）

| 偏离 | 理由 |
|---|---|
| 新 UI 全部由 JS 动态创建，`index.html` 只追加 4 个 `<link>` + 8 个 `<script defer>`；另更正健康模块 3 处遗留内容：两段「健康仍在 `apps/fitness-helper`／这里不写入健康数据」的占位文案，以及「健康」入口的跳转目标 | 方案 D1.6 要求「现有代码原位不动」。5 个旧测试用 `html.indexOf('function xxx')` 切片，追加容器虽不影响，但零侵入更安全；`recommend.test.ts` 断言新旧页面函数名列表完全一致。合仓后旧文案与事实矛盾；四卡在记录页（WP2.10），入口改为与 `recordsNav` 完全同款的 `showScreen('cal')`，`wellnessScreen` 结构按 Q10 保留不删 |
| 底部导航改为「左侧 AI 圆形 + 右侧 5 栏胶囊」（Task / Wellness / Expense / Routine / Today） | 用户新需求（参考图），超出方案 §5 的 4 Tab 约定。仍按 D1.6 零侵入实现：新增 `web/css/dock.css` + `web/js/dock.js`，旧 `.bottom-nav` 保留在 DOM 仅用 CSS 隐藏，`navs` 对象与 `showScreen()` 不变，函数名列表断言仍通过。账号页（导出／删除）从 appbar 账户菜单进入；子页「返回模块」改为「返回对话」，`modulesScreen` 结构按 Q10 保留在 DOM。缓存名按 §11.5 每次前端改版递增 |
| Task 栏目落地改为「宫格首页 + 4 个子页面」（To-do / Done / 灵感 / 正反馈） | 用户新需求（参考支付宝首页宫格）。新增 `web/css/task-hub.css` + `web/js/task-hub.js`：新建 `taskHubScreen` 并注册进 `screens` 映射，**不移动任何现有 DOM 节点**；4 格分别路由到既有 `todoScreen`（任务／灵感 Tab）、`doneScreen` 与 `startScreen` 的正反馈聚焦模式，子页顶部注入「‹ 任务」返回条。原有 Tab／入口按钮重定向到同一层级，离开 Task 时自动清理面包屑与聚焦态；宫格与旧 Tab 的数量由真实 DOM 同步。缓存名 bump 到 `qingzhou-v11` |
| Wellness 删掉「健康四卡」标题行，四卡改为 运动／饮食／睡眠／喝水 的子页面入口；Expense 增加 收入／支出／收支分类 三个子页面 | 用户新需求。Wellness 改 `web/js/wellness.js`：四张卡按新顺序重排并成为可点击的 tab，点卡片后当日明细与「记一笔」表单按该分类过滤，不再有分组标题；样式在 `web/css/subpages.css`。Expense 新增 `web/js/expense-subpages.js`：顶部 3 个子页切换，支出沿用原 `#boatLedger` 不动，收入与收支分类为新面板。**收入目前只存浏览器本地**：A10 PRD 模块 03 只定义「开销」，`expenses` 表也无收入类型，界面已明确标注该限制；若要云端同步需另行扩展表结构、迁移与 API。缓存名 bump 到 `qingzhou-v12` |
| ~~Expense 三个子页合并为两个：收支记录（收入在前 + 支出在后）、收支分类~~（已被下一条「单条收支流水」取代） | 用户后续需求。原「收入」「支出」两个子页合并为「收支记录」；收入当时仅存浏览器本地，随后按用户最新要求升级为云端流水（见上方「单条收支流水」条目） |
| Routine 支持有序步骤：添加时录入 step1…stepN，勾选完成后分行展开 | 用户新需求，超出 PRD M05（原只有 title + 按日勾选）。`001_init.sql` 的 `routines` 表加 `steps jsonb`（001 尚未在任何真实库执行过，直接改初版 schema）；路由清洗步骤（≤10 步、每步 ≤60 字）并随 GET 返回；前端添加表单为「名称 + 动态步骤行（可加可删、自动重编号）」，已勾选的 Routine 在清单里按 step1、step2…… 分行展开。对话里建的 Routine 无步骤，不受影响 |
| 对话页顶部简化：删「今天请开始吧／今天的正反馈」两块入口与副标题，问候语改为「现在状态如何，要不要先开始？」并兼任轻启动触发 | 用户新需求。`applyStartPanel` 对已删除元素的查找改为可选（无空引用）；轻启动（能量三档 → 推荐 3 件事）改为点问候语展开，`role="button"` + Enter/空格可触发，M01-F1 不丢功能；正反馈仍从 Task 宫格进入。缓存名 bump 到 `qingzhou-v14` |
| 各模块默认落在第一个子页：Task 点进去直接显示 To-do（宫格常驻在子页标题下方，对齐参考图「宫格 + 内容」布局），删掉宫格下的「今天」统计框 | 用户新需求。`task-hub.js` 重构：独立宫格屏与 `screens.taskHub` 注册删除，宫格改为单个 DOM 节点随子页挂载（`mountGrid`），「‹ 任务」返回条被常驻宫格取代；正反馈聚焦模式排除对象改为 `.boat-task-grid`。Wellness（运动）与 Expense（收支记录）此前已默认第一子页，复验通过。缓存名 bump 到 `qingzhou-v15` |
| 部署完全独立：`/opt/boat`、用户 `boat`、`boat.service`、`/etc/boat.env`、PostgreSQL 库 `boat`、端口 `3100`、BOAT 自己的会话 Cookie 与数据库；qingzhou 的目录/服务/数据库一律不动 | 用户明确要求「qingzhou 与 boat 完全独立、互不打扰」。方案 §11 的「切换/接管 qingzhou」前提不再成立：BOAT 是新应用，不是 qingzhou 的下一版。`deploy/` 下的 `boat.service`、`nginx-boat.conf`、`enable-https.sh`（`BOAT_DOMAIN` 参数化）与 `.env.example` 全部重写；JWT 密钥要求新生成而非沿用 qingzhou；从 qingzhou 导入历史数据降级为**可选的一次性只读迁移**（见 `deploy/README.md` §10） |
| `002_memory.sql` 默认不执行（`MIGRATE_MAX=001`） | Q1 未验证 `ltree`；P1 不应因扩展不可用而启动失败。事件投影用 `detectMemoryTables()` 能力开关，未启用时静默跳过 |
| `parse.ts` 增加「23:10睡07:10醒」时钟对解析 | 原实现只匹配「我睡了／我醒了」，PRD M02-F8 明确要求等价写法也能写入；这是唯一的逻辑增强，其余纯逻辑文件仅改 import |
| `/api/state` 未加引导门禁 | 它是离线优先的同步通道，强制 403 会让旧客户端在引导前丢数据；门禁加在对话与 Wellness 记录接口（方案原文） |
| 战报 `narrative` 模板优先、模型可选 | Q9 推荐「首次打开复盘时生成、不上定时」；无密钥时必须有温和空态文案，PRD 要求不报错 |
| 「LOOKING BACK / Cal」回看区块从 Wellness（`calScreen`）移入新的 `todayScreen`，内容与原 qingzhou Cal 界面完全一致（月历 + 选中日记录），今日战报与日记跟在其后；Done 相关的标题/说明/列表留在 `doneScreen`，继续作为 Task 宫格「Done」子页 | 用户新需求（Today 只保留原 Cal 内容）。新建 `todayScreen` 并注册进 `screens` 映射，dock 的 Today 栏目指向它，`SCREEN_TO_SLOT` 中 `done` 改映射到 Task；`renderCal()` 按 id 查找、逻辑零改动，`showScreen` 进入 today 屏时触发。战报面板挂载目标从 `doneScreen` 改为 `todayScreen`。顺带加固 `syncActive`：Task 高亮覆盖只在可见屏确为 Task 子页复用屏（todo/done/start）时生效，避免绕过 dock 的 `showScreen` 调用让高亮卡在 Task。缓存名 bump 到 `qingzhou-v17` |
| Expense 只保留一条「收支 · 按日流水」：收入与支出都记进同一条云端流水，删掉独立收入面板与本机存储；表单为 支出/收入切换 + 金额 + 分类可选 + 明细（替代原「买了什么」，置于分类可选右侧） | 用户新需求（收入升级为正式能力，超出 PRD M04 只定义开销的范围）。`001_init.sql` 的 `expenses` 表加 `kind text DEFAULT 'expense'`（001 尚未在任何真实库执行过，直接改初版 schema）；`ledger/routes.ts` 新增 `INCOME_CATEGORIES`／`normalizeKind`，POST 接受 `kind`，GET 返回 `expenseCategories`/`incomeCategories`/`totalYuan`（仅支出）/`incomeYuan`；战报的支出 `SUM` 加 `AND kind = 'expense'` 防止收入虚增开销；导出列含 `kind`。收入相关记录从此参与云端同步、分类汇总与导出。缓存名 bump 到 `qingzhou-v18` |
| Task 宫格改为子页面的**第一个元素**（标题、说明、Tab 都在它下面），并在离开 Task 时隐藏 | 用户指出宫格位置不对：宫格必须在最上方，任何子页内容都不能在它之上。`mountGrid` 由「插到 `.work-head` 之后」改为 `screen.insertBefore(grid, screen.firstChild)`；`leave()` 补 `grid.style.display = "none"`，修掉「离开 Task 后宫格残留在对话页」的泄漏（正反馈子页复用 `startScreen` 时可见） |
| 全局统一为浅色主题：Wellness 弃用纯黑 openGym 配色，改用 `--surface/--soft/--line/--accent` 令牌；分类汇总的硬编码灰色换成 `var(--muted)` | 用户要求「整体优化 UI，最主要统一风格」。版式语言保持（2×2 大数字卡、周条、切日工具条），只统一配色：白卡 + 深绿数字 + 浅绿选中态，与对话、Task、Expense、Routine、Today、我的完全一致；`opengym.css` 中 `#calScreen` 的暗色 `.cal-*` 规则此前已随 Cal 迁移删除 |
| PWA 缓存桶名由 `qingzhou-vN` 改为 `boat-v2` | 该字符串是 Cache Storage 的桶名（用户不可见），合仓时从 `apps/qingzhou/web/sw.js` 原样带过来，属遗留命名；`activate` 只删 `boat-*` 桶，避免误删同 origin 下 qingzhou 的缓存。测试断言改为只校验 `const CACHE` 行 |
| `handleWellnessChat` 不再自己写消息，由 `chat/router.ts` 统一持久化 | 同句多意图需要一条 user/assistant 消息对应合并后的回复，避免重复 |
| 正式地址确定为 **https://www.myqingzhou.com/boat/**：BOAT 以子路径挂载，与 qingzhou 共用主机名与证书 | 用户给出实际域名。改动贯穿四层：① 服务端新增 `BASE_PATH`（`/boat`），`createApp` 用 `app.use(base, core)` 把整棵路由挂上去，core 内的路径仍从 `/` 起算，路由代码零改动；② `index.html` 由服务端**逐请求注入** `<base href="/boat/">` 与 `window.BT_BASE`（Nginx 直接读盘会返回没有 base 的裸壳，所以生产必须 `SERVE_STATIC=1` 全量反代）；③ 前端 6 个 `api()` 副本统一走 `btUrl()` 拼前缀，`sw.js` 的 API 旁路判断改用自身 scope 推导的 `BASE`；④ 邮件验证/重置链接、认证页跳转、`appHomeUrl` 全部带前缀。同时修掉两处同域冲突：Cookie 由 `qingzhou_session` 改名 `boat_session` 且 `Path=/boat`（原名同 Path 会让两应用互相顶掉登录），`activate` 只清 `boat-*` 缓存桶（Cache Storage 按 origin 共享）。Nginx 由独立 server block 改为 `snippets/boat.conf` 片段，`enable-https.sh` 替换为 `install-nginx.sh`（不再重复签发同域名证书）。新增 `base-path.test.ts` 12 项，缓存名 bump 到 `boat-v2` |

---

## 9. 下一轮建议

真实 PG 联调 → 迁移演练与对账 → 冒烟脚本（B1–B4 / W1–W6 / P1–P2 逐条）→ 设计提供 openGym 令牌 → 硬件端接入 `/v1/chat`、`/api/focus` → 保留一个版本周期后删除 `legacy/fitness-helper/` 的 `Dockerfile` / `docker-compose.yml` / `Caddyfile.snippet`（方案 §11.7），回滚窗口关闭后整体删除 `legacy/`。
