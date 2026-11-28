/* TK0196M106 屏幕 + 触摸联合测试，不用 LVGL。
 * 屏幕见 lcd.c，触摸见 touch.c（软件 I2C，自动扫描引脚）。 */
#include <stdlib.h>
#include "freertos/FreeRTOS.h"
#include "freertos/queue.h"
#include "freertos/task.h"
#include "esp_log.h"
#include "lcd.h"
#include "touch.h"

#define TAG "main"
#define STRIP_H 40

static void draw_strip(void) { lcd_fill(0, 0, LCD_W, STRIP_H, touch_found() ? C_GREEN : C_RED); }

static void draw_ui(void) {
 lcd_fill(0, 0, LCD_W, LCD_H, C_BLACK);
 draw_strip();
 lcd_fill(0, STRIP_H, 40, STRIP_H + 40, C_YELLOW);
 lcd_fill(LCD_W - 40, STRIP_H, LCD_W, STRIP_H + 40, C_CYAN);
 lcd_fill(0, LCD_H - 40, 40, LCD_H, C_BLUE);
 lcd_fill(LCD_W - 40, LCD_H - 40, LCD_W, LCD_H, C_MAGENTA);
}

static void dot(int x, int y) { lcd_fill(x - 6, y - 6, x + 6, y + 6, C_WHITE); }

static void boot_pattern(void) {
 const uint16_t solid[] = {C_RED, C_GREEN, C_BLUE, C_WHITE};
 for (int i = 0; i < 4; i++) { lcd_fill(0, 0, LCD_W, LCD_H, solid[i]); vTaskDelay(pdMS_TO_TICKS(400)); }
 const uint16_t bars[] = {C_WHITE, C_YELLOW, C_CYAN, C_GREEN, C_MAGENTA, C_RED, C_BLUE, C_GRAY};
 for (int i = 0; i < 8; i++) lcd_fill(i * (LCD_W / 8), 0, (i + 1) * (LCD_W / 8), LCD_H, bars[i]);
 vTaskDelay(pdMS_TO_TICKS(1000));
}

void app_main(void) {
 lcd_init();
 QueueHandle_t q = xQueueCreate(32, sizeof(touch_point_t));
 touch_start(q, LCD_W, LCD_H);   /* 先启动触摸，扫描和开机色条同时进行 */
 boot_pattern();
 draw_ui();
 ESP_LOGI(TAG, "ready: top strip green=touch found, red=not found; tap strip to clear; paint with finger");

 touch_point_t p;
 int lx = -1, ly = -1;
 bool last_ok = touch_found();
 for (;;) {
  if (xQueueReceive(q, &p, pdMS_TO_TICKS(100)) == pdTRUE) {
   if (!p.down) { lx = -1; continue; }
   if (p.y < STRIP_H) { draw_ui(); lx = -1; continue; }
   if (lx < 0) {
    dot(p.x, p.y);
   } else {
    int dx = (int)p.x - lx, dy = (int)p.y - ly;
    int n = (abs(dx) > abs(dy) ? abs(dx) : abs(dy)) / 4 + 1;
    if (n > 60) n = 60;
    for (int i = 1; i <= n; i++) dot(lx + dx * i / n, ly + dy * i / n);
   }
   lx = p.x; ly = p.y;
  }
  if (touch_found() != last_ok) { last_ok = touch_found(); draw_strip(); }
 }
}
