#include "flower.h"
#include <math.h>
#include <string.h>
#include "esp_heap_caps.h"

/* 五瓣红花 + 黄色花心。在 4 倍超采样下判断每个像素，再平均成抗锯齿的透明度。 */
static uint8_t *s_buf;
static lv_image_dsc_t s_dsc;

static int inside(float x, float y, int *core) {
 /* 坐标以花心为原点，半径 1 对应图标半边 */
 float r = sqrtf(x * x + y * y);
 *core = r < 0.22f;
 if (*core) return 1;
 float a = atan2f(y, x);
 for (int i = 0; i < 5; i++) {
  float pa = -1.5707963f + i * 1.2566371f;   /* 第 i 片花瓣的方向，第一片朝上 */
  float cx = 0.52f * cosf(pa), cy = 0.52f * sinf(pa);
  float dx = x - cx, dy = y - cy;
  if (dx * dx + dy * dy < 0.40f * 0.40f) return 1;
 }
 (void)a;
 return 0;
}

void flower_init(void) {
 const int n = FLOWER_PX, ss = 4;
 const size_t color_bytes = (size_t)n * n * 2, alpha_bytes = (size_t)n * n;
 s_buf = heap_caps_malloc(color_bytes + alpha_bytes, MALLOC_CAP_8BIT);
 if (!s_buf) return;
 uint16_t *col = (uint16_t *)s_buf;
 uint8_t *alp = s_buf + color_bytes;
 for (int py = 0; py < n; py++)
  for (int px = 0; px < n; px++) {
   int cov = 0, core_n = 0;
   for (int sy = 0; sy < ss; sy++)
    for (int sx = 0; sx < ss; sx++) {
     float x = ((px + (sx + 0.5f) / ss) / n - 0.5f) * 2.0f;
     float y = ((py + (sy + 0.5f) / ss) / n - 0.5f) * 2.0f;
     int core;
     if (inside(x, y, &core)) { cov++; core_n += core; }
    }
   float core_frac = cov ? (float)core_n / cov : 0;
   /* 花瓣 #d8323a，花心 #ffd23f */
   int r = (int)(0xd8 + (0xff - 0xd8) * core_frac), g = (int)(0x32 + (0xd2 - 0x32) * core_frac), b = (int)(0x3a + (0x3f - 0x3a) * core_frac);
   col[py * n + px] = (uint16_t)(((r & 0xF8) << 8) | ((g & 0xFC) << 3) | (b >> 3));
   alp[py * n + px] = (uint8_t)(cov * 255 / (ss * ss));
  }
 memset(&s_dsc, 0, sizeof s_dsc);
 s_dsc.header.magic = LV_IMAGE_HEADER_MAGIC;
 s_dsc.header.cf = LV_COLOR_FORMAT_RGB565A8;
 s_dsc.header.w = n;
 s_dsc.header.h = n;
 s_dsc.header.stride = n * 2;
 s_dsc.data_size = color_bytes + alpha_bytes;
 s_dsc.data = s_buf;
}

const lv_image_dsc_t *flower_img(void) { return s_buf ? &s_dsc : NULL; }
