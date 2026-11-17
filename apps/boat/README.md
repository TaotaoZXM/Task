# Task 应用开发与运行说明

## 独立项目说明

本仓库现为 **Task productivity tool**，已实现 Overview / Manage / Today 三栏第一版。具体功能、验证和限制以 [根 README](../../README.md) 及 [第一版说明](../../docs/WORKSPACE-V1.md) 为准。下文为从 BOAT 分叉保留的历史说明，应用目录暂沿用 `apps/boat`。

本地运行 `npm run demo` 默认使用 `http://127.0.0.1:8896/task/`；生产端口 `3200`，服务 `task.service`，Cookie `task_session`，缓存 `task-v11`。Manage 为 To-do / Done / Checklist / Ideas 四个同级分类，日期分组浏览历史。新增任务支持关联 Checklist 的 AI 拆解草稿、递归调整和逐步完成；每日10项上限已取消。规则与验证见 [任务拆解设计](../../docs/superpowers/specs/2026-11-11-task-decomposition.md)。Expense 页面已停用，兼容接口仍保留；健康及任务复盘默认关闭。

Task 的唯一运行时应用：Web/PWA 前端 + Express / TypeScript API + PostgreSQL。产品由应用与桌面小方屏组成，本目录包含应用及设备共用后端，不包含已验收的小方屏固件或硬件交付。

文档核对日期：**2026-11-09（Asia/Shanghai）**。当前需求基线为 **《A10 PRD v1.2（已确认）》**（2026-11-05 桃桃确认），后续用户已确认的调整以本页和模块履历补充，外部 PRD 尚未改写。来源路径及后续版本同步规则见 [项目 README](../../README.md#产品依据与文档更新)。

## 当前产品与实现

冷启动进入对话。“我的”（导出、删除账号）由顶部账户菜单进入；底部 AI 圆形 + To-do / Done / Idea / Routine / Today 五栏直达模块。任务复盘、正反馈默认停用（`TASK_REFLECTION_ENABLED=0`），原记录、表单代码与导出保留。To-do 与 Done 不再显示 Task 宫格，日期各自独立；Today 不展示复盘和正反馈，当前战报不统计这两项。

Wellness 自 2026-11-09 起可逆停用：`WELLNESS_ENABLED` 默认关闭，仅设置为 `1` 时启用。首次引导仅询问云端处理同意；健康接口、健康录入、健康统计同时停用，原数据及导出保留。恢复只需改服务端环境变量、重启并刷新浏览器。完整范围、账号补引导、回顾保留策略与验证方法见 [模块生命周期与恢复记录](../../docs/MODULE-LIFECYCLE.md)。本页后续旧版实现细节用于说明保留能力，不表示当前默认开放。

| 模块 / 能力 | 当前代码 | 主要位置 |
| --- | --- | --- |
| 登录与引导 | 邮箱注册、验证、登录、密码重置；性别 → 水量 → 出生年月 → 云端同意，无目标步 | `server/src/auth/`、`profile/`、`web/js/onboarding.js` |
| AI 对话 | 规则优先、模型意图兜底、同句多意图处理；文字输入及共享语音面板（Fun-ASR + DeepSeek，需配置）。不再按能量挑选任务 | `server/src/chat/`、`web/js/chat.js` |
| To-do / Done | 与 Idea 并列的独立主导航；任务上限、完成事件补记、灵感转任务；独立日期筛选；原复盘、正反馈暂时停用。新建场景为生活、工作；旧的休息标签仍可读 | `server/src/state/`、`tasks/`、`web/index.html`、`web/js/task-hub.js` |
| Wellness（停用保留） | 四卡顺序为运动 / 饮食 / 睡眠 / 喝水；开关恢复页面、日期、记录及接口；医疗拒答在停用时仍执行 | `server/src/wellness/`、`web/js/wellness.js`、`web/js/features.js` |
| Idea | 独立灵感页、独立周日期选择、记录与转任务；原有灵感数据沿用 | `web/index.html`、`web/js/date-views.js` |
| Routine | 自建、按日勾选；可选有序步骤，最多 10 步、每步最多 60 字，完成后分行展开 | `server/src/routine/`、`web/js/records.js` |
| Today | Cal 月历和选中日记录在前，战报与日记在后；Done 管理归 Task | `web/index.html`、`web/js/records.js`、`server/src/report/` |
| Focus | 服务端时间源、暂停 / 继续 / 结束、刷新恢复、本地背景 | `server/src/focus/`、`web/js/focus.js` |
| 账号与用量 | 导出、删除；月费上限默认 50 元，应用内无额度数字，超限软停 | `server/src/account/`、`usage/` |
| 设备 API | `taskr_` 设备令牌、撤销、对话限流、CORS 白名单；`/v1/chat`、`/v1/summary` 和专注接口 | `server/src/devices/`、`auth/session.ts`、`chat/routes.ts` |
| KB / 记忆 | 知识库来源、区间、版本与个人修正；可选事件投影、日摘要，依赖 002 迁移 | `server/src/wellness/logic/kb.ts`、`kb/`、`memory/` |
| 生理预留 | `GET /api/physiology` 返回空字段，不依赖真机，也不读取这些数值 | `server/src/index.ts` |

PRD 要求进入模块总是重置到第一个子页、模块内切换不增加导航层级、返回回到对话。Task 已有默认 To-do 的入口逻辑；Wellness 入口会重置为运动，Today 重置为当月今天。全局采用白灰黑浅色主题，Wellness 继承 openGym 的版式语言。大面积卡片与宽按钮只用白 / 浅灰底，深色填充仅用于小面积操作。最终字号、留白、选中态与响应布局集中在 `web/css/monochrome.css`。

2026-11-06 导航调整：Expense 的导航、模块入口与前端初始化已移除，旧 DOM 为状态兼容保持不可见且不可交互；不删除历史账目，后端及导出兼容暂留。Done 的已完成列表与任务复盘拆为同级入口，不再显示 Done 内层子页切换。Idea 不再属于 Task，新增灵感后回到今天以显示刚保存的内容。

## 代码结构与关键约定

```bash +code
server/
  src/
    index.ts                   路由装配、BASE_PATH、静态页面注入、启动
    env.ts                     环境变量加载
    db/                        PG 连接、可注入 Db、SQL 迁移
    auth/ profile/             账号、会话、引导
    chat/ tasks/ state/        意图路由、任务状态同步
    wellness/ ledger/ routine/ 健康、收支、生活秩序
    focus/ report/             专注、战报与日记
    devices/ account/ usage/   设备令牌、数据导出删除、后台用量
    kb/ memory/                个人修正、事件与摘要
  scripts/                     demo、nightly、MySQL → PG 可选导入
  test/                        含停用 / 恢复专项测试的 .test.ts 文件
web/
  index.html                   页面结构、原有页面与交互逻辑
  js/                          功能脚本；features.js 同步读取服务端开关，其余功能 defer 加载
  css/                         5 个样式文件（含最终统一视觉层）
  sw.js                        PWA 缓存与离线壳
  manifest.json                PWA 清单
  icon*                        图标资源
deploy/                        环境变量示例、systemd、Nginx
legacy/                        历史快照，非运行时
```

- 前端无打包 / 构建步骤；原有逻辑在 `index.html`，新增模块在 `web/js/`，不能只看独立脚本判断全部行为。
- `tsconfig.json` 仅包含 `server/src/`、`server/scripts/`、`server/test/`；`npm test` 不运行 `legacy/`。
- 任务等状态使用 `user_app_state`；收支使用 `expenses`（`expense` / `income`），Routine 使用 `routines` 与 `routine_checks`。旧同步载荷中的收支 / Routine 字段会被忽略，避免覆盖拆表数据。
- 业务日期主要使用上海时区；金额按整数分入库；模型理解输入，工具返回数字，代码执行计算。
- 健康只记录与估算，不提供专业咨询；医疗问题固定拒答，紧急情况追加就医提示。生理 stub 不进入推荐。

## 本地演示

前置为 **Node.js ≥ 22**（以 `package.json` 的 engines 为准）。在本目录执行：

```bash +code
npm ci
npm run demo
```

打开 [演示入口](http://127.0.0.1:8896/demo) 自动登录，或使用 `admin` / `12345678` 登录。数据由进程内假数据层提供，重启重置，不需要 PostgreSQL。演示模式不等于真实数据库或模型验证；脚本不会主动清除继承的模型环境变量。

验证生产子路径形态：

```bash +code
BASE_PATH=/task PORT=8878 npm run demo
```

打开 [带前缀演示](http://127.0.0.1:8878/task/demo)。

## 真实数据库运行

需要独立 PostgreSQL 实例。配置文件从本目录 `.env`、上级 `apps/.env` 加载；环境变量优先。可参考 `deploy/.env.example`，但需要替换连接串、密钥、运行模式。以下为本地开发示例，不要把生产配置直接照搬到本机。

```dotenv +code
NODE_ENV=development
HOST=127.0.0.1
PORT=3200
BASE_PATH=
SERVE_STATIC=1
DATABASE_URL=postgresql://task:replace-with-local-password@127.0.0.1:5432/task
JWT_SECRET=replace-with-a-random-secret-at-least-16-characters
DEVICE_TOKEN_SECRET=replace-with-another-random-secret
MIGRATE_MAX=001
EXPOSE_DEV_LINKS=1
```

`EXPOSE_DEV_LINKS=1` 仅供本地获取验证 / 重置链接；正式邮件发送需配置 `EMAIL_DELIVERY=directmail` 及相应 DirectMail 参数。生产关闭开发链接暴露，使用独立随机密钥。

```bash +code
npm run migrate
npm start
```

默认打开 [本地应用](http://127.0.0.1:3200/)。`npm start` 自身也会调用迁移，迁移以 `schema_migrations` 记录已执行文件。

**迁移版本规则：**按文件名开头的数字版本选择；`001` 与 `001_init` 都选择版本 001 的所有迁移，`002` 与 `002_memory` 都包含 001 和 002。非法版本值会报错，避免静默跳过。

| `MIGRATE_MAX` | 会选择的迁移（空库记录） |
| --- | --- |
| `001`（默认）或 `001_init` | `001_init.sql`、`001_upgrade_ledger_routine.sql`、`001_voice_requests.sql` |
| `002` 或 `002_memory` | 上述三份迁移及 `002_memory.sql` |

`001_upgrade_ledger_routine.sql` 用 `ADD COLUMN IF NOT EXISTS` 给旧库补 `expenses.kind` 和 `routines.steps`，原有记录默认按支出 / 无步骤处理，当前库已有字段则保持原值。兼容迁移属于版本 001，不需要启用记忆层；迁移记录保证后续启动不会重复执行。

启用记忆层前需确认 PostgreSQL 的 `ltree` 扩展可用且有创建权限，再设置 `MIGRATE_MAX=002` 并迁移。尚未启用 002 时，事件投影关闭，`npm run nightly` 不生成日摘要。

## 界面与操作层级

基于白灰黑浅色系统进一步按用途整理：Task 宫格承担唯一子页切换、隐藏空分组；Wellness 按记录类型提供带单位的输入，补水建议只在喝水子页显示，饮食可直接进入 AI；Expense 并列显示收入 / 支出，流水分事项与金额两列，切换收支不清空已输入金额；Routine 先看清单和完成进度，再按需展开新建；Today 使用紧凑月历和分开的战报 / 日记区域；导出与永久删除分区展示。

控件补充可读标签、保存中和失败反馈。完整取舍及工具验证限制见 [界面优化记录](../../docs/superpowers/specs/2026-11-05-app-workflow-refinement.md)。

## 模块日期选择

Task、Idea、Wellness、Routine、Today 共用 `date-picker.js` 的“月份入口＋周日期条＋回到今天”控件：月份入口打开系统日期选择器，可跨年月跳转；箭头或横向滑动切周；查看非今天时显示“回到今天”，今天以小点标识，选中日浅灰底。各模块日期独立，Idea 按灵感创建日期筛选，Today 回顾 / 战报 / 日记共用日期。旧的前一天 / 日期框 / 后一天整排与 Today 常驻月历已被替换。

Task 待办按截止日筛选，未设截止日期的任务保留显示；Done / 复盘、灵感、正反馈按记录日期筛选。不将当前任务表伪装成历史快照。Today 的未保存日记草稿按日保留（当前页面会话内）。详情见 [日期选择说明](../../docs/superpowers/specs/2026-11-06-unified-date-picker.md)。

## 语音录入（本次新增需求）

本次用户确认接入阿里云 `fun-asr` 录音文件识别：支持普通话、英语、粤语转写，转写原文自动作为用户消息显示并发送到 AI 对话，再由 DeepSeek 提取单项记录，复用业务链路。任务新建、完成 / 补记、运动、饮食、喝水、睡眠、收入支出均走这一流程；缺少数量 / 金额时追问，不默认已经记上。

打字与语音共用 `/api/chat` 和前端发送队列；单次多项记录在历史中保存一条原始输入、一条汇总回复，标注语音转写来源。刷新和重复加载历史不会重复追加气泡。

语音唯一入口为左下 AI 小人儿：轻点进入对话，长按 450ms 后进入录音，松开结束并发送；支持空格键长按。权限 / 配置未完成就松手会取消，避免稍后意外录音；不再创建“语音记一笔”按钮。

新增 `server/src/voice/`、`web/js/voice.js` 和 `001_voice_requests.sql`。对话记录的业务写入及请求回执在同一数据库事务中提交，重试不会重复记录。临时转写使用内存任务及随机凭证音频 URL，单进程运行；原始录音在完成 / 失败 / 超时后清除。

开通后的环境变量、公共音频 URL、Nginx 日志、设备 API、计费与验收见 [语音配置手册](deploy/VOICE.md)。未配置阿里云、DeepSeek 或公网 HTTPS 地址时，语音面板明确显示未就绪。

当前 PRD 基线仍为 v1.2；本次语音新增需求以 [语音方案](../../docs/superpowers/specs/2026-11-05-voice-recording-design.md) 和用户后续确认作为补充，未直接改写外部 PRD。

## 环境配置与常用命令

完整变量清单见 [环境变量示例](deploy/.env.example)。

| 配置 | 当前约定 |
| --- | --- |
| `BASE_PATH` | 本地根路径留空；生产为 `/task` |
| `SERVE_STATIC` | 生产必须为 `1`，由 Node 注入 `<base>` 与 `window.BT_BASE` |
| `DATABASE_URL` | Task 独立 PG 连接串 |
| `JWT_SECRET` / `DEVICE_TOKEN_SECRET` | 分别用于账号会话 / 设备令牌哈希，不沿用 qingzhou 密钥 |
| `MIGRATE_MAX` | 默认 `001`；兼容完整文件名，002 启用条件见上一节 |
| `DEEPSEEK_API_KEY` / `DEEPSEEK_MODEL` | 默认模型配置 `deepseek-flash`；无密钥走规则 / 模板及相应降级逻辑，不保证所有输入可记录 |
| `LIMIT_YUAN` / `WARN_YUAN` | 默认 50 / 40，仅后台计量与阈值判断，应用内不展示 |
| `CHAT_RATE_PER_MINUTE` | 默认每账号 + IP 每分钟 20 次，单进程内存桶 |
| `V1_CORS_ORIGINS` | 设备 API Origin 白名单，不使用通配符 |
| `APP_PUBLIC_URL` | 生产为 `https://www.myqingzhou.com`，邮件路径由 `BASE_PATH` 补齐 |
| `DATA_DIR` | 额外食物目录数据；生产约定 `/opt/task/data` |

```bash +code
npm run dev                       # 开发监听
npm run typecheck                 # TypeScript 检查
npm test                          # 当前应用测试，不需要真实数据库
npm run nightly                   # 已启用记忆表时重建摘要
npm run migrate:mysql -- --dry-run # 可选历史导入预演，需 MySQL 和 PG 连接
```

MySQL 仅用于可选的 qingzhou 历史数据只读导入，Task 正常运行依赖 PostgreSQL；不导入也可从空库运行。

## 部署与隔离

配置的生产入口为 [Task](https://www.myqingzhou.com/task/)。运行目录 `/opt/task`，配置 `/etc/task.env`，服务 `task.service`，端口 `127.0.0.1:3200`，数据库 PostgreSQL `task`。独立运行的 qingzhou 保持自己的进程、数据库、端口与发布周期。

- Nginx 使用 [配置片段](deploy/nginx-task.conf) 反代整个 `/task/`，与 qingzhou 共用主机名与证书；不要让 Nginx 直接读盘返回 `index.html`。
- 会话名为 `task_session`，生产 Path 为 `/task`；PWA 只清理 `task-*` 桶，当前缓存名是 `task-v14`。
- 只部署 `apps/boat/` 运行时，排除 `legacy/`；Task 回滚到上一版 Task 代码，不用旧 qingzhou 快照回滚。涉及数据库结构变更时需另评估迁移兼容性。
- 前端资源发布时递增 `sw.js` 缓存版本；只改 README 不需要升级 PWA 缓存。

详细步骤见 [部署手册](deploy/README.md)。Node 版本按本应用的 **≥ 22**，本轮未执行部署。

## 验证记录

2026-11-09 Wellness 可逆停用：类型检查通过；**117 / 117 测试通过**（28 个 suite，9 个测试文件），其中新增 6 项停用 / 恢复测试。浏览器已验证关闭状态四栏导航、旧健康入口跳 Today、精简云端同意引导，320 / 390 / 768 宽度无横向溢出；另在开启开关的独立进程验证五栏导航、四类健康页及完整四步引导恢复。验证为本地演示和假数据接口，不代表云端已部署。

2026-11-06 在当前工作区执行：

| 检查 | 结果 | 证据范围 |
| --- | --- | --- |
| `npm run typecheck` | 通过，0 错误 | 后端、脚本、测试的静态类型 |
| `npm test` | **111 / 111 通过**，27 个 suite，8 个测试文件 | 假数据层、规则逻辑、ASR / 记录接口模拟、前端脚本行为及结构断言 |
| 迁移版本选择核对 | `001` / `001_init` → 3；`002` / `002_memory` → 4 | 假执行器选择测试；基础迁移另经嵌入式 PostgreSQL 实际执行 |

浏览器（Playwright，本地 `/task/` 演示）已验证：Wellness / Expense 默认子页重置、历史日分类、Today 当月今天重置、日记模拟 503 失败保留草稿并重试成功、对话收入与简短支出。演示使用假数据，不代表真实 PostgreSQL 持久化或线上验收。另用 PGlite 嵌入式 PostgreSQL 引擎验证了实际 SQL：新库 / 旧库升级、六类记录写入、任务截止时间及完成、幂等重试、失败回滚、删号级联。该验证不替代目标 RDS 的网络、权限和扩展联调。

单测通过不等于真实 PostgreSQL 迁移、真实模型、线上服务或硬件链路验收通过。本轮未对 `legacy/` 运行测试，也不沿用旧 README 的 66 项测试结果作为当前记录。

## 已知差距与待验证事项

以下来自本轮代码核对及已有记录，不是完整 PRD 验收报告。

本轮已修复：迁移版本选择、旧库收入 / 步骤补字段、对话收入和简短支出、模块默认子页重置、分类跟随流水日期、Today 进入时回到今天、日记保存状态与失败重试。新增测试执行实际处理函数、脚本事件和 API 边界；日期分类保留收支独立合计。

剩余验证事项：

1. **数据库环境**：生产实际 schema、历史导入和持久化全链路仍需在目标环境验收。
2. **真实语音 / 模型与邮件**：Fun-ASR 真人录音（含粤英混说）、DeepSeek 接口、现价、表外食物估算、模型意图兜底、战报生成以及邮件收发未在本轮用真实凭据验证；不能将降级路径视为完整模型能力。
3. **小方屏首版必交但尚未验收**：应用侧已有共用 API、设备令牌、限流和专注接口；工业设计、通信协议、设备固件及实机速记 / 专注全链路仍需对接验证。
4. **记忆为首期可选能力**：事件与日摘要依赖 002 及 `ltree`；周反思、画像晋升、向量检索未作为已交付能力。夜间任务是否生产启用需另核实。
5. **其余交互与指标待逐项验收**：模块返回 / 弹层、完整全日链路、后台指标覆盖等尚未在本轮做浏览器或真实环境验收；多进程限流需共享存储。

## 后续需求与文档维护

- 当前以 v1.2 已确认为需求基线。收到新版 PRD 时先核实版本和确认状态，再对照代码记录“已实现 / 有差距 / 待验证”，同步根 README 和本文件。
- 草稿版本和历史要求保留来源，不将“PRD 已确认”等同于“代码已完成”；未决产品项继续跟随当前 PRD §8。
- 历史实现取舍已移到 [实现历史](../../docs/IMPLEMENTATION-HISTORY.md)；[合仓记录](../../docs/MERGE.md) 保留来源信息。
- [路线图](../../docs/ROADMAP.md)、[截图索引](../../docs/UI-INVENTORY.md) 仍包含 v1.0 及旧界面口径，后续按新基线核对，当前仅作历史参考。
