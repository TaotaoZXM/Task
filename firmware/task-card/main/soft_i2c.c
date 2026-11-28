#include "soft_i2c.h"
#include "driver/gpio.h"
#include "esp_rom_sys.h"

/* 两根线都用开漏 + 内部上拉，约 50 kHz。SCL 拉高后最多等 100 µs（兼容时钟拉伸）；
 * 读不到高电平时不卡死，照常往下走，由 ACK 判断结果。 */
#define HALF_US 10
static int s_sda = -1, s_scl = -1;

static inline void dly(void) { esp_rom_delay_us(HALF_US); }
static inline void sda(int v) { gpio_set_level(s_sda, v); }
static void scl(int v) {
 gpio_set_level(s_scl, v);
 if (v) for (int i = 0; i < 50 && !gpio_get_level(s_scl); i++) esp_rom_delay_us(2);
}

void si2c_attach(int sda_pin, int scl_pin) {
 s_sda = sda_pin; s_scl = scl_pin;
 gpio_config_t c = {.pin_bit_mask = (1ULL << sda_pin) | (1ULL << scl_pin), .mode = GPIO_MODE_INPUT_OUTPUT_OD, .pull_up_en = GPIO_PULLUP_ENABLE, .pull_down_en = GPIO_PULLDOWN_DISABLE, .intr_type = GPIO_INTR_DISABLE};
 gpio_config(&c);
 gpio_set_level(sda_pin, 1); gpio_set_level(scl_pin, 1);
 esp_rom_delay_us(300);
}

void si2c_detach(void) {
 if (s_sda >= 0) gpio_reset_pin(s_sda);
 if (s_scl >= 0) gpio_reset_pin(s_scl);
 s_sda = s_scl = -1;
}

bool si2c_idle_high(void) { return gpio_get_level(s_sda) && gpio_get_level(s_scl); }
int si2c_level_sda(void) { return gpio_get_level(s_sda); }
int si2c_level_scl(void) { return gpio_get_level(s_scl); }

/* 从机卡在半个字节中间会一直拉低 SDA。标准解法：SDA 释放后给 SCL 最多 18 个脉冲，再发 STOP。 */
int si2c_recover(void) {
 if (!gpio_get_level(s_scl)) { esp_rom_delay_us(300); if (!gpio_get_level(s_scl)) return 2; }
 for (int i = 0; i < 18 && !gpio_get_level(s_sda); i++) { scl(0); dly(); scl(1); dly(); }
 sda(0); dly(); scl(1); dly(); sda(1); dly();
 return gpio_get_level(s_sda) ? 0 : 1;
}

void si2c_start(void) { sda(1); scl(1); dly(); sda(0); dly(); scl(0); dly(); }
void si2c_stop(void) { sda(0); dly(); scl(1); dly(); sda(1); dly(); }

bool si2c_wbyte(uint8_t b) {
 for (int i = 7; i >= 0; i--) { sda((b >> i) & 1); dly(); scl(1); dly(); scl(0); dly(); }
 sda(1); dly(); scl(1); dly();
 bool ack = !gpio_get_level(s_sda);
 scl(0); dly();
 return ack;
}

uint8_t si2c_rbyte(bool ack) {
 uint8_t v = 0;
 sda(1);
 for (int i = 0; i < 8; i++) { dly(); scl(1); dly(); v = (uint8_t)((v << 1) | (gpio_get_level(s_sda) ? 1 : 0)); scl(0); }
 sda(ack ? 0 : 1); dly(); scl(1); dly(); scl(0); dly();
 sda(1);
 return v;
}

bool si2c_probe(uint8_t addr7, bool read) {
 si2c_start();
 bool ack = si2c_wbyte((uint8_t)((addr7 << 1) | (read ? 1 : 0)));
 if (ack && read) si2c_rbyte(false);
 si2c_stop();
 return ack;
}

bool si2c_read_reg(uint8_t addr7, uint8_t reg, uint8_t *buf, int n) {
 si2c_start();
 bool ok = si2c_wbyte((uint8_t)(addr7 << 1)) && si2c_wbyte(reg);
 if (ok) {
  si2c_start();
  ok = si2c_wbyte((uint8_t)((addr7 << 1) | 1));
  if (ok) for (int i = 0; i < n; i++) buf[i] = si2c_rbyte(i < n - 1);
 }
 si2c_stop();
 return ok;
}

bool si2c_read_plain(uint8_t addr7, uint8_t *buf, int n) {
 si2c_start();
 bool ok = si2c_wbyte((uint8_t)((addr7 << 1) | 1));
 if (ok) for (int i = 0; i < n; i++) buf[i] = si2c_rbyte(i < n - 1);
 si2c_stop();
 return ok;
}
