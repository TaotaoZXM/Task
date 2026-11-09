# C03 BOAT

BOAT 是面向拖延、启动困难和生活节奏管理的 AI 生活搭子，也是桌面陪伴机器人项目的应用端。通过任务、灵感、日常清单、Done List、战报与日记帮助用户看见“做到了什么”。产品包含应用与硬件小方屏；当前仓库交付 Web/PWA 应用和设备侧共用后端，小方屏实机尚未在本轮验证。

## 产品依据与文档更新

当前需求基线为 **《A10 PRD v1.2（已确认）》**，确认日期为 **2026-11-05**。PRD 本机位置：[A10 PRD v1.2（已确认）](</Users/xiaoming/Library/Mobile Documents/iCloud~md~obsidian/Documents/06.C组团队/02.项目/C03 BOAT/3.产品方案（A03 A07 A09 A10 A11）/A10 PRD v1.2（已确认）.md>)（Obsidian 外部文件，不随仓库分发）。

PRD 定义需求和验收标准；README 记录代码现状、运行方法和已知差距，不能以文档描述替代功能验收。后续生成新 PRD 时，以最新已确认版本为需求依据，并在同步 README 时更新版本、确认日期、来源和实现差距；待确认稿单独标注，不提前宣称实现完成。

## 产品结构

冷启动进入 AI 对话，顶部账户菜单承载“我的”和退出登录；底部为独立 AI 圆形入口与 To-do / Done / Idea / Routine / Today 五栏导航。

| 入口 | 内容 / 子页 | 当前默认落点 |
| --- | --- | --- |
| AI | 问候与轻启动、消息流、文字输入 | 对话 |
| To-do | 待办与任务管理；专注倒计时挂靠任务 | 待办列表 |
| Done | 已完成任务与补记完成事件 | 已完成列表 |
| Idea | 灵感记录、按日回看、转为任务 | 灵感列表 |
| Routine | 用户自建清单、有序步骤、按日完成态 | 清单 |
| Today | Cal 月历回看 → 今日战报 → 日记 | 当月与今天 |

2026-11-06 用户调整：Idea 独立为一级模块，Expense 界面已移除；历史账目及导出兼容保留，外部 PRD 尚未改写。

2026-11-09 用户确认暂时停用 Wellness：统一开关 `WELLNESS_ENABLED` 默认关闭，保留全部健康代码与历史数据；开启为 `1` 并重启后可恢复。文字 / 语音健康录入、健康接口、健康引导与健康战报统计随同停用。详见 [模块生命周期与恢复记录](docs/MODULE-LIFECYCLE.md)。

同日停用任务复盘、正反馈（`TASK_REFLECTION_ENABLED=0`），将 Task 拆为与 Idea 并列的 To-do、Done。历史复盘和正反馈数据保留于账号导出，新建任务不再询问是否复盘。

语音保留 Fun-ASR 适配代码，尚未配置服务及真实调用验证；供应商仍待比较选择。语音文字可进入 AI 对话共用录入流程，具体支持以配置后的实际联调为准。生理 / 可穿戴接口仅留空 stub，不进入推荐。当前验证范围与剩余事项见 [应用 README](apps/boat/README.md#已知差距与待验证事项)。

## 仓库与技术结构

仓库只有一个运行时应用 `apps/boat`：原生 HTML/CSS/JavaScript 前端（无构建步骤），Express + TypeScript 后端，PostgreSQL 数据库。`legacy/` 仅供历史对照，不参与构建、启动、测试或部署。

```bash +code
C03-BOAT/
  README.md                     项目入口与需求基线
  apps/boat/
    README.md                   实现现状、运行、配置、验证与差距
    server/src/                 后端、数据库迁移、业务路由
    server/scripts/             演示、夜间摘要、可选数据导入
    server/test/                当前应用测试
    web/                        页面、JS、CSS、PWA 资源
    deploy/                     systemd、Nginx、环境变量示例
    legacy/                     qingzhou / fitness-helper 历史快照
  docs/
    IMPLEMENTATION-HISTORY.md   从旧 README 移出的历史决策
    MERGE.md                    合仓来源记录
    ROADMAP.md                  历史开发路线图（仍引用 PRD v1.0）
    UI-INVENTORY.md              历史截图索引（含已被替代的界面说明）
```

`ROADMAP.md` 和 `UI-INVENTORY.md` 尚未按 v1.2 全面重核，本轮保留为历史参考，不作为当前验收完成证明。

## 本地启动与验证

需要 **Node.js ≥ 22**。先进入应用目录安装依赖；演示使用进程内假数据，不需要 PostgreSQL，重启后恢复种子数据。

```bash +code
cd apps/boat
npm ci
npm run demo
```

打开 [本地演示](http://127.0.0.1:8877/demo) 可自动登录演示账号；演示环境不用于生产数据。验证子路径时另行使用 `BASE_PATH=/boat PORT=8878 npm run demo`，打开 [子路径演示](http://127.0.0.1:8878/boat/demo)。

真实数据库运行需先配置 `.env`，再执行迁移与启动，详见 [应用 README](apps/boat/README.md#真实数据库运行)。迁移按数字版本选择，默认 `MIGRATE_MAX=001` 会执行基础表及收入 / Routine 步骤兼容迁移，记忆层仍需显式启用 002。

```bash +code
npm run typecheck
npm test
```

2026-11-06 本地复核：TypeScript 检查通过，测试 **111/111 通过**。测试使用假数据层及源码断言，不代表真实数据库、模型、线上或小方屏已验收。

2026-11-09 Wellness 停用与恢复复核：TypeScript 检查通过，测试 **117/117 通过**；本地浏览器已验证四栏导航、精简引导、日记保存，以及打开开关恢复五栏、健康四卡与完整引导。此轮未部署云端。

## 界面风格

默认采用白、灰、黑的浅色界面，参考 Codex 的克制布局：白色页面、浅灰选中态、细边界和轻阴影。大面积卡片及宽按钮保持白色 / 浅灰底，仅发送等小按钮允许深色填充；不再使用深绿色或彩色渐变。统一视觉层位于 `web/css/monochrome.css`，覆盖六个模块、登录 / 引导、录音和专注弹层；PWA 图标与启动配色同步为灰阶。

## 语音录入

语音入口统一为长按左下 AI 小人儿：轻点进入对话，长按说话、松开发送。各模块及输入栏不再显示独立语音按钮。语音流程为录音 → Fun-ASR 转写 → AI 对话自动显示原文并发送 → DeepSeek 多语言理解 → 统一记录。打字和语音共用对话入口，聊天历史保留用户原文及一条汇总回复。覆盖任务新建 / 完成、健康四类与收入支出；同句可含多项记录。录音最长 60 秒，不长期保存。

开通后配置 `DASHSCOPE_API_KEY`、现有 `DEEPSEEK_API_KEY`、公网 `APP_PUBLIC_URL`，并运行基础迁移。完整操作、接口、费用及验证范围见 [语音配置手册](apps/boat/deploy/VOICE.md)。真实普通话 / 英语 / 粤语效果仍需开通后真人录音验收。

## 部署与 qingzhou 隔离

配置的线上入口为 [BOAT](https://www.myqingzhou.com/boat/)。BOAT 与独立运行的 qingzhou 共用主机名和证书，各自使用独立进程、数据库、密钥、会话与缓存。

| 资源 | BOAT | qingzhou |
| --- | --- | --- |
| 运行目录 / 服务 | `/opt/boat` / `boat.service` | `/opt/qingzhou` / `qingzhou.service` |
| 数据库 | PostgreSQL `boat` | MySQL `qingzhou` |
| 监听端口 | `127.0.0.1:3100` | `127.0.0.1:3000` |
| URL 前缀 | `/boat/` | `/taskmanager/`、`/api/` |
| 会话 / PWA 缓存 | `boat_session`（Path=`/boat`）/ `boat-*` | qingzhou 自有 |

生产必须设置 `BASE_PATH=/boat`、`SERVE_STATIC=1`，由 Node 注入页面前缀，Nginx 全量反代 `/boat/`，不单独签发同域名证书。操作步骤见 [部署手册](apps/boat/deploy/README.md)；本轮没有访问或修改线上环境。
