/* 任务卡：屏幕 + 触摸 + LVGL。界面逻辑在 ui.c，触摸扫描在 touch.c。 */
#include "esp_log.h"
#include "esp_lvgl_port.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "flower.h"
#include "lcd.h"
#include "task_font_ext.h"
#include "touch.h"
#include "ui.h"
#include "net.h"

#define TAG "task"
#define LCD_W 368
#define LCD_H 448

static uint64_t now_ms(void) { return (uint64_t)esp_timer_get_time() / 1000; }

static void indev_read(lv_indev_t *indev, lv_indev_data_t *data) {
 int x = 0, y = 0;
 bool down = touch_latest(&x, &y);
 ui_pointer_read(indev, data, down, x, y);
}

void app_main(void) {
 task_font_ext_init();
 flower_init();
 device_net_init();   /* 联网拉取任务卡；配置不完整则走离线演示 */
 lv_display_t *disp = lcd_lvgl_init();

 touch_start(NULL, LCD_W, LCD_H);   /* 自动扫描引脚，找到后持续把最新触点写进缓存 */

 lvgl_port_lock(0);
 lv_display_add_event_cb(disp, ui_round_area, LV_EVENT_INVALIDATE_AREA, NULL);
 lv_indev_t *indev = lv_indev_create();
 lv_indev_set_type(indev, LV_INDEV_TYPE_POINTER);
 lv_indev_set_read_cb(indev, indev_read);
 lv_indev_set_display(indev, disp);
 ui_init(lv_display_get_screen_active(disp), now_ms);
 lvgl_port_unlock();
 ESP_LOGI(TAG, "ready: swipe left/right, tap 专注/进展/完成");

 for (;;) {
  vTaskDelay(pdMS_TO_TICKS(3000));
  ui_state_t s;
  lvgl_port_lock(0);
  ui_get_state(&s);
  lvgl_port_unlock();
  ESP_LOGI(TAG, "card=%d screen=%d flowers=%d,%d,%d done=%d,%d,%d remaining=%lu touch=%s",
           s.selected, (int)s.screen, s.flowers[0], s.flowers[1], s.flowers[2], s.done[0], s.done[1], s.done[2],
           (unsigned long)s.remaining, touch_found() ? "ok" : "searching");
 }
}
