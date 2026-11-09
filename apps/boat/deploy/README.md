# BOAT 独立部署手册

BOAT 是一个**独立应用**：它把 qingzhou 的部分功能重新实现了一遍，但部署、数据库、
配置、进程、会话全部自成一套。**qingzhou 仍是独立应用，本文的任何步骤都不修改它的
代码、数据或进程。**

BOAT 的访问地址是 **https://www.myqingzhou.com/boat/**。它与 qingzhou 共用同一个
主机名和证书（qingzhou 占 `/taskmanager/` 与 `/api/`），所以 BOAT 以**子路径**方式
挂载，不单独申请域名证书。

## 0. 与 qingzhou 的隔离清单

| 资源 | qingzhou（不动） | BOAT（本手册） |
|---|---|---|
| 代码目录 | `/opt/qingzhou` | `/opt/boat`（源码在 `/opt/boat-src`） |
| 系统用户 | `qingzhou` | `boat` |
| systemd 服务 | `qingzhou.service` | `boat.service`（另有 `boat-nightly.timer`） |
| 环境变量 | `/etc/qingzhou.env` | `/etc/boat.env` |
| 数据库 | MySQL `qingzhou` | PostgreSQL `boat`（独立实例/库，迁移脚本在 BOAT 启动时执行） |
| 监听端口 | `127.0.0.1:3000` | `127.0.0.1:3100`（`PORT`） |
| 访问路径 | `/taskmanager/`、`/api/` | `/boat/`、`/boat/api/`（`BASE_PATH=/boat`） |
| Nginx 配置 | `/etc/nginx/conf.d/qingzhou.conf` | `/etc/nginx/snippets/boat.conf`（被前者 include 一行） |
| 域名 / 证书 | `myqingzhou.com`、`www.myqingzhou.com` | **同一个**，BOAT 不单独签发证书 |
| 会话 Cookie | `qingzhou_session` | `boat_session`，`Path=/boat`，互不可见 |
| PWA 缓存 | `qingzhou-*` | `boat-*`，只清理自己的桶 |
| 数据目录 | `/opt/qingzhou/data` | `/opt/boat/data` |

两者在同一台 ECS 上共存：端口、目录、用户、数据库、服务名、URL 前缀、Cookie、
缓存桶全部不同，互不影响。

## 1. 服务器准备

```bash +code
# 1) 系统用户（与 qingzhou 的 qingzhou 用户完全分开）
sudo useradd --system --home /opt/boat --shell /usr/sbin/nologin boat || true

# 2) 源码目录（不对外，Nginx 不会指向这里）
sudo mkdir -p /opt/boat-src
sudo chown "$USER":"$USER" /opt/boat-src
git clone <BOAT 仓库地址> /opt/boat-src

# 3) 运行时目录
sudo mkdir -p /opt/boat /opt/boat/data
sudo chown boat:boat /opt/boat /opt/boat/data
```

Node ≥ 22（以 `package.json` 为准）；`tsx` 是生产依赖，`npm ci --omit=dev` 会装上。

Wellness 默认停用，部署时使用 `WELLNESS_ENABLED=0` 或不设置。恢复时设为 `1` 并重启 `boat`，浏览器联网刷新后恢复入口；历史表和记录无需重建。具体操作与验证见 [模块生命周期与恢复记录](../../../docs/MODULE-LIFECYCLE.md)。

## 2. 部署代码

**只同步 `apps/boat/`，排除 `legacy/` 与 `node_modules`**（`legacy/` 是历史快照，不参与运行）：

```bash +code
sudo rsync -a --delete --exclude legacy --exclude node_modules \
  /opt/boat-src/apps/boat/ /opt/boat/
sudo -u boat npm ci --prefix /opt/boat --omit=dev
```

`/opt/boat/` 的结构：

```bash +code
/opt/boat/
  server/     后端（src/ scripts/ test/）
  web/        前端（index.html + js/ + css/ + sw.js）—— 由 Node 提供，不交给 Nginx
  deploy/     .env.example、boat.service、nginx-boat.conf、install-nginx.sh、nightly
  package.json
```

> `index.html` 不能由 Nginx 直接读盘返回：服务端每次请求都会注入
> `<base href="/boat/">` 与 `window.BT_BASE`。因此生产环境必须 `SERVE_STATIC=1`，
> 让 Nginx 把 `/boat/` 整个前缀反代给 Node（见第 6 节）。

## 3. 数据库（BOAT 自己的 PostgreSQL）

用阿里云 RDS PostgreSQL 或自建实例，**单独建库建号**，不要复用 qingzhou 的 MySQL：

```sql +code
CREATE DATABASE boat;
CREATE USER boat WITH PASSWORD '<强密码>';
GRANT ALL PRIVILEGES ON DATABASE boat TO boat;
```

连接串写进 `/etc/boat.env` 的 `DATABASE_URL`。迁移在服务启动时自动执行
（`001_init.sql`；`002_memory.sql` 需要 `ltree`，见第 4 节 `MIGRATE_MAX`）。

## 4. 环境变量

```bash +code
sudo cp /opt/boat/deploy/.env.example /etc/boat.env
sudo chmod 600 /etc/boat.env
sudoedit /etc/boat.env
```

必改项：

| 变量 | 说明 |
|---|---|
| `BASE_PATH` | **`/boat`**。所有路由、静态资源、Cookie Path、邮件链接都挂在这个前缀下 |
| `SERVE_STATIC` | **`1`**。`index.html` 需要在返回前注入 `<base>`，必须由 Node 提供 |
| `DATABASE_URL` | BOAT 自己的 PG 连接串（库名 `boat`） |
| `JWT_SECRET` | **新生成**：`openssl rand -hex 32`。不要抄 qingzhou 的，两个应用不共享会话 |
| `DEVICE_TOKEN_SECRET` | 另一条随机串，用于设备令牌哈希 |
| `APP_PUBLIC_URL` | `https://www.myqingzhou.com`（origin 即可，前缀由 `BASE_PATH` 补） |
| `PORT` | 默认 `3100`，与 qingzhou 的 3000 错开 |
| `DATA_DIR` | `/opt/boat/data` |
| `DEEPSEEK_API_KEY` | 没有也能跑：意图走规则、回复走模板 |

`002_memory.sql` 依赖 `ltree` 扩展：

```sql +code
SELECT * FROM pg_available_extensions WHERE name = 'ltree';
```

确认可用后再把 `MIGRATE_MAX` 改成 `002`；默认停在 `001`，不会因此起不来。

## 5. systemd

```bash +code
sudo cp /opt/boat/deploy/boat.service /etc/systemd/system/boat.service
sudo systemctl daemon-reload
sudo systemctl enable --now boat
sudo systemctl status boat --no-pager

# 可选：夜间日摘要/记忆重建
sudo cp /opt/boat/deploy/boat-nightly.service /opt/boat/deploy/boat-nightly.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now boat-nightly.timer
```

本机自检（注意带前缀，后端按 `BASE_PATH` 挂载）：

```bash +code
curl -sS http://127.0.0.1:3100/boat/api/health
```

## 6. Nginx（子路径，复用 qingzhou 的 server block）

BOAT 与 qingzhou 同域名，**不能再声明一个 `listen 443 + server_name
www.myqingzhou.com` 的 server block**（nginx 会因重复 server_name 告警并以先加载的
为准）。正确做法是把 BOAT 的 location 片段 include 进 qingzhou 已有的 HTTPS block：

```bash +code
# 1) 安装片段（只写 /etc/nginx/snippets/boat.conf，不碰 qingzhou 的配置）
sudo bash /opt/boat/deploy/install-nginx.sh
```

脚本会打印一行提示，例如：

```bash +code
在 /etc/nginx/conf.d/qingzhou.conf 的 HTTPS server block 里，location / { 之前加入：

    include /etc/nginx/snippets/boat.conf;
```

```bash +code
# 2) 手动加这一行（只此一行），然后校验并重载
sudo nginx -t && sudo systemctl reload nginx
```

片段内容（`deploy/nginx-boat.conf`）只有两个块：

| 位置 | 作用 |
|---|---|
| `location = /boat` | 301 到 `/boat/`，保留 query，让相对资源与 SW scope 对齐 |
| `location ^~ /boat/` | `proxy_pass http://127.0.0.1:3100`，**保留原 URI**，由 Node 按 `BASE_PATH` 处理 |

`^~` 是必需的：qingzhou 里有一条正则 location（`/server|deploy|legacy|...` → deny），
正则优先级高于普通前缀匹配，不加 `^~` 会绕开 BOAT 的代理规则。

证书、DNS、80 端口 ACME 全部沿用 `myqingzhou.com` 现有的那套，BOAT 不需要
`certbot`，也不要重复签发同域名证书。

## 7. 升级

```bash +code
cd /opt/boat-src
sudo -u "$USER" git pull
sudo rsync -a --delete --exclude legacy --exclude node_modules \
  /opt/boat-src/apps/boat/ /opt/boat/
sudo -u boat npm ci --prefix /opt/boat --omit=dev
sudo systemctl restart boat
```

前端有改动时确认 `web/sw.js` 的缓存名（当前 `boat-v13`）已递增；只改前端也可以
直接 `rsync` 后重载，不需要动数据库。

## 8. 冒烟检查

1. `curl -sS https://www.myqingzhou.com/boat/api/health` 返回 200，且 `service` 为 `boat`；
2. `curl -sSI https://www.myqingzhou.com/boat` 返回 301 到 `/boat/`；
3. 打开 `/boat/` 查看源码里有 `<base href="/boat/">`，页面资源全部是 `/boat/...`；
4. 注册 → 收信 → 登录（邮件通道没配时可先用管理员账号），
   DevTools → Application → Cookies 里只有 `boat_session`，Path 为 `/boat`；
5. 引导四步 → 对话发「我醒了」→ 记录页四卡有数据；
6. 记账：记一笔支出与一笔收入，流水与分类都对；
7. Task 宫格四个子页可切换，Today 显示 Cal；
8. 设置里导出数据，确认 JSON 里含 `expenses`（含 `kind`）；
9. 回到 qingzhou 的 `/taskmanager/`，确认它仍处于登录状态——两边会话互不干扰。

## 9. 回滚

回滚只针对 BOAT 自己：保留上一版 `/opt/boat` 备份或上一版 git tag，`rsync` 回去后
`systemctl restart boat`。**不涉及 qingzhou**——它一直在自己的目录、自己的库上运行。

## 10. 可选：从 qingzhou 导一次历史数据

如果希望 BOAT 带上 qingzhou 的历史任务/记账数据，可以跑一次性导入（只读访问
qingzhou 的 MySQL，写入 BOAT 的 PostgreSQL）：

```bash +code
sudo -u boat env MYSQL_DATABASE_URL='mysql://<只读账号>:<密码>@<host>:3306/qingzhou' \
  npm run migrate:mysql --prefix /opt/boat
```

- 这是**一次性**动作，导入完成后可以删掉 `MYSQL_DATABASE_URL`，BOAT 运行时不再依赖它；
- 不给 qingzhou 建任何写入权限，也不会改它的数据；
- 若希望 BOAT 从空库开始，跳过本节即可。
