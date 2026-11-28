# 服务器接入卡（给所有 AI Agent / 工具）

本文件写给**任何**需要在阿里云服务器上改代码的 agent 或工具，与具体客户端无关
（Cursor、豆包、WorkBuddy、Grok Bot、Claude Code、自建脚本都适用）。

## 一句话

服务器上有一份 canonical 仓库 `/opt/task-dev`；**能执行 shell 的工具**用 SSH 直连它，
**只能开网页的工具**用浏览器 IDE（见文末）。改完必须走 git，不许直接改生产目录。

## 连接信息

| 项目 | 值 |
|---|---|
| SSH 别名 | `task-ecs`（定义在 `~/.ssh/config`） |
| 主机 | `121.41.63.67`（阿里云 ECS，cn-hangzhou，Alibaba Cloud Linux 3） |
| 用户 | `root` |
| 私钥 | `~/.ssh/id_task_ed25519` |
| 开发目录 | `/opt/task-dev`（git clone，默认分支 `main`） |
| 应用子目录 | `/opt/task-dev/apps/boat` |
| 生产目录 | `/opt/task`（**只读，不要手改**） |
| 生产服务 | `systemctl status task`，`127.0.0.1:3200`，路径 `/task/` |

验证连通：

```bash
ssh -o BatchMode=yes task-ecs 'echo ok; node -v; git -C /opt/task-dev log -1 --oneline'
# 期望: ok / v22.23.5 / 最近的提交
```

## 粘贴给其他 AI 的启动指令

新开一个 agent（豆包 / Grok Bot / 任何支持命令执行的工具）时，把下面这段发给它：

```
你可以用 SSH 访问我的开发服务器：`ssh task-ecs`（已在本机 ~/.ssh/config 配好，免密）。
代码在 /opt/task-dev（git 仓库，当前 main），应用在 /opt/task-dev/apps/boat。
工作方式：
1. cd /opt/task-dev/apps/boat && git fetch --all && git switch -c feat/<你的功能名> origin/main
2. 改代码后跑 npm run typecheck 和 npm test（node 是 v22）
3. git add -A && git commit -m "..." && git push -u origin feat/<你的功能名>
禁止修改 /opt/task（生产目录）和 /etc/task.env；禁止自行发布。
发布由人工执行 /root/deploy-task.sh --yes。详细规则见 /opt/task-dev/AGENTS.md。
```

前提只有一个：这个 App 真的能执行 shell 命令。只能聊天的 App 走不通这条路。

## 多个 agent 并行：用 worktree，不要挤在一个目录

三个 agent 同时改同一个 `/opt/task-dev` 会互相覆盖。每个 agent 用独立工作区：

```bash
task-worktree doubao        # 建 /opt/task-dev-wt/doubao，分支 feat/doubao，依赖自动装好
cd /opt/task-dev-wt/doubao/apps/boat
# ...改代码、typecheck、test...
git push -u origin feat/doubao
git -C /opt/task-dev worktree remove /opt/task-dev-wt/doubao   # 用完清理
```

各工作区共享同一个 `.git`，但文件互不干扰；分支各自独立，冲突统一回 GitHub 解决。

## 责任划分

| 环节 | 谁负责 | 说明 |
|---|---|---|
| 改代码、typecheck、test | 每个 agent 自己 | 在各自 worktree 里 |
| 上传到 GitHub | 每个 agent 自己 | `git push` 自己分支，**不要直推 main** |
| 合并到 main | 一个人（默认仓库所有者） | 走 PR，避免互相覆盖 |
| 发布到服务器 | 一个人 | 只跑 `/root/deploy-task.sh --yes` |

原则：**上传可以并行，发布必须串行。**

## 标准工作流

```bash
# 1. 进来
ssh task-ecs
cd /opt/task-dev/apps/boat

# 2. 先同步，再开新分支（不要直接在 main 上堆改动）
git fetch --all && git switch -c feat/xxx origin/main

# 3. 改代码；node 已是 v22（写在 /root/.bashrc 的 PATH 里）
npm run typecheck
npm test

# 4. 提交并推送
git add -A && git commit -m "feat: ..."
git push -u origin feat/xxx

# 5. 上线（只允许用脚本，禁止手工 rsync）
/root/deploy-task.sh --yes
```

## 硬性规则

1. **不要**修改 `/opt/task`、`/opt/task-src`、`/etc/task.env`。
2. **不要**绕过测试直接发布；`deploy-task.sh` 会强制 typecheck + 全量测试。
3. **不要**在服务器上存密钥、token 或任何密码；`/etc/task.env` 已有配置。
4. 多人/多 agent 共用时，**每个 agent 用自己的分支**，冲突回 GitHub 解决。
5. 发布前确认 `git status` 干净，否则脚本会拒绝。
6. 数据库结构变更（`server/src/db/migrations/`）要单独确认：落后版本的库不会自动回滚。

## 只能开网页的工具

如果某个 agent 无法执行 shell、只能打开浏览器，可选用 **code-server**
（浏览器版 VS Code，装在 `/opt/code-server`，只监听 `127.0.0.1:8080`，
通过 SSH 隧道或 Nginx + Basic Auth 访问）。需要时再启用，不要直接暴露公网。

## 故障排查

| 现象 | 处理 |
|---|---|
| `Permission denied (publickey)` | 本机私钥不对；确认 `~/.ssh/config` 的 `IdentityFile` |
| `Host key verification failed` | `ssh-keyscan 121.41.63.67 >> ~/.ssh/known_hosts` |
| `npm: command not found` | 用 `bash -lc` 登录 shell，或显式 `/opt/task-runtime/node_modules/node/bin/node` |
| `Author identity unknown` | `git config user.name/user.email` 已在 root 全局配置好 |
| 端口 3200 不通 | `systemctl status task`；看 `journalctl -u task -n 50` |
