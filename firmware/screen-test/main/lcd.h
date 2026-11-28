#pragma once
#include <stdint.h>

#define LCD_W 368
#define LCD_H 448
#define C_RED 0xF800
#define C_GREEN 0x07E0
#define C_BLUE 0x001F
#define C_WHITE 0xFFFF
#define C_BLACK 0x0000
#define C_YELLOW 0xFFE0
#define C_CYAN 0x07FF
#define C_MAGENTA 0xF81F
#define C_GRAY 0x7BEF

void lcd_init(void);
/* 填充矩形 [x0,x1) × [y0,y1)，边界自动对齐到偶数 */
void lcd_fill(int x0, int y0, int x1, int y1, uint16_t color);
