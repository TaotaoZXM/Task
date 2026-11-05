# C03 BOAT

这个仓库只有一个应用：[`apps/boat/`](apps/boat/README.md)。

BOAT 是一个**独立应用**：它把「轻舟」的任务／记账／生活秩序、Wellness 健康记录等能力重新实现了一遍，运行在同一个 **Express + TypeScript + PostgreSQL** 进程和同一份前端页面里。实现依据为《C03 BOAT 代码优化方案 v4》，产品依据为《A10 PRD v1.0（已确认）》。

> **qingzhou 与 BOAT 是两个独立应用。** qingzhou 有自己的代码、部署（`/opt/qingzhou`、MySQL、`127.0.0.1:3000`）与线上服务；BOAT 有自己的目录 `/opt/boat`、用户 `boat`、PostgreSQL 库 `boat`、端口 `3100`、`boat.service`、会话 Cookie（`boat_session`）和 PWA 缓存桶（`boat-*`）。两者只共用 `www.myqingzhou.com` 一个主机名与证书：BOAT 挂在 **`/boat/`** 下，qingzhou 继续占用 `/taskmanager/` 与 `/api/`。本仓库的任何操作都不影响 qingzhou 的运行。

## 目录结构

```
C03-BOAT/
  README.md                 本文件
  docs/MERGE.md             历史收录记录
  docs/ROADMAP.md           按 PRD 排的开发计划
  docs/UI-INVENTORY.md      界面清单与截图索引
  apps/
    boat/                   ← 唯一应用
      server/               运行时后端（src/ scripts/ test/）
      web/                  运行时前端（无构建：index.html + js/ + css/）
      deploy/               BOAT 部署配置（systemd / Nginx 片段 / 环境变量模板）
      legacy/               历史代码快照，非运行时（见下）
      package.json / tsconfig.json / README.md
```

方案 §5 目标架构的运行时目录 `server/`、`web/` 严格保持原样；`deploy/` 为部署配置；`legacy/` 是额外的一层归档，**不参与构建、启动、测试、PWA 与部署**。

## 快速开始

需要 Node ≥ 22 与一个 PostgreSQL 实例。

```bash
cd apps/boat
npm ci
npm run migrate          # 默认只到 001_init.sql
npm start                # http://127.0.0.1:3100/（本地默认无前缀）
npm run typecheck
npm test                 # 87 项，用假数据层，不需要真实数据库
```

线上地址是 `https://www.myqingzhou.com/boat/`，由 `BASE_PATH=/boat` 控制。想在本机验证子路径行为：

```bash
BASE_PATH=/boat PORT=8878 npm run demo   # http://127.0.0.1:8878/boat/demo
```

环境变量见 [`apps/boat/deploy/.env.example`](apps/boat/deploy/.env.example)，独立部署步骤见 [`apps/boat/deploy/README.md`](apps/boat/deploy/README.md)。

## 归档快照

[`apps/boat/legacy/`](apps/boat/legacy/README.md) 是历史代码快照，内容**一行未改**，用于行为对照与回归参考：

| 归档 | 原路径 | 说明 |
|---|---|---|
| `legacy/qingzhou/` | `apps/qingzhou/` | 轻舟壳（Express + MySQL）。qingzhou 仍是独立应用，有自己的仓库与部署，不以此快照运行 |
| `legacy/fitness-helper/` | `apps/fitness-helper/` | 原 Wellness（Fastify + Vite + SQLite），未上线 |

**归档不是 BOAT 的回滚基线**：BOAT 的回滚是回到上一版 BOAT 代码。按方案 §11.7，fitness-helper 的部署文件保留一个版本周期后删除；BOAT 上线稳定后可整体删除 `legacy/`。归档内文档写的旧路径属历史快照，以本文件为准。

来源、提交与打包方式记在 [`docs/MERGE.md`](docs/MERGE.md)。
