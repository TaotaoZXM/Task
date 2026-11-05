# legacy/ — 归档快照（不是应用，不参与运行）

本目录存放两个历史应用的代码快照，**内容一行未改**（用 `git mv` 移入，提交历史保留）。它们不是 BOAT 运行时的一部分：

- 不参与 `apps/boat` 的 `npm ci` / `npm start` / `npm test` / `tsc`（`tsconfig.json` 的 `include` 与 `test` 脚本都限定在 `server/` 内）
- 不被 `server/src/index.ts` 挂载路由，也不在 `web/` 静态托管范围内；`index.ts` 的 `blockedPrefixes` 与 Nginx 的 deny 名单都已加入 `legacy`
- 不被 `sw.js` 预缓存
- 不部署到 `/opt/boat`；部署时应排除本目录

| 目录 | 原路径 | 用途 |
|---|---|---|
| `qingzhou/` | `apps/qingzhou/` | 功能参考与回归对照。**qingzhou 本身是独立应用**，有自己的仓库、部署、MySQL 库与线上服务，不因本快照存在而改变 |
| `fitness-helper/` | `apps/fitness-helper/` | Wellness 逻辑来源与回归基线；未上线 |

## BOAT 与 qingzhou 的关系

BOAT 是在 qingzhou 之外**重新开发**的新应用：qingzhou 的部分功能被移植进来，但两者的代码、部署、数据库、域名、进程完全独立。

- **BOAT 部署**：`/opt/boat`、用户 `boat`、`boat.service`、`/etc/boat.env`、PostgreSQL 库 `boat`、端口 `3100`（见 `apps/boat/deploy/README.md`）
- **qingzhou 部署**：`/opt/qingzhou`、用户 `qingzhou`、`qingzhou.service`、`/etc/qingzhou.env`、MySQL 库 `qingzhou`、端口 `3000`——**本仓库的任何操作都不会改动它**

因此本目录**不是 BOAT 的回滚基线**：BOAT 的回滚是回到上一版 BOAT 代码。这里的 qingzhou 快照只用于对照行为、复用已验证的细节。

## 为什么放在 apps/boat 里面

仓库层面只保留一个应用 `apps/boat/`。方案 §5 的运行时目录 `server/`、`web/` 严格未动，归档单独成一层，避免与新代码混淆。

## 何时删除

方案 §11.7：fitness-helper 的 `Dockerfile`、`docker-compose.yml`、`install-ecs.sh`、`c02-fitness-helper.service`、`Caddyfile.snippet` 合并后不再使用，保留一个版本周期后删除。BOAT 上线稳定、不再需要行为对照后，可整体删除本目录——与 qingzhou 的线上服务无关。

## 注意

归档内各应用自己的 README 仍写着 `apps/qingzhou`、`apps/fitness-helper` 等旧路径，那是历史快照的一部分，**故意不改写**，以保证回归基线可信；实际路径以本文件与仓库根 README 为准。
