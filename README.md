# C03 BOAT

C03 BOAT 把轻舟和健康（Wellness，目录仍为健身助手）放在同一个仓库里。健康模块按 A10 v1.0 收成记录：饮食、运动、喝水、睡眠时长。专业咨询、冥想和助眠音频已关闭。生理数据只留空接口。

原先的仓库已经冻结。之后的改动只在这个仓库里进行。

| 应用 | 目录 |
|---|---|
| 轻舟 | `apps/qingzhou/` |
| 健康 Wellness | `apps/fitness-helper/` |

来源、提交和打包方式记在 [`docs/MERGE.md`](docs/MERGE.md)。

## 轻舟

收录自 GitHub [TaotaoZXM/qingzhou](https://github.com/TaotaoZXM/qingzhou) 的分支 `cursor/self-hosted-backend-4203`，提交 `af3b0193f6664c7964939c92903fd283d862a7a5`。应用自己的说明在 [`apps/qingzhou/README.md`](apps/qingzhou/README.md)，部署在 [`apps/qingzhou/deploy/README.md`](apps/qingzhou/deploy/README.md)。

本地需要一套 MySQL，并在 `apps/qingzhou/server/.env` 写好连接信息。变量说明见 [`apps/qingzhou/deploy/.env.example`](apps/qingzhou/deploy/.env.example)。Node.js 18 或更高。`SERVE_STATIC` 留空或设为 `1`，`HOST` 使用 `127.0.0.1` 时，API 同时提供页面。

```bash
cd apps/qingzhou/server
npm install
npm start
```

然后访问 <http://127.0.0.1:3000/>。同一进程也提供 <http://127.0.0.1:3000/taskmanager/>。

只看静态页面、不连接数据库时：

```bash
cd apps/qingzhou
python3 -m http.server 8765
```

这时没有 `/api`，账户登录不可用，数据只留在本机。

## 健康 Wellness

来自 C02 现场目录，与提交 `1a6377f` 对齐，再按 A10 v1.0 改成记录向。目录名仍是 `apps/fitness-helper`。说明在 [`apps/fitness-helper/README.md`](apps/fitness-helper/README.md)。

需要 Node.js 22 或更高。先复制环境文件，再启动开发进程：

```bash
cd apps/fitness-helper
cp .env.example .env
npm install
npm run dev
```

- 网页：<http://127.0.0.1:3921>
- 接口：<http://127.0.0.1:3920>

`npm run dev` 会同时启动接口和 Vite。Vite 把 `/api` 和 `/v1` 转到 3920。

正式单进程：

```bash
cd apps/fitness-helper
npm run build
npm start
```

这时网页和接口都在 `PORT`（默认 3920）。

Docker（只用本应用自己的卷 `c02-data`）：

```bash
cd apps/fitness-helper
SECRET=换一串长随机字符串 DEEPSEEK_API_KEY=你的密钥 docker compose up --build
```
