#pragma once
#include <stdbool.h>
#include <stdint.h>

/* 滑动识别：手指按下后横向位移超过 SWIPE_MIN_DX 且明显大于纵向位移，每次按压只触发一次。
 * 返回 +1 = 手指向左滑（下一张），-1 = 向右滑（上一张），0 = 无。 */
#define SWIPE_MIN_DX 50
typedef struct { bool down, fired; int x0, y0; } swipe_t;
int swipe_update(swipe_t *s, bool down, int x, int y);

/* 触点锁存：触摸任务（10 ms）写入，LVGL 读取回调（几十 ms 一次）读取。
 * 一次很短的点按可能在两次读取之间按下又抬起，pending 保证 LVGL 至少看到一次"按下"。 */
typedef struct { volatile bool down, pending; volatile int x, y; } latch_t;
void latch_set(latch_t *l, bool down, int x, int y);
bool latch_get(latch_t *l, int *x, int *y);   /* 返回 true = 按下（含短按），读后清除 pending */
