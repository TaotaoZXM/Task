#pragma once
#include <stdbool.h>
#include <stdint.h>
#include "freertos/FreeRTOS.h"
#include "freertos/queue.h"

typedef struct { uint16_t x, y; bool down; } touch_point_t;

/* 启动触摸任务：自动扫描引脚，找到后把坐标写入队列 q（元素类型 touch_point_t）。 */
void touch_start(QueueHandle_t q, int width, int height);
bool touch_found(void);
