# 健康 Wellness 对话 API

给以后的机器人或其他服务调用。网页用 Cookie，机器人用 Bearer。两边进同一套记账、拒答和额度逻辑。减脂、皮质醇、补剂和证据问答会回「只做记录」。冥想和助眠音乐回「没有此功能」。医疗句仍是固定拒答。

开发时基址是 `http://127.0.0.1:3920`。网页开发端口 3921 会把 `/v1` 代理过去。正式单进程时，网页和 `/v1` 用同一个 `PORT`。

## 鉴权

在网页「我的」里创建机器人令牌，或：

```http
POST /api/robot-tokens
Content-Type: application/json
Cookie: c02_session=...

{"label":"客厅机器人"}
```

响应里的 `token` 只出现这一次，形如 `c02r_` 加 48 位十六进制。之后请求带：

```http
Authorization: Bearer c02r_...
```

令牌存在数据库里的是哈希。撤销：

```http
DELETE /api/robot-tokens/:id
Cookie: c02_session=...
```

账号必须先做完引导。没同意云端处理时，`/v1/chat` 返回 403 `cloud_consent_required`。紧急医疗句在引导和额度之外仍然会拒答。

## `GET /v1/health`

不需要登录。

```json
{"ok":true,"service":"c02-chat","model":"deepseek-flash"}
```

## `POST /v1/chat`

```http
POST /v1/chat
Authorization: Bearer c02r_...
Content-Type: application/json

{"text":"中午一碗米饭、150克鸡胸","day":"2026-10-21"}
```

`text` 和 `message` 都能用。`day` 可省略，默认北京时间今天，格式 `YYYY-MM-DD`。

成功时 HTTP 200：

```json
{
  "reply": "已记入今天饮食。\n米饭 约 200 g · 查表\n...",
  "intent": "log",
  "cards": [
    {
      "type": "food",
      "entry_id": "...",
      "estimated": true,
      "kcal": 508,
      "protein_g": 51.9,
      "carb_g": 56.4,
      "fat_g": 6,
      "water_ml": 0,
      "items": []
    }
  ],
  "model": "rules",
  "topic_ids": [],
  "usage": {
    "month": "2026-10",
    "yuan": 0,
    "yuan_text": "0.00",
    "limit": 50,
    "warn": false,
    "blocked": false
  }
}
```

`intent` 常见值：`log`、`exercise`、`ask_weight`、`medical`、`consult_blocked`、`removed_feature`、`quota`、`clarify`。

`GET /api/physiology` 与 `GET /v1/physiology` 返回空字段（心率、血氧、压力均为 null），`used_for_recommendations` 为 false。`POST /api/physiology` 返回 501，不接收数据。喝水建议只看运动分钟。

`cards[].type` 可以是 `food`、`water`、`sleep`、`exercise`。饮食卡的每行有克重和 `lookup`：`table` 是查表，`model` 是模型估算。

要改克重：

```http
POST /api/entries/:entry_id/grams
{"index":0,"grams":180}
```

这条目前走 Cookie 登录。机器人如果要改克重，用同一个 Bearer 也可以，因为 `/api/*` 同时接受 Cookie 和 Bearer。

### 错误

| HTTP | `error` | 何时 |
|---|---|---|
| 401 | `unauthorized` | 没有或无效的令牌 |
| 403 | `onboarding_required` | 引导没做完 |
| 403 | `cloud_consent_required` | 没有同意云端处理 |
| 400 | `empty` / `too_long` / `weight` | 空句、超过 2000 字、体重不在 30–250 |

额度用完时，普通对话仍是 HTTP 200，`intent` 为 `quota`，`blocked` 为 true，`reply` 固定为「本月额度已用完，对话已暂停」。不会再调用模型。医疗紧急句不受此限制。

## `GET /v1/summary?day=YYYY-MM-DD`

返回这一天的喝水、饮食热量和三大营养素克数、睡眠分钟、运动分钟和消耗，以及流水 `entries`。运动后若有补水建议，`suggestion.label` 为「建议，可改」。建议不会自动写入目标。

采用建议：

```http
POST /api/days/YYYY-MM-DD/water-goal
{"apply_suggestion":true}
```

## `GET /v1/usage`

当月人民币用量、是否已到 ¥40 提醒、是否已到 ¥50 停用。

## 和网页的差别

网页 `POST /api/chat` 的请求体和响应与 `/v1/chat` 相同，只是用 Cookie `c02_session`（HttpOnly、SameSite=Lax、30 天）。不要把 `DEEPSEEK_API_KEY` 放到机器人或网页里。
