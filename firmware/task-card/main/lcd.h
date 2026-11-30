#pragma once
#include "lvgl.h"

/* 初始化 LVGL 端口、屏幕总线和 CO5300 面板，返回 LVGL 显示对象。 */
lv_display_t *lcd_lvgl_init(void);
