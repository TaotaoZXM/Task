#include "touch.h"
#include <stdio.h>
#include <string.h>
#include "pointer.h"
#include "soft_i2c.h"
#include "driver/gpio.h"
#include "esp_log.h"
#include "esp_rom_sys.h"
#include "freertos/task.h"

#define TAG "touch"
#define ADDR 0x2E

typedef enum { P_NONE, P_REG, P_PLAIN } proto_t;
typedef struct { int sda, scl; } pair_t;

/* 优先试的引脚对：旧接线 8/9、厂商例程 4/5，各试正反 */
static const pair_t PRIO[] = {{8, 9}, {9, 8}, {4, 5}, {5, 4}};
/* 其余候选：排除屏幕数据线 6/7/15/16/17/18、USB 19/20、串口 43/44、Flash/PSRAM 26~37 */
static const int CAND[] = {0, 1, 2, 3, 4, 5, 8, 9, 10, 11, 12, 13, 14, 21, 38, 39, 40, 41, 42, 45, 46, 47, 48};
#define NPIN ((int)(sizeof(CAND) / sizeof(CAND[0])))

static QueueHandle_t s_q;
static int s_w, s_h;
static volatile bool s_found;
static proto_t s_proto = P_NONE;
static latch_t s_latch;

bool touch_found(void) { return s_found; }
bool touch_latest(int *x, int *y) { return latch_get(&s_latch, x, y); }

static void add(char *dst, size_t cap, int pin) {
 char t[8];
 snprintf(t, sizeof t, "%d ", pin);
 strncat(dst, t, cap - strlen(dst) - 1);
}

/* 引脚电平报告。加下拉仍为高 = 外部有上拉，很可能就是触摸线；加上拉仍为低 = 被短接或被拉低 */
static void pin_report(void) {
 char up[160] = "", low[160] = "";
 for (int i = 0; i < NPIN; i++) {
  int p = CAND[i];
  gpio_config_t c = {.pin_bit_mask = 1ULL << p, .mode = GPIO_MODE_INPUT, .pull_up_en = GPIO_PULLUP_DISABLE, .pull_down_en = GPIO_PULLDOWN_ENABLE};
  gpio_config(&c); esp_rom_delay_us(300);
  if (gpio_get_level(p)) add(up, sizeof up, p);
  c.pull_up_en = GPIO_PULLUP_ENABLE; c.pull_down_en = GPIO_PULLDOWN_DISABLE;
  gpio_config(&c); esp_rom_delay_us(300);
  if (!gpio_get_level(p)) add(low, sizeof low, p);
  gpio_reset_pin(p);
 }
 ESP_LOGI(TAG, "pins HIGH even with pulldown (external pull-up): %s", up[0] ? up : "none");
 ESP_LOGI(TAG, "pins LOW even with pullup (shorted/driven low): %s", low[0] ? low : "none");
}

/* 总线卡死在低电平时所有地址都会"应答"，用两个不会被用到的地址排除这种误报（读写两个方向都查） */
static bool bus_floats(void) {
 return si2c_probe(0x7E, false) || si2c_probe(0x6F, false) || si2c_probe(0x7E, true) || si2c_probe(0x6F, true);
}

/* 反复探测，兼容休眠的芯片（第一次访问把它唤醒）。读写方向任一应答都算：CHSC6x 有的批次只应答读地址 */
static bool try_pair(int sda, int scl, int tries, int gap_ms) {
 si2c_attach(sda, scl);
 si2c_recover();
 bool ok = false;
 for (int t = 0; t < tries && !ok; t++) {
  ok = si2c_probe(ADDR, false) || si2c_probe(ADDR, true);
  if (!ok) vTaskDelay(pdMS_TO_TICKS(gap_ms));
 }
 if (ok && bus_floats()) { ESP_LOGW(TAG, "SDA=%d SCL=%d: everything ACKs, SDA stuck low", sda, scl); ok = false; }
 if (!ok) si2c_detach();
 return ok;
}

static void sweep(int sda, int scl) {
 char wl[200] = "", rl[200] = "";
 int nw = 0, nr = 0;
 si2c_attach(sda, scl);
 for (int a = 0x08; a < 0x78; a++) {
  char t[8];
  snprintf(t, sizeof t, "%02X ", a);
  if (si2c_probe((uint8_t)a, false)) { nw++; strncat(wl, t, sizeof wl - strlen(wl) - 1); }
  if (si2c_probe((uint8_t)a, true)) { nr++; strncat(rl, t, sizeof rl - strlen(rl) - 1); }
 }
 ESP_LOGI(TAG, "  SDA=%d SCL=%d idle(sda,scl)=(%d,%d) write-ACK: %s| read-ACK: %s", sda, scl, si2c_level_sda(), si2c_level_scl(),
          nw > 8 ? "(too many: SDA stuck low) " : (nw ? wl : "none "), nr > 8 ? "(too many: SDA stuck low)" : (nr ? rl : "none"));
 si2c_detach();
}

/* 厂商读法：写 0xE0 后重复起始读 3 字节。不行就退回直接读 5 字节（同系列 CHSC6x 的读法，解码未证实） */
static bool pick_protocol(void) {
 uint8_t b[5] = {0};
 for (int t = 0; t < 5; t++) {
  if (si2c_read_reg(ADDR, 0xE0, b, 3)) { s_proto = P_REG; ESP_LOGI(TAG, "protocol: write 0xE0 then read 3 (vendor). raw=%02x %02x %02x", b[0], b[1], b[2]); return true; }
  vTaskDelay(pdMS_TO_TICKS(3));
 }
 for (int t = 0; t < 5; t++) {
  if (si2c_read_plain(ADDR, b, 5)) { s_proto = P_PLAIN; ESP_LOGW(TAG, "protocol: plain read 5 (decode unverified). raw=%02x %02x %02x %02x %02x", b[0], b[1], b[2], b[3], b[4]); return true; }
  vTaskDelay(pdMS_TO_TICKS(3));
 }
 return false;
}

static bool accept(int sda, int scl) {
 ESP_LOGI(TAG, "address 0x%02X answers: SDA=GPIO%d SCL=GPIO%d", ADDR, sda, scl);
 if (pick_protocol()) return true;
 ESP_LOGW(TAG, "address answers but data read failed, continue scanning");
 si2c_detach();
 return false;
}

static bool scan_round(int round) {
 for (size_t k = 0; k < sizeof PRIO / sizeof PRIO[0]; k++)
  if (try_pair(PRIO[k].sda, PRIO[k].scl, 25, 3) && accept(PRIO[k].sda, PRIO[k].scl)) return true;
 for (int i = 0; i < NPIN; i++)
  for (int j = 0; j < NPIN; j++) {
   if (i == j) continue;
   if (try_pair(CAND[i], CAND[j], 3, 2) && accept(CAND[i], CAND[j])) return true;
  }
 if (round == 1)
  for (size_t k = 0; k < sizeof PRIO / sizeof PRIO[0]; k++) sweep(PRIO[k].sda, PRIO[k].scl);
 return false;
}

/* 返回触点数，总线失败返回 -1 */
static int read_point(uint8_t raw[5], int *x, int *y) {
 int n;
 if (s_proto == P_REG) {
  if (!si2c_read_reg(ADDR, 0xE0, raw, 3)) return -1;
  n = raw[0] & 0x03;
  *x = ((raw[0] & 0x40) << 2) | raw[1];
  *y = ((raw[0] & 0x80) << 1) | raw[2];
 } else {
  if (!si2c_read_plain(ADDR, raw, 5)) return -1;
  n = raw[0] == 1 ? 1 : 0;
  *x = raw[2]; *y = raw[4];
 }
 if (*x >= s_w) *x = s_w - 1;
 if (*y >= s_h) *y = s_h - 1;
 return n;
}

static void touch_task(void *arg) {
 bool was_down = false;
 int fail = 0, idle = 0, round = 0, polls = 0;
 for (;;) {
  if (!s_found) {
   ESP_LOGI(TAG, "scan round %d: keep a finger pressed on the screen", ++round);
   if (round == 1) pin_report();
   if (!scan_round(round)) { ESP_LOGW(TAG, "touch chip 0x2E not found on any pin pair, retry in 2s"); vTaskDelay(pdMS_TO_TICKS(2000)); continue; }
   s_found = true; fail = 0;
  }
  uint8_t raw[5] = {0};
  int x = 0, y = 0, n = read_point(raw, &x, &y);
  if (n < 0) {
   if (++fail > 100) { ESP_LOGW(TAG, "touch lost, rescanning"); s_found = false; si2c_detach(); }
   vTaskDelay(pdMS_TO_TICKS(10));
   continue;
  }
  fail = 0;
  if (n > 0) {
   latch_set(&s_latch, true, x, y);
   if (s_q) { touch_point_t p = {.x = (uint16_t)x, .y = (uint16_t)y, .down = true}; xQueueSend(s_q, &p, 0); }
   if (!was_down || ++polls % 10 == 0) ESP_LOGI(TAG, "touch x=%d y=%d raw=%02x %02x %02x %02x %02x", x, y, raw[0], raw[1], raw[2], raw[3], raw[4]);
  } else if (was_down) {
   latch_set(&s_latch, false, 0, 0);
   if (s_q) { touch_point_t p = {.x = 0, .y = 0, .down = false}; xQueueSend(s_q, &p, 0); }
   ESP_LOGI(TAG, "touch up");
  } else if (++idle % 300 == 0) {
   ESP_LOGI(TAG, "touch idle raw=%02x %02x %02x %02x %02x", raw[0], raw[1], raw[2], raw[3], raw[4]);
  }
  was_down = n > 0;
  vTaskDelay(pdMS_TO_TICKS(10));
 }
}

void touch_start(QueueHandle_t q, int width, int height) {
 s_q = q; s_w = width; s_h = height;
 xTaskCreate(touch_task, "touch", 6144, NULL, 5, NULL);
}
