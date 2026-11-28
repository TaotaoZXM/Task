#include "lcd.h"
#include <assert.h>
#include "driver/gpio.h"
#include "driver/spi_master.h"
#include "esp_check.h"
#include "esp_heap_caps.h"
#include "esp_log.h"
#include "esp_lcd_panel_io.h"
#include "esp_lcd_panel_ops.h"
#include "esp_lcd_panel_vendor.h"
#include "esp_lcd_tk018.h"
#include "freertos/FreeRTOS.h"
#include "freertos/semphr.h"
#include "freertos/task.h"

#define TAG "lcd"
#define PIN_CS 16
#define PIN_SCK 6
#define PIN_D0 7
#define PIN_D1 15
#define PIN_D2 17
#define PIN_D3 18
#define BUF_ROWS 32
#define BUF_BYTES (LCD_W * BUF_ROWS * 2)

static esp_lcd_panel_io_handle_t s_io;
static esp_lcd_panel_handle_t s_panel;
static SemaphoreHandle_t s_done;
static uint8_t *s_buf;

static IRAM_ATTR bool on_color_done(esp_lcd_panel_io_handle_t io, esp_lcd_panel_io_event_data_t *e, void *ctx) {
 BaseType_t woken = pdFALSE;
 xSemaphoreGiveFromISR(s_done, &woken);
 return woken == pdTRUE;
}

static void lcd_cmd(uint8_t c, const uint8_t *d, size_t n, uint32_t delay_ms) {
 ESP_ERROR_CHECK(esp_lcd_panel_io_tx_param(s_io, (0x02 << 24) | ((int)c << 8), d, n));
 if (delay_ms) vTaskDelay(pdMS_TO_TICKS(delay_ms));
}

void lcd_init(void) {
 s_done = xSemaphoreCreateBinary();
 s_buf = heap_caps_malloc(BUF_BYTES, MALLOC_CAP_DMA);
 assert(s_buf);
 /* 单线 SPI，与厂商 LVGL 例程一致（它默认单线，不是 QSPI） */
 const spi_bus_config_t bus = SPD2010_PANEL_BUS_SPI_CONFIG(PIN_SCK, PIN_D0, BUF_BYTES);
 ESP_ERROR_CHECK(spi_bus_initialize(SPI2_HOST, &bus, SPI_DMA_CH_AUTO));
 esp_lcd_panel_io_spi_config_t io_cfg = SPD2010_PANEL_IO_SPI_CONFIG(PIN_CS, -1, on_color_done, NULL);
 io_cfg.pclk_hz = 50 * 1000 * 1000;
 ESP_ERROR_CHECK(esp_lcd_new_panel_io_spi((esp_lcd_spi_bus_handle_t)SPI2_HOST, &io_cfg, &s_io));
 const spd2010_vendor_config_t vendor = {.flags.use_qspi_interface = 0};
 const esp_lcd_panel_dev_config_t cfg = {.reset_gpio_num = -1, .rgb_ele_order = LCD_RGB_ELEMENT_ORDER_RGB, .bits_per_pixel = 16, .vendor_config = (void *)&vendor};
 ESP_ERROR_CHECK(esp_lcd_new_panel_tk018(s_io, &cfg, &s_panel));
 ESP_ERROR_CHECK(esp_lcd_panel_reset(s_panel));
 /* CO5300 初始化序列（厂商 TK499 例程同款），不走 SPD2010 默认序列 */
 static const uint8_t p0 = 0x00, c4 = 0x80, fmt = 0x55, dc = 0x20, dc2 = 0xFF, br = 0xA0, mode = 0x07;
 vTaskDelay(pdMS_TO_TICKS(120));
 lcd_cmd(0xFE, &p0, 1, 0);
 lcd_cmd(0x11, NULL, 0, 120);
 lcd_cmd(0xFE, &p0, 1, 0);
 lcd_cmd(0xC4, &c4, 1, 0);
 lcd_cmd(0x3A, &fmt, 1, 0);
 lcd_cmd(0x53, &dc, 1, 0);
 lcd_cmd(0x63, &dc2, 1, 0);
 lcd_cmd(0x51, &br, 1, 0);
 lcd_cmd(0x58, &mode, 1, 0);
 lcd_cmd(0x29, NULL, 0, 80);
 ESP_LOGI(TAG, "LCD init done");
}

void lcd_fill(int x0, int y0, int x1, int y1, uint16_t color) {
 x0 &= ~1; y0 &= ~1; x1 = (x1 + 1) & ~1; y1 = (y1 + 1) & ~1;
 if (x0 < 0) x0 = 0;
 if (y0 < 0) y0 = 0;
 if (x1 > LCD_W) x1 = LCD_W;
 if (y1 > LCD_H) y1 = LCD_H;
 if (x1 <= x0 || y1 <= y0) return;
 const uint8_t hi = color >> 8, lo = color & 0xFF;
 int rows_per = BUF_BYTES / ((x1 - x0) * 2);
 for (int y = y0; y < y1; y += rows_per) {
  int ye = y + rows_per < y1 ? y + rows_per : y1;
  size_t px = (size_t)(x1 - x0) * (ye - y);
  for (size_t i = 0; i < px; i++) { s_buf[i * 2] = hi; s_buf[i * 2 + 1] = lo; }
  ESP_ERROR_CHECK(esp_lcd_panel_draw_bitmap(s_panel, x0, y, x1, ye, s_buf));
  xSemaphoreTake(s_done, portMAX_DELAY);
 }
}
