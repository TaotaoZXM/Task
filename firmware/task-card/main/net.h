#pragma once
#include <stdbool.h>
#include <stdint.h>

#define DEVICE_MAX_CARDS 12
#define DEVICE_TITLE_LEN 64
#define DEVICE_LINE_LEN 32

typedef struct {
    char id[40];
    char title[DEVICE_TITLE_LEN];
    char scene[8];       /* 工作 / 生活 */
    char priority[16];   /* 重要且紧急 / 重要 / 紧急 / 其他 */
    char deadline[DEVICE_LINE_LEN];
    uint8_t flowers;
    bool done;
    uint8_t steps_done, steps_total;
} device_card_t;

typedef enum { DEVICE_ACTION_PROGRESS = 1, DEVICE_ACTION_DONE, DEVICE_ACTION_REOPEN, DEVICE_ACTION_FOCUS_START, DEVICE_ACTION_FOCUS_FINISH } device_action_t;

/* 从 device_config.h（由 device.env 生成）读取的联网参数，net.c 在初始化时读取。 */
typedef struct {
    const char *ssid;
    const char *password;
    const char *server;    /* 形如 https://www.myqingzhou.com，不带尾部斜杠 */
    const char *token;     /* 形如 taskr_xxxx */
} device_net_config_t;

/* 启动 wifi + 后台同步任务。返回 false 表示配置不完整（保持离线演示）。 */
bool device_net_init(void);
/* 由 ui.c 在每次点击后调用：先把动作发给服务端，成功后再刷新卡片。非阻塞。 */
void device_net_report(device_action_t action, const char *task_id);
/* ui.c 渲染时读取。卡片数组和 device_card_count 由后台任务在拿到 LVGL 锁后更新。 */
const device_card_t *device_cards(void);
int device_card_count(void);
/* 服务端返回的鼓励语，展示在卡片下方一行；空串表示无。 */
const char *device_praise(void);
