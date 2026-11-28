#pragma once
#include <stdbool.h>
#include <stdint.h>
#include "lvgl.h"
#include "task_flow.h"

#define UI_TASK_COUNT 3

typedef struct {
 task_screen_t screen;
 int selected;
 uint8_t flowers[UI_TASK_COUNT];
 uint8_t done[UI_TASK_COUNT];
 uint32_t remaining;   /* 专注剩余秒数 */
} ui_state_t;

/* screen 是活动屏幕；now_ms 返回单调毫秒时间。必须在持有 LVGL 锁时调用。 */
void ui_init(lv_obj_t *screen, uint64_t (*now_ms)(void));
/* 每 200 ms 调一次（在 LVGL 定时器里）：推进专注倒计时、刷新时钟 */
void ui_tick(void);
/* LVGL 触摸读取回调里调用：识别左右滑动，并填好 data */
void ui_pointer_read(lv_indev_t *indev, lv_indev_data_t *data, bool down, int x, int y);
void ui_get_state(ui_state_t *out);
/* 注册为 LV_EVENT_INVALIDATE_AREA 回调，把刷新区域对齐到偶数起点、奇数终点 */
void ui_round_area(lv_event_t *e);
