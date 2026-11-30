#pragma once
#include <stdint.h>
#include "lvgl.h"

/* 小红花图标（RGB565 + 8 位透明度，LVGL 9 的 LV_COLOR_FORMAT_RGB565A8），运行时生成，不依赖字库 */
#define FLOWER_PX 22
void flower_init(void);
const lv_image_dsc_t *flower_img(void);
