#include "lcd.h"
#include <assert.h>
#include "driver/gpio.h"
#include "driver/spi_master.h"
#include "esp_check.h"
#include "esp_log.h"
#include "esp_lcd_panel_io.h"
#include "esp_lcd_panel_ops.h"
#include "esp_lcd_panel_vendor.h"
#include "esp_lcd_tk018.h"
#include "esp_lvgl_port.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

#define TAG "lcd"
#define LCD_W 368
#define LCD_H 448
#define PIN_CS 16
#define PIN_SCK 6
#define PIN_D0 7
#define PIN_D1 15
#define PIN_D2 17
#define PIN_D3 18
#define STRIPE_ROWS 40

static esp_lcd_panel_io_handle_t s_io;

static void lcd_cmd(uint8_t c, const uint8_t *d, size_t n, uint32_t delay_ms) {
 ESP_ERROR_CHECK(esp_lcd_panel_io_tx_param(s_io, (0x02 << 24) | ((int)c << 8), d, n));
 if (delay_ms) vTaskDelay(pdMS_TO_TICKS(delay_ms));
}

lv_display_t *lcd_lvgl_init(void) {
 const lvgl_port_cfg_t port_cfg = ESP_LVGL_PORT_INIT_CONFIG();
 ESP_ERROR_CHECK(lvgl_port_init(&port_cfg));

 const spi_bus_config_t bus = SPD2010_PANEL_BUS_SPI_CONFIG(PIN_SCK, PIN_D0, LCD_W * STRIPE_ROWS * 2);
 ESP_ERROR_CHECK(spi_bus_initialize(SPI2_HOST, &bus, SPI_DMA_CH_AUTO));
 esp_lcd_panel_io_spi_config_t io_cfg = SPD2010_PANEL_IO_SPI_CONFIG(PIN_CS, -1, NULL, NULL);
 io_cfg.pclk_hz = 50 * 1000 * 1000;
 ESP_ERROR_CHECK(esp_lcd_new_panel_io_spi((esp_lcd_spi_bus_handle_t)SPI2_HOST, &io_cfg, &s_io));
 const spd2010_vendor_config_t vendor = {.flags.use_qspi_interface = 0};
 const esp_lcd_panel_dev_config_t cfg = {.reset_gpio_num = -1, .rgb_ele_order = LCD_RGB_ELEMENT_ORDER_RGB, .bits_per_pixel = 16, .vendor_config = (void *)&vendor};
 esp_lcd_panel_handle_t panel;
 ESP_ERROR_CHECK(esp_lcd_new_panel_tk018(s_io, &cfg, &panel));
 ESP_ERROR_CHECK(esp_lcd_panel_reset(panel));
 /* CO5300 初始化序列（与 screen-test 一致，单线 SPI 实机已点亮） */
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

 const lvgl_port_display_cfg_t disp = {
  .io_handle = s_io, .panel_handle = panel,
  .buffer_size = LCD_W * STRIPE_ROWS, .double_buffer = true,
  .hres = LCD_W, .vres = LCD_H, .monochrome = false,
  .color_format = LV_COLOR_FORMAT_RGB565,
  .rotation = {.swap_xy = false, .mirror_x = false, .mirror_y = false},
  .flags = {.buff_dma = true, .swap_bytes = true},
 };
 lv_display_t *d = lvgl_port_add_disp(&disp);
 ESP_ERROR_CHECK(d ? ESP_OK : ESP_ERR_NO_MEM);
 ESP_LOGI(TAG, "LVGL display ready %dx%d", LCD_W, LCD_H);
 return d;
}
