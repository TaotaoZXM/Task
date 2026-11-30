idf_component_register(SRCS "main.c" "lcd.c" "touch.c" "soft_i2c.c" INCLUDE_DIRS "." REQUIRES driver esp_lcd esp_rom espressif__esp_lcd_tk018)
