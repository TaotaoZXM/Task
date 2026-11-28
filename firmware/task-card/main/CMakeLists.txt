idf_component_register(
 SRCS "main.c" "lcd.c" "touch.c" "soft_i2c.c" "pointer.c" "ui.c" "flower.c" "net.c"
      "task_flow.c" "task_font_16.c" "task_font_25.c" "task_font_ext.c"
 INCLUDE_DIRS "."
 REQUIRES driver esp_lcd esp_rom esp_timer esp_wifi esp_netif esp_event nvs_flash esp_http_client esp-tls json
          lvgl__lvgl espressif__esp_lvgl_port espressif__esp_lcd_tk018)
target_compile_definitions(${COMPONENT_LIB} PRIVATE LV_LVGL_H_INCLUDE_SIMPLE)
