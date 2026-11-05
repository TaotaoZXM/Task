# 合并记录

这次只把已有代码原样放进 C03-BOAT。没有改功能，没有改写各应用里的说明，也没有改动旧远程仓库。

> **路径更新（2026-11-04）**：合仓完成后，两个应用已用 `git mv` 原样移入 `apps/boat/legacy/`，仓库里现在只有 `apps/boat/` 一个应用，见 [`apps/boat/legacy/README.md`](../apps/boat/legacy/README.md)。下表「放入位置」记录的是当时的路径，属历史事实，不再代表当前目录结构。

## 轻舟

| 项 | 值 |
|---|---|
| 远程 | https://github.com/TaotaoZXM/qingzhou |
| 分支 | `cursor/self-hosted-backend-4203` |
| 提交 | `af3b0193f6664c7964939c92903fd283d862a7a5` |
| 说明 | Align Cal title with To-do; low energy never pushes hard (#23) |
| 作者 | TaotaoZXM \<deepyinke@gmail.com\> |
| 时间 | 2026-10-25 22:14:39 +0800 |
| 放入位置 | `apps/qingzhou/` |

这是生产线分支。2026-11-03 抓取时，默认分支 `main` 指向 `e4344d2d21c10e8abd88e8ae423d06a98fe5fa9b`，本仓库没有收录那一提交。

放入的是该提交里 git 跟踪的 38 个文件，用 `git archive` 导出，不含 `.git`。与源提交逐文件比对一致。

## 健身助手

| 项 | 值 |
|---|---|
| 来源 | C02 现场目录，上传包 `c02-fitness-helper-src_bb34.tgz`（包内顶层目录 `c02-fitness-helper/`） |
| 对齐提交 | `1a6377f` |
| 公开 git 地址 | 无 |
| 放入位置 | `apps/fitness-helper/` |

解包时去掉外层目录，使 `package.json` 位于 `apps/fitness-helper/package.json`。包内文件按原样解出，没有改内容。本仓库没有健身助手的公开 git 地址，因此这里不能把包和 `1a6377f` 再做一次远程比对；对齐关系按 C02 现场树的给定说明记录。

## 本仓库另加的文件

- `README.md`：单仓库说明，以及两个应用在新目录下的运行方式
- `docs/MERGE.md`：本记录
- `.gitignore`：`node_modules`、`dist`、`.env`、sqlite、系统杂项

各应用自带的代码、README 和 `.gitignore` 保持原样。
