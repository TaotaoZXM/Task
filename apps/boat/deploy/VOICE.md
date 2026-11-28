# Task 语音录入配置与验收

更新日期：2026-11-25。服务选择为阿里云百炼 `paraformer-v2` 录音文件识别（2026-11-25 从 `fun-asr` 切换，单价降为原来的约 1/3）；记录理解复用 DeepSeek。当前实现为单进程部署，最长录音 60 秒。注意：`paraformer-v2` 以普通话/英语为主，粤语识别弱于 `fun-asr`；若粤语是刚需，把 `ASR_MODEL` 改回 `fun-asr` 并把 `ASR_YUAN_PER_SECOND` 改回 `0.00022`。

## 开通后需要配置什么

1. 在阿里云百炼开通北京地域录音文件识别（`paraformer-v2`），创建有相应调用权限的 API Key。
2. 将配置写入服务端 `/etc/task.env`（本地开发为 `apps/boat/.env`）。不要写入前端，也不要提交密钥到仓库。
3. 确保 Task 的 HTTPS 公网地址可从阿里云访问。ASR 通过短期随机凭证 URL 读取录音；本地 `localhost` 不可直接用于真实转写。

```dotenv +code
DASHSCOPE_API_KEY=替换为北京地域百炼密钥
ASR_MODEL=paraformer-v2
ASR_BASE_URL=https://dashscope.aliyuncs.com/api/v1
ASR_YUAN_PER_SECOND=0.00008
DEEPSEEK_API_KEY=替换为现有DeepSeek密钥
APP_PUBLIC_URL=https://www.myqingzhou.com
BASE_PATH=/task
SERVE_STATIC=1
MIGRATE_MAX=001
```

若控制台要求使用业务空间专属域名，将 `ASR_BASE_URL` 改成 `https://你的WorkspaceId.cn-beijing.maas.aliyuncs.com/api/v1`。密钥与域名须属于同一地域。服务端启动时读取配置，更改后需要重启 Task 服务。

迁移会新增 `voice_requests`，保存对话记录的请求凭据与返回结果，防止网络重试重复写入；不保存录音。发布时先按已有部署流程同步代码、配置和 Nginx 片段，检查配置后重启 Task；应用启动会执行迁移。本轮未执行线上发布。

## 使用方式

- 轻点左下 AI 小人儿进入对话；长按小人儿说话，松开结束录音。所有独立“语音记一笔”按钮已移除，包括输入栏的语音按钮。
- 键盘用户聚焦 AI 小人儿后按住空格键，松开结束；短按空格等价于点击。
- 首次使用需要授权麦克风。长按超过 450ms 开始；权限 / 服务检查还没完成就松开，会取消本次录音，重新长按即可。录到 60 秒自动结束。
- 默认由模型识别语言，不需要预先选择普通话、英语或粤语。
- 结束录音并识别成功后自动回到 AI 对话，将转写原文作为用户消息显示并发送；无需额外点击确认。Task 随后显示记录结果。
- 也可直接在 AI 输入栏打字发送，两种方式使用同一对话入口。聊天历史保存原始输入及一条汇总回复，刷新后可恢复。
- “关闭 / 取消”、触摸中断或长按后大幅拖离会停止采集并撤销 Task 的临时音频地址。已经提交到供应商的识别任务可能仍计费，不能承诺取消后免费。
- 记录提交失败会在原用户气泡中保留文字并提供“重试发送”，重试沿用同一个请求标识；不会重复添加用户气泡或重复写入已成功的记录。
- 任务完成只在已有任务标题唯一匹配时执行；找不到时提示用户明确补记，多个同名任务则请用户在 Task 页面选择。

浏览器需要支持 MediaRecorder、Web Audio、原生 dialog，并通过 HTTPS（或本地 localhost）访问。当前验证浏览器为 Chromium；Safari / iOS 和真实麦克风效果需要在目标设备验收。

## API 与生命周期

| 接口（相对 `/task/`） | 用途 |
| --- | --- |
| `api/voice/config` | 登录且已同意云端处理后查询是否配置就绪 |
| `POST api/voice/transcriptions/:id` | 上传规范 PCM WAV，返回异步任务状态 |
| `GET api/voice/transcriptions/:id` | 查询转写文字，仅任务所属账号可读 |
| `DELETE api/voice/transcriptions/:id` | 取消本机等待并撤销音频读取地址 |
| `POST api/chat` | 文字 / 语音共用入口；传 `text`、`source`（`voice` / `web`）、UUID `requestId` |
| `POST api/voice/records` | 保留的设备 / 兼容记录接口，传文字及 UUID `requestId` |
| `voice/audio/:token` | ASR 使用的短期音频读取地址，256 位随机凭证，不需要账号 Cookie |

设备可在 `v1/voice/` 使用同一组接口，以既有 `taskr_` Bearer 令牌鉴权。设备固件需上传标准 16 kHz、16 bit、单声道、44 字节头 PCM WAV，时长 0.3–60 秒；服务器检查实际头和字节长度，不信任客户端时长。

录音仅保存在 Node 进程内：识别完成、失败或超时后清除音频；转写任务及文字最长 10 分钟失效，定期清理。进程重启会丢失未完成转写，需要重新录音；业务记录保存在 PostgreSQL。当前不支持多实例随机分流，需要单进程或后续接共享任务 / 对象存储。

Nginx 配置已增加 `/task/voice/audio/` 的 `access_log off`，避免将短期凭证写入访问日志。若前面还有 CDN、WAF、负载均衡或自定义日志，也应对这个路径关闭 URL 日志 / 缓存。Service Worker 对音频、`api/` 和 `v1/` 路径均绕过缓存。`client_max_body_size 2m` 能容纳本实现的最长标准 WAV。

## 费用与失败处理

ASR 与文字模型共用账号总预算；后台 `usage_calls.kind=voice_asr` 单独记录语音费用，前端不展示费用数字。调用前按整段时长预留费用，识别成功按供应商返回时长核算；超时或错误时暂保留预留值，因为不能保证供应商未计费。金额按现有整数厘向上取整，这属于应用预算估算，不是阿里云正式账单。

北京地域单价配置为 0.00008 元/秒（`paraformer-v2`），来源为 [官方价格](https://help.aliyun.com/zh/model-studio/model-pricing)，核对日期为 2026-11-25。开通账号实际免费额度、活动及最终账单以阿里云控制台为准；免费额度不会自动抵扣 Task 的保守预算估算。供应商单价变更时同步更新配置。

记录使用数据库事务与持久化幂等凭据：同一请求的业务写入和成功结果一起提交；技术故障回滚。缺少数量 / 金额时返回追问，不能把“识别成功”视为“已记录”。多条记录逐项返回结果，某项需要补充信息时回复会明确说明。

## 验收样例与限制

| 类别 | 样例 |
| --- | --- |
| 新任务 | 帮我记个任务，明天下午三点给客户回电话 |
| 完成任务 | 我完成了给客户回电话 |
| 饮食 | 中午吃了一碗米饭和一百五十克鸡胸肉 |
| 运动 | 今天攀岩一个小时 |
| 喝水 | 我飲咗三百毫升水 / I drank three hundred milliliters of water |
| 睡眠 | 昨晚十一点睡，今天七点醒 |
| 支出 | 午餐用咗三十二蚊五 |
| 收入 | 工资到账八千元 |
| 多项 | 喝了三百毫升水，午饭花了三十二块五 |

普通话 / 英语 / 粤语理解由模型转换成标准中文单项指令，再复用现有记录逻辑；不会仅靠字符串替换宣称支持三种语言。上述样例仍需真人录音验收，特别是粤英混说、食物名、金额和日期。无密钥时不显示虚假识别成功；模型也未配置时语音服务显示未就绪。

本轮已验证 ASR HTTP 适配与异常、权限 / 同意、WAV 格式、任务归属、音频清理、转写幂等、多语言模型工具协议、对话记录和防重复；Playwright 在模拟录音设备和供应商响应下验证了浏览器 WAV 生成、录音取消、麦克风释放、权限拒绝、语音原文自动显示与发送、打字共用入口、提交失败保留文字及同一标识重试。嵌入式 PostgreSQL 验证六类写入、任务截止时间 / 完成、旧库迁移、回滚和删号级联。模拟供应商响应不等于真实 Fun-ASR / DeepSeek 或真实硬件验收。

官方接口参考：[Paraformer 非实时语音识别 HTTP API](https://www.alibabacloud.com/help/zh/model-studio/paraformer-recorded-speech-recognition-restful-api)、[Fun-ASR 录音文件识别 HTTP API](https://help.aliyun.com/zh/model-studio/fun-asr-recorded-speech-recognition-http-api)（切换回高精度模型时使用）。
