# 健康 Wellness

手机优先的健康记录网页，目录仍是 `apps/fitness-helper`。记下饮食热量、运动、喝水和睡眠时长（含入睡、起床）。不做减脂、皮质醇、补剂等专业咨询。没有冥想、呼吸训练或助眠音乐。医疗问题仍拒答。心率、血氧、压力只留空接口，不进建议。

外加一条给以后机器人用的 HTTP 对话接口。

本地是一个 Node 进程。开发时网页和接口分开端口；正式运行时同一个进程同时提供网页和接口。数据在 SQLite，目录由 `DATA_DIR` 决定。

## 环境变量

复制 `.env.example` 为 `.env`。

| 变量 | 作用 |
|---|---|
| `DEEPSEEK_API_KEY` | 只放在服务器。开放问答和表外食物估算会用到。留空时，规则、查表和固定回答仍然可用。 |
| `SECRET` | 会话和机器人令牌的哈希密钥。生产环境必填。 |
| `PORT` | 接口端口，默认 `3920`。 |
| `DATA_DIR` | SQLite 和扩展表目录，默认 `./data`。库文件是 `$DATA_DIR/c02.sqlite`。 |
| `DEEPSEEK_MODEL` | 默认 `deepseek-flash`。 |
| `DEEPSEEK_BASE_URL` | 默认 `https://api.deepseek.com`。 |
| `COOKIE_SECURE` | 设为 `1` 时会话 Cookie 带 `Secure`。 |

密钥不会进前端包。

## 本地运行

需要 Node.js 22 或更新版本。

```bash
npm install
npm run dev
```

- 网页：<http://127.0.0.1:3921>
- 接口：<http://127.0.0.1:3920>

`npm run dev` 会同时启动接口和 Vite。Vite 把 `/api` 和 `/v1` 转到 3920。

正式单进程：

```bash
npm run build
npm start
```

这时网页和接口都在 `PORT`（默认 3920）。

其他命令：

```bash
npm run typecheck
npm run self-test
npm run icons
```

Docker（只使用本应用自己的卷 `c02-data`）：

```bash
SECRET=换一串长随机字符串 DEEPSEEK_API_KEY=你的密钥 docker compose up --build
```

## 数据

首版食物和 55 条资料写在代码里，启动时载入。

- 表 A 中式份量：193 条（目标 120–200）
- 表 B 中文名映射：429 条（目标 300–500），营养素是四舍五入后的 USDA 常用值，`fdc_id` 先留空
- 资料索引：A06 的 55 条，标题、年份、链接和摘要在库里，没有全文

要追加行，把 JSON 放到数据目录，不要改代码：

- `$DATA_DIR/extra/foods.json`：食物数组，字段同 `server/src/catalog.ts` 的 `Food`
- `$DATA_DIR/extra/portions.json`：份量数组，字段同 `Portion`
- `$DATA_DIR/extra/knowledge.json`：资料数组，`id` 不与现有条目冲突才会追加

`data/extra/*.example.json` 是空数组样例，文件名带 `.example` 时不会被加载。

## 行为摘要

- 邮箱加密码，HttpOnly Cookie `c02_session`。没有验证码，没有找回密码。
- 引导不能跳过。性别决定喝水基础目标：女 1500 ml，男 1700 ml，也可以自选。必须明确是否同意云端处理。不问病史和用药。
- 不同意云端时，对话接口返回 403。同意后恢复。手动记喝水、睡眠、运动不送模型。
- 饮食只接受文字，或浏览器自带的中文语音转写。不接受照片。同一句话查表结果稳定，并标「估算」。
- 含糖饮料同时记水量和热量。酒只记热量。
- 运动没写消耗时按 `MET × 公斤 × 小时`。第一次会问体重，跳过则按 58 公斤并标估算。
- 运动后可以按「每 30 分钟建议 +300 ml」上调喝水目标，界面写「建议，可改」，不会自动改。
- 用量按账号、北京时间自然月、DeepSeek 官方人民币价累计。¥40 提醒「本月额度已用八成」，¥50 起对话回复「本月额度已用完，对话已暂停」。紧急医疗拒答不受这个限制。
- 设置页可导出 JSON（不含密码哈希），删除账号会级联清掉记录、对话和用量。

对话接口说明在 [docs/CHAT_API.md](docs/CHAT_API.md)。自测记录在 [docs/SELF_TEST.md](docs/SELF_TEST.md)。

## 和轻舟一起放在同一台 ECS

这次没有登录 `<your-server-ip>`，也没有改轻舟。以后上机时只使用下面这些 C02 自己的路径和进程：

| 用途 | C02 |
|---|---|
| 程序 | `/opt/c02-fitness-helper` |
| 数据 | `/var/lib/c02-fitness-helper` |
| 环境 | `/etc/c02-fitness-helper.env` |
| 进程 | `systemd` 单元 `c02-fitness-helper.service` |
| 端口 | `3920`（被占用就换 `PORT`，脚本不会结束别的进程） |

安装脚本是 `deploy/install-ecs.sh`。它拒绝路径里出现轻舟字样，也不会去读或改轻舟的目录、配置和进程。反代示例在 `deploy/Caddyfile.snippet`，需要时单独引用，不要写进别人的站点文件。

Docker Compose 的项目名是 `c02-fitness-helper`，卷名是 `c02-data`。不要把轻舟的卷挂进来。
