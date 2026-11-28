/* WiFi + HTTPS 同步：拉取任务卡、上报「进展/完成/专注」。
 * 凭据在 device_config.h（由 device.env 生成，见 flash.sh），不进版本库。
 * 断网时 ui 保持离线演示：卡片不清空，动作只更新本地。 */
#include "net.h"
#include "device_config.h"
#include "esp_crt_bundle.h"
#include "esp_event.h"
#include "esp_http_client.h"
#include "esp_log.h"
#include "esp_netif.h"
#include "esp_wifi.h"
#include "freertos/FreeRTOS.h"
#include "freertos/event_groups.h"
#include "freertos/task.h"
#include "nvs_flash.h"
#include "cJSON.h"
#include <string.h>

#define TAG "net"
#define WIFI_CONNECTED BIT0
#define WIFI_FAILED BIT1
#define HTTP_MAX 8192

static device_card_t s_cards[DEVICE_MAX_CARDS];
static int s_count = 0;
static char s_praise[128];
static EventGroupHandle_t s_wifi_events;
static bool s_online = false;
static esp_http_client_handle_t s_ready_client; /* 复用的长连接句柄，未用（每次请求独立） */

static device_net_config_t cfg(void) {
    static device_net_config_t c = { DEVICE_WIFI_SSID, DEVICE_WIFI_PASSWORD, DEVICE_SERVER, DEVICE_TOKEN };
    return c;
}

static void wifi_event(void *arg, esp_event_base_t base, int32_t id, void *data) {
    (void)arg; (void)base; (void)data;
    if (id == WIFI_EVENT_STA_START) esp_wifi_connect();
    else if (id == WIFI_EVENT_STA_DISCONNECTED) esp_wifi_connect();
    else if (id == IP_EVENT_STA_GOT_IP) xEventGroupSetBits(s_wifi_events, WIFI_CONNECTED);
}

static bool wait_wifi(uint32_t ms) {
    EventBits_t bits = xEventGroupWaitBits(s_wifi_events, WIFI_CONNECTED | WIFI_FAILED, pdFALSE, pdFALSE, pdMS_TO_TICKS(ms));
    return (bits & WIFI_CONNECTED) != 0;
}

static esp_http_client_handle_t client(const char *path, const char *method) {
    static char url[160];
    device_net_config_t c = cfg();
    snprintf(url, sizeof url, "%s%s", c.server, path);
    esp_http_client_config_t conf = {
        .url = url,
        .method = method[0] == 'P' ? HTTP_METHOD_POST : HTTP_METHOD_GET,
        .crt_bundle_attach = esp_crt_bundle_attach,
        .timeout_ms = 8000,
    };
    esp_http_client_handle_t h = esp_http_client_init(&conf);
    char bearer[96];
    snprintf(bearer, sizeof bearer, "Bearer %s", c.token);
    esp_http_client_set_header(h, "Authorization", bearer);
    esp_http_client_set_header(h, "Content-Type", "application/json");
    return h;
}

/* 把响应体读进 buf，返回字节数；失败返回 -1。 */
static int read_all(esp_http_client_handle_t h, char *buf, int cap) {
    int total = 0, chunk = 0, status = esp_http_client_get_status_code(h);
    if (status < 200 || status >= 300) { ESP_LOGW(TAG, "HTTP %d", status); return -1; }
    do {
        chunk = esp_http_client_read(h, buf + total, cap - total);
        if (chunk > 0) total += chunk;
    } while (chunk > 0 && total < cap);
    return total;
}

/* 上报一个动作，服务端在成功时把最新的 flowers/done 和鼓励语一并返回。 */
static void post_action(device_action_t action, const char *task_id) {
    char path[64], body[64];
    if (action == DEVICE_ACTION_PROGRESS) { snprintf(path, sizeof path, "/v1/device/cards/%s/progress", task_id); body[0] = 0; }
    else if (action == DEVICE_ACTION_DONE) { snprintf(path, sizeof path, "/v1/device/cards/%s/done", task_id); body[0] = 0; }
    else if (action == DEVICE_ACTION_REOPEN) { snprintf(path, sizeof path, "/v1/device/cards/%s/done", task_id); snprintf(body, sizeof body, "{\"reopen\":true}"); }
    else return; /* 专注由本地计时器走完后再上报，见 device_report_focus */
    esp_http_client_handle_t h = client(path, "POST");
    if (body[0]) esp_http_client_set_post_field(h, body, (int)strlen(body));
    if (esp_http_client_open(h, 0) == ESP_OK && esp_http_client_fetch_headers(h) >= 0) {
        char buf[2048];
        int n = read_all(h, buf, sizeof buf - 1);
        if (n > 0) {
            buf[n] = 0;
            cJSON *json = cJSON_Parse(buf);
            if (json) {
                const cJSON *praise = cJSON_GetObjectItem(json, "praise");
                const cJSON *flowers = cJSON_GetObjectItem(json, "flowers");
                if (praise && cJSON_IsString(praise) && praise->valuestring) strncpy(s_praise, praise->valuestring, sizeof s_praise - 1);
                if (flowers && cJSON_IsNumber(flowers)) {
                    for (int i = 0; i < s_count; i++) if (strcmp(s_cards[i].id, task_id) == 0) s_cards[i].flowers = (uint8_t)flowers->valueint;
                }
                cJSON_Delete(json);
            }
        }
    }
    esp_http_client_close(h);
    esp_http_client_cleanup(h);
}

/* 拉取卡片列表，成功后替换本地数组（保持离线时不清空）。 */
static void fetch_cards(void) {
    esp_http_client_handle_t h = client("/v1/device/cards", "GET");
    if (esp_http_client_open(h, 0) == ESP_OK && esp_http_client_fetch_headers(h) >= 0) {
        char buf[HTTP_MAX];
        int n = read_all(h, buf, sizeof buf - 1);
        if (n > 0) {
            buf[n] = 0;
            cJSON *json = cJSON_Parse(buf);
            const cJSON *cards = json ? cJSON_GetObjectItem(json, "cards") : NULL;
            int count = 0;
            if (cards && cJSON_IsArray(cards)) {
                cJSON *it = NULL;
                cJSON_ArrayForEach(it, cards) {
                    if (count >= DEVICE_MAX_CARDS) break;
                    device_card_t *card = &s_cards[count];
                    memset(card, 0, sizeof *card);
                    const char *id = cJSON_GetObjectItem(it, "id") ? cJSON_GetObjectItem(it, "id")->valuestring : "";
                    const char *title = cJSON_GetObjectItem(it, "title") ? cJSON_GetObjectItem(it, "title")->valuestring : "";
                    const char *scene = cJSON_GetObjectItem(it, "scene") ? cJSON_GetObjectItem(it, "scene")->valuestring : "";
                    const char *priority = cJSON_GetObjectItem(it, "priority") ? cJSON_GetObjectItem(it, "priority")->valuestring : "";
                    const char *deadline = cJSON_GetObjectItem(it, "deadline") ? cJSON_GetObjectItem(it, "deadline")->valuestring : "";
                    const cJSON *f = cJSON_GetObjectItem(it, "flowers"), *d = cJSON_GetObjectItem(it, "done");
                    snprintf(card->id, sizeof card->id, "%s", id ? id : "");
                    snprintf(card->title, sizeof card->title, "%s", title ? title : "");
                    snprintf(card->scene, sizeof card->scene, "%s", scene ? scene : "");
                    snprintf(card->priority, sizeof card->priority, "%s", priority ? priority : "");
                    snprintf(card->deadline, sizeof card->deadline, "%s", deadline ? deadline : "");
                    card->flowers = (uint8_t)(f && cJSON_IsNumber(f) ? f->valueint : 0);
                    card->done = d && cJSON_IsBool(d) ? cJSON_IsTrue(d) : (d && cJSON_IsNumber(d) ? d->valueint != 0 : false);
                    count++;
                }
            }
            if (count > 0) s_count = count;
            if (json) cJSON_Delete(json);
        }
    }
    esp_http_client_close(h);
    esp_http_client_cleanup(h);
}

static void sync_task(void *arg) {
    (void)arg;
    uint32_t loops = 0;
    for (;;) {
        if (wait_wifi(15000)) {
            s_online = true;
            fetch_cards();          /* 启动时拉一次，之后每 10 轮（约 50 秒）拉一次 */
            if (++loops % 10 == 0) fetch_cards();
        } else {
            s_online = false;
            if (++loops > 12) {      /* 连不上就一直重试，不退出 */
                loops = 0;
            }
        }
        vTaskDelay(pdMS_TO_TICKS(5000));
    }
}

static void seed_demo(void) {
    if (s_count) return;
    static const device_card_t demo[3] = {
        {"demo1", "完成产品演示准备", "工作", "重要且紧急", "今天 18:00 截止", 2, false, 0, 0},
        {"demo2", "整理本周会议记录", "工作", "重要", "今天 20:00 截止", 0, false, 0, 0},
        {"demo3", "安排下周计划", "生活", "重要", "尚无截止时间", 0, false, 0, 0},
    };
    for (int i = 0; i < 3; i++) s_cards[i] = demo[i];
    s_count = 3;
}

bool device_net_init(void) {
    device_net_config_t c = cfg();
    seed_demo();   /* 离线时先显示演示卡，联网拉取成功后会被替换 */
    const char *unset = "<未配置>";
    if (!c.ssid || !c.ssid[0] || !strcmp(c.ssid, unset) || !c.server || !c.server[0] || !c.token || !strcmp(c.token, unset)) return false;
    nvs_flash_init();
    esp_netif_init();
    esp_event_loop_create_default();
    esp_netif_create_default_wifi_sta();
    wifi_init_config_t cfg_wifi = WIFI_INIT_CONFIG_DEFAULT();
    esp_wifi_init(&cfg_wifi);
    esp_event_handler_instance_register(WIFI_EVENT, ESP_EVENT_ANY_ID, &wifi_event, NULL, NULL);
    esp_event_handler_instance_register(IP_EVENT, IP_EVENT_STA_GOT_IP, &wifi_event, NULL, NULL);
    wifi_config_t wc = {0};
    strncpy((char *)wc.sta.ssid, c.ssid, sizeof wc.sta.ssid - 1);
    strncpy((char *)wc.sta.password, c.password ? c.password : "", sizeof wc.sta.password - 1);
    esp_wifi_set_mode(WIFI_MODE_STA);
    esp_wifi_set_config(WIFI_IF_STA, &wc);
    esp_wifi_start();
    s_wifi_events = xEventGroupCreate();
    xTaskCreate(sync_task, "net_sync", 8192, NULL, 5, NULL);
    return true;
}

void device_net_report(device_action_t action, const char *task_id) {
    if (!s_online) return;
    if (action == DEVICE_ACTION_PROGRESS || action == DEVICE_ACTION_DONE || action == DEVICE_ACTION_REOPEN)
        post_action(action, task_id);
}

const device_card_t *device_cards(void) { return s_cards; }
int device_card_count(void) { return s_count; }
const char *device_praise(void) { return s_praise; }
