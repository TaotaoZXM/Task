# Task

Task 是从 BOAT 精简版独立出来的 productivity tool。代码仓库：[TaotaoZXM/Task](https://github.com/TaotaoZXM/Task)（私有）。完整生活陪伴产品在 [BOAT](https://github.com/TaotaoZXM/BOAT) 独立维护。

## 当前实现与后续方向

当前导航为 **Overview / Manage / Today**，AI 对话入口独立。Overview 为默认首页。Expense 页面已移除（历史兼容接口及对话收支能力暂留），Wellness、任务复盘与正反馈默认停用，旧表及兼容逻辑保留。没有休息模块。新建任务和完成记录的场景是生活、工作；已经保存的休息场景标签仍显示，不批量改写。专注里的暂停、继续与这个场景无关。

| 页面 | 第一版已实现 |
| --- | --- |
| Overview | 任务、灵感和 Checklist 的关系图 / 分组列表 / Timeline；搜索、类型筛选、已完成任务开关、平移缩放；用户添加 / 删除相关、启发、支持、前置关系；节点详情可进入管理或完成任务 |
| Manage | To-do / Done / Checklist / Ideas；日期分组浏览历史、胶囊属性选择、循环任务及关联任务拆解清单；记住上次使用分类 |
| Today | 按所选日期统计已完成任务、新增灵感、完成 Checklist；日常明细、当日回顾与日记 |

关联由用户确认后保存到账号 state 的 `links` 字段，支持原有本地保存、云端同步及冲突合并。旧 state 没有关联时正常读取，未关联节点不会自动产生连线。归档 / 删除后不展示悬空关联，原关联记录仍保留在 state，后续可按产品需求清理。

地图目前采用按类型分组的第一版布局；桌面三列，手机两列加日常分组。AI 任务拆解已接入：新增任务可先生成阶段草稿，支持递归拆细、合并、删除和反馈重拆；确认后只创建一个父任务，子步骤关联 Checklist，逐步执行并在全部完成后自动进入 Done 与当天战报。每日10项任务限制已取消。需要配置 DEEPSEEK_API_KEY 才能真实调用 AI，未配置时可手动编辑草稿。详细规则见 [任务拆解设计](docs/superpowers/specs/2026-11-11-task-decomposition.md)。自动建议关联、独立脑图布局及更丰富动效尚未实现。Checklist 日常清单在 Overview 反映今天状态，Today 可回看历史日期。历史缺少创建时间的灵感可在 Manage 查看，但不猜测其所属日期。

## 本地运行

要求 Node.js 22 或更新版本。为保留共同历史，应用目录暂沿用 `apps/boat`。

```bash +code
cd /Users/xiaoming/Projects/Task/apps/boat
npm ci
npm run demo
```

打开 [Task 演示](http://127.0.0.1:8896/task/demo)，将自动登录；账号 `admin`，密码 `12345678`。演示数据仅保存在内存，重启后重置，不用于生产。

```bash +code
npm run typecheck
npm test
```

2026-11-10：121 项测试通过，类型检查通过，包含关联格式、并发合并与日期汇总边界验证。浏览器已验证关联保存到后端及重载、节点完成 / 跳转管理、Routine 与 Today 联动、退出登录清空全景、失败重试、320 / 390 / 768 宽度布局。通过这些检查不等于真实模型或云数据库已验收。

## 与 BOAT 的隔离

| 资源 | Task | BOAT |
| --- | --- | --- |
| 本地目录 | `/Users/xiaoming/Projects/Task` | `/Users/xiaoming/Projects/C03-BOAT` |
| 本地演示 | `8896`，`/task/` | `8894`，`/boat/` |
| 生产服务 / 端口 | `task.service` / `3200` | `boat.service` / `3100` |
| 数据库 / 系统用户 | `task` | `boat` |
| 会话 / 设备令牌前缀 | `task_session` / `taskr_` | `boat_session` / `boatr_` |
| PWA 缓存 | `task-v5`，仅清理 `task-` | `boat-v15`，仅清理 `boat-` |
| 浏览器持久状态 | `lighttask-*` | `lightboat-*` |

生产部署使用独立 `DATABASE_URL`、`JWT_SECRET` 和 `DEVICE_TOKEN_SECRET`，环境文件 `/etc/task.env`。部署模板在 `apps/boat/deploy/`；不包含已配置的生产凭据。此轮不迁移、不复制任何线上数据，也没有修改旧网站。

语音保留 Fun-ASR 适配与共享录入代码，但供应商仍待选择、密钥未配置且未做真实服务验收。CosyVoice 播报尚未实现。

## 拆分与维护

功能基线为 `0c935aa`，共同历史分叉点为 `40d7b26`。仓库保留历史，之后独立提交和发布；BOAT 更新不会自动同步到 Task，可按需移植修复。硬件文件留在 BOAT，本仓库没有复制未提交的 `hardware/`。

历史方案、旧产品说明和 legacy 快照用于追溯；当前范围以本 README 为准。详细操作见 [拆分记录](docs/PROJECT-SPLIT.md)。
