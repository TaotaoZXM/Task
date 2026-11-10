# Task 独立部署手册

Task 已从 BOAT 独立拆仓。应用目录仍为仓库中的 `apps/boat`；生产源目录 `/opt/task-src`，运行目录 `/opt/task`，服务 `task.service`，环境文件 `/etc/task.env`，数据库 `task`，端口 `3200`，路径 `/task/`。本地演示默认端口为 `8896`。下文配置路径均以这些隔离后的参数为准。此轮只准备配置，没有发布到公网，也没有迁移 BOAT 数据。

Task 是一个**独立应用**：它把 qingzhou 的部分功能重新实现了一遍，但部署、数据库、
配置、进程、会话全部自成一套。**qingzhou 仍是独立应用，本文的任何步骤都不修改它的
代码、数据或进程。**

Task 的访问地址是 **https://www.myqingzhou.com/task/**。它与 qingzhou 共用同一个
主机名和证书（qingzhou 占 `/taskmanager/` 与 `/api/`），所以 Task 以**子路径**方式
挂载，不单独申请域名证书。

## 0. 与 qingzhou 的隔离清单

| 资源 | qingzhou（不动） | Task（本手册） |
|---|---|---|
| 代码目录 | `/opt/qingzhou` | `/opt/task`（源码在 `/opt/task-src`） |
| 系统用户 | `qingzhou` | `task` |
| systemd 服务 | `qingzhou.service` | `task.service`（另有 `task-nightly.timer`） |
| 环境变量 | `/etc/qingzhou.env` | `/etc/task.env` |
| 数据库 | MySQL `qingzhou` | PostgreSQL `task`（独立实例/库，迁移脚本在 Task 启动时执行） |
| 监听端口 | `127.0.0.1:3000` | `127.0.0.1:3200`（`PORT`） |
| 访问路径 | `/taskmanager/`、`/api/` | `/task/`、`/task/api/`（`BASE_PATH=/task`） |
| Nginx 配置 | `/etc/nginx/conf.d/qingzhou.conf` | `/etc/nginx/snippets/task.conf`（被前者 include 一行） |
| 域名 / 证书 | `myqingzhou.com`、`www.myqingzhou.com` | **同一个**，Task 不单独签发证书 |
| 会话 Cookie | `qingzhou_session` | `task_session`，`Path=/task`，互不可见 |
| PWA 缓存 | `qingzhou-*` | `task-*`，只清理自己的桶 |
| 数据目录 | `/opt/qingzhou/data` | `/opt/task/data` |

两者在同一台 ECS 上共存：端口、目录、用户、数据库、服务名、URL 前缀、Cookie、
缓存桶全部不同，互不影响。

## 1. 服务器准备

```bash +code
# 1) 系统用户（与 qingzhou 的 qingzhou 用户完全分开）
sudo useradd --system --home /opt/task --shell /usr/sbin/nologin task || true

# 2) 源码目录（不对外，Nginx 不会指向这里）
sudo mkdir -p /opt/task-src
sudo chown "$USER":"$USER" /opt/task-src
git clone <Task 仓库地址> /opt/task-src

# 3) 运行时目录
sudo mkdir -p /opt/task /opt/task/data
sudo chown task:task /opt/task /opt/task/data
```

Node ≥ 22（以 `package.json` 为准）；`tsx` 是生产依赖，`npm ci --omit=dev` 会装上。

Wellness 默认停用，部署时使用 `WELLNESS_ENABLED=0` 或不设置。恢复时设为 `1` 并重启 `task`，浏览器联网刷新后恢复入口；历史表和记录无需重建。具体操作与验证见 [模块生命周期与恢复记录](../../../docs/MODULE-LIFECYCLE.md)。

## 2. 部署代码

**只同步 `apps/boat/`，排除 `legacy/` 与 `node_modules`**（`legacy/` 是历史快照，不参与运行）：

```bash +code
sudo rsync -a --delete --exclude legacy --exclude node_modules \
  /opt/task-src/apps/boat/ /opt/task/
sudo -u task npm ci --prefix /opt/task --omit=dev
```

`/opt/task/` 的结构：

```bash +code
/opt/task/
  server/     后端（src/ scripts/ test/）
  web/        前端（index.html + js/ + css/ + sw.js）—— 由 Node 提供，不交给 Nginx
  deploy/     .env.example、task.service、nginx-task.conf、install-nginx.sh、nightly
  package.json
```

> `index.html` 不能由 Nginx 直接读盘返回：服务端每次请求都会注入
> `<base href="/task/">` 与 `window.BT_BASE`。因此生产环境必须 `SERVE_STATIC=1`，
> 让 Nginx 把 `/task/` 整个前缀反代给 Node（见第 6 节）。

## 3. 数据库（Task 自己的 PostgreSQL）

用阿里云 RDS PostgreSQL 或自建实例，**单独建库建号**，不要复用 qingzhou 的 MySQL：

```sql +code
CREATE DATABASE task;
CREATE USER task WITH PASSWORD '<强密码>';
GRANT ALL PRIVILEGES ON DATABASE task TO task;
```

连接串写进 `/etc/task.env` 的 `DATABASE_URL`。迁移在服务启动时自动执行
（`001_init.sql`；`002_memory.sql` 需要 `ltree`，见第 4 节 `MIGRATE_MAX`）。

## 4. 环境变量

```bash +code
sudo cp /opt/task/deploy/.env.example /etc/task.env
sudo chmod 600 /etc/task.env
sudoedit /etc/task.env
```

必改项：

| 变量 | 说明 |
|---|---|
| `BASE_PATH` | **`/task`**。所有路由、静态资源、Cookie Path、邮件链接都挂在这个前缀下 |
| `SERVE_STATIC` | **`1`**。`index.html` 需要在返回前注入 `<base>`，必须由 Node 提供 |
| `DATABASE_URL` | Task 自己的 PG 连接串（库名 `task`） |
| `JWT_SECRET` | **新生成**：`openssl rand -hex 32`。不要抄 qingzhou 的，两个应用不共享会话 |
| `DEVICE_TOKEN_SECRET` | 另一条随机串，用于设备令牌哈希 |
| `APP_PUBLIC_URL` | `https://www.myqingzhou.com`（origin 即可，前缀由 `BASE_PATH` 补） |
| `PORT` | 默认 `3200`，与 qingzhou 的 3000 错开 |
| `DATA_DIR` | `/opt/task/data` |
| `DEEPSEEK_API_KEY` | 没有也能跑：意图走规则、回复走模板 |

`002_memory.sql` 依赖 `ltree` 扩展：

```sql +code
SELECT * FROM pg_available_extensions WHERE name = 'ltree';
```

确认可用后再把 `MIGRATE_MAX` 改成 `002`；默认停在 `001`，不会因此起不来。

## 5. systemd

```bash +code
sudo cp /opt/task/deploy/task.service /etc/systemd/system/task.service
sudo systemctl daemon-reload
sudo systemctl enable --now task
sudo systemctl status task --no-pager

# 可选：夜间日摘要/记忆重建
sudo cp /opt/task/deploy/task-nightly.service /opt/task/deploy/task-nightly.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now task-nightly.timer
```

本机自检（注意带前缀，后端按 `BASE_PATH` 挂载）：

```bash +code
curl -sS http://127.0.0.1:3200/task/api/health
```

## 6. Nginx（子路径，复用 qingzhou 的 server block）

Task 与 qingzhou 同域名，**不能再声明一个 `listen 443 + server_name
www.myqingzhou.com` 的 server block**（nginx 会因重复 server_name 告警并以先加载的
为准）。正确做法是把 Task 的 location 片段 include 进 qingzhou 已有的 HTTPS block：

```bash +code
# 1) 安装片段（只写 /etc/nginx/snippets/task.conf，不碰 qingzhou 的配置）
sudo bash /opt/task/deploy/install-nginx.sh
```

脚本会打印一行提示，例如：

```bash +code
在 /etc/nginx/conf.d/qingzhou.conf 的 HTTPS server block 里，location / { 之前加入：

    include /etc/nginx/snippets/task.conf;
```

```bash +code
# 2) 手动加这一行（只此一行），然后校验并重载
sudo nginx -t && sudo systemctl reload nginx
```

片段内容（`deploy/nginx-task.conf`）只有两个块：

| 位置 | 作用 |
|---|---|
| `location = /task` | 301 到 `/task/`，保留 query，让相对资源与 SW scope 对齐 |
| `location ^~ /task/` | `proxy_pass http://127.0.0.1:3200`，**保留原 URI**，由 Node 按 `BASE_PATH` 处理 |

`^~` 是必需的：qingzhou 里有一条正则 location（`/server|deploy|legacy|...` → deny），
正则优先级高于普通前缀匹配，不加 `^~` 会绕开 Task 的代理规则。

证书、DNS、80 端口 ACME 全部沿用 `myqingzhou.com` 现有的那套，Task 不需要
`certbot`，也不要重复签发同域名证书。

## 7. 升级

```bash +code
cd /opt/task-src
sudo -u "$USER" git pull
sudo rsync -a --delete --exclude legacy --exclude node_modules \
  /opt/task-src/apps/boat/ /opt/task/
sudo -u task npm ci --prefix /opt/task --omit=dev
sudo systemctl restart task
```

前端有改动时确认 `web/sw.js` 的缓存名（当前 `task-v13`）已递增；只改前端也可以
直接 `rsync` 后重载，不需要动数据库。

## 8. 冒烟检查

1. `curl -sS https://www.myqingzhou.com/task/api/health` 返回 200，且 `service` 为 `task`；
2. `curl -sSI https://www.myqingzhou.com/task` 返回 301 到 `/task/`；
3. 打开 `/task/` 查看源码里有 `<base href="/task/">`，页面资源全部是 `/task/...`；
4. 注册 → 收信 → 登录（邮件通道没配时可先用管理员账号），
   DevTools → Application → Cookies 里只有 `task_session`，Path 为 `/task`；
5. 引导四步 → 对话发「我醒了」→ 记录页四卡有数据；
6. 记账：记一笔支出与一笔收入，流水与分类都对；
7. Task 宫格四个子页可切换，Today 显示 Cal；
8. 设置里导出数据，确认 JSON 里含 `expenses`（含 `kind`）；
9. 回到 qingzhou 的 `/taskmanager/`，确认它仍处于登录状态——两边会话互不干扰。

## 9. 回滚

回滚只针对 Task 自己：保留上一版 `/opt/task` 备份或上一版 git tag，`rsync` 回去后
`systemctl restart task`。**不涉及 qingzhou**——它一直在自己的目录、自己的库上运行。

## 10. 可选：从 qingzhou 导一次历史数据

如果希望 Task 带上 qingzhou 的历史任务/记账数据，可以跑一次性导入（只读访问
qingzhou 的 MySQL，写入 Task 的 PostgreSQL）：

```bash +code
sudo -u task env MYSQL_DATABASE_URL='mysql://<只读账号>:<密码>@<host>:3306/qingzhou' \
  npm run migrate:mysql --prefix /opt/task
```

- 这是**一次性**动作，导入完成后可以删掉 `MYSQL_DATABASE_URL`，Task 运行时不再依赖它；
- 不给 qingzhou 建任何写入权限，也不会改它的数据；
- 若希望 Task 从空库开始，跳过本节即可。
