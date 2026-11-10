# Task

Task 是从 BOAT 精简版独立出来的 productivity tool。代码仓库：[TaotaoZXM/Task](https://github.com/TaotaoZXM/Task)（私有）。完整生活陪伴产品在 [BOAT](https://github.com/TaotaoZXM/BOAT) 独立维护。

## 当前实现与后续方向

目前可用：To-do、Done、Ideas、Routines、Today，以及文字对话、账号、导出、日记与专注功能。当前导航仍为 To-do / Done / Idea / Routine / Today；Expense 页面已移除（历史兼容接口及对话收支能力暂留），Wellness、任务复盘与正反馈默认停用，旧表、部分共用代码及兼容逻辑保留。

用户已讨论的目标为 **Overview / Manage / Today**：Overview 展示任务、灵感和日常关系，Manage 管理三类内容，Today 汇总一天。关系图、三栏导航和 AI 任务拆解**尚未实现**，在本仓库后续开发。本次仅完成仓库分离和运行身份隔离。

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

2026-11-10：117 项测试通过，类型检查通过。包括保留健康模块的停用边界和恢复兼容测试；通过单测不等于真实模型或云数据库已经验收。

## 与 BOAT 的隔离

| 资源 | Task | BOAT |
| --- | --- | --- |
| 本地目录 | `/Users/xiaoming/Projects/Task` | `/Users/xiaoming/Projects/C03-BOAT` |
| 本地演示 | `8896`，`/task/` | `8894`，`/boat/` |
| 生产服务 / 端口 | `task.service` / `3200` | `boat.service` / `3100` |
| 数据库 / 系统用户 | `task` | `boat` |
| 会话 / 设备令牌前缀 | `task_session` / `taskr_` | `boat_session` / `boatr_` |
| PWA 缓存 | `task-v1`，仅清理 `task-` | `boat-v15`，仅清理 `boat-` |
| 浏览器持久状态 | `lighttask-*` | `lightboat-*` |

生产部署使用独立 `DATABASE_URL`、`JWT_SECRET` 和 `DEVICE_TOKEN_SECRET`，环境文件 `/etc/task.env`。部署模板在 `apps/boat/deploy/`；不包含已配置的生产凭据。此轮不迁移、不复制任何线上数据，也没有修改旧网站。

语音保留 Fun-ASR 适配与共享录入代码，但供应商仍待选择、密钥未配置且未做真实服务验收。CosyVoice 播报尚未实现。

## 拆分与维护

功能基线为 `0c935aa`，共同历史分叉点为 `40d7b26`。仓库保留历史，之后独立提交和发布；BOAT 更新不会自动同步到 Task，可按需移植修复。硬件文件留在 BOAT，本仓库没有复制未提交的 `hardware/`。

历史方案、旧产品说明和 legacy 快照用于追溯；当前范围以本 README 为准。详细操作见 [拆分记录](docs/PROJECT-SPLIT.md)。
