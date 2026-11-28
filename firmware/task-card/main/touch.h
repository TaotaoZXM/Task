#pragma once
#include <stdbool.h>
#include <stdint.h>
#include "freertos/FreeRTOS.h"
#include "freertos/queue.h"

typedef struct { uint16_t x, y; bool down; } touch_point_t;

/* 启动触摸任务：自动扫描引脚，找到后把坐标写入队列 q（元素类型 touch_point_t）。 */
/* q 可以为 NULL。 */
void touch_start(QueueHandle_t q, int width, int height);
bool touch_found(void);
/* 最新触点（触摸任务写入，供 LVGL 读取回调使用）。返回 true 表示手指按着。 */
bool touch_latest(int *x, int *y);
