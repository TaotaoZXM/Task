#pragma once
#include "lvgl.h"

LV_FONT_DECLARE(task_font_16);
LV_FONT_DECLARE(task_font_25);

/* Base fonts plus the glyphs in task_font_ext.c (fallback chain). Call task_font_ext_init() once
 * before creating any label. Use these instead of task_font_16/25 in UI code. */
extern lv_font_t task_ui_16, task_ui_25;
void task_font_ext_init(void);
