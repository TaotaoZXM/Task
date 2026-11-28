#include "ui.h"
#include <stdio.h>
#include <string.h>
#include "flower.h"
#include "pointer.h"
#include "task_font_ext.h"
#include "net.h"

#define W 368
#define PAD 32               /* 左右内边距：圆角约 52px，内容留在安全区内 */
#define CW (W - 2 * PAD)    /* 内容宽度 304 */
#define ACCENT 0xcbf53a
#define FOCUS_SECONDS 1500   /* 25 分钟 */
#define MAX_FLOWERS 99
#define SHOWN_FLOWERS 20     /* 卡片上最多画两排，文字里显示真实数量 */
#define FLOWERS_PER_ROW 10

typedef enum { ACT_START = 1, ACT_PAUSE, ACT_RESUME, ACT_FINISH, ACT_BACK, ACT_PREV, ACT_NEXT, ACT_PROGRESS, ACT_DONE } action_t;

static task_flow_t flow;
static lv_obj_t *root, *clock_label, *clock_arc;
static uint64_t (*now_ms)(void);
static swipe_t swipe;
static int last_x, last_y;

static void render(void);

static lv_obj_t *text(lv_obj_t *parent, const char *value, int x, int y, int width, const lv_font_t *font, uint32_t color) {
 lv_obj_t *o = lv_label_create(parent);
 lv_label_set_text(o, value);
 lv_obj_set_pos(o, x, y);
 lv_obj_set_width(o, width);
 lv_label_set_long_mode(o, LV_LABEL_LONG_WRAP);
 lv_obj_set_style_text_font(o, font, 0);
 lv_obj_set_style_text_color(o, lv_color_hex(color), 0);
 return o;
}
static void centered(lv_obj_t *o) { lv_obj_set_style_text_align(o, LV_TEXT_ALIGN_CENTER, 0); }

static void refresh_clock(void) {
 if (!clock_label) return;
 char v[16];
 snprintf(v, sizeof v, "%02lu:%02lu", (unsigned long)flow.remaining / 60, (unsigned long)flow.remaining % 60);
 lv_label_set_text(clock_label, v);
 if (clock_arc) lv_arc_set_value(clock_arc, (int)flow.remaining);
}

static void do_action(action_t a) {
 const int sel = (int)flow.selected;
 switch (a) {
  case ACT_START: if (flow.screen == TASK_CARDS && !device_cards()[sel].done) task_flow_start(&flow, FOCUS_SECONDS, now_ms()); break;
  case ACT_PAUSE: task_flow_pause(&flow, now_ms()); break;
  case ACT_RESUME: task_flow_resume(&flow, now_ms()); break;
  case ACT_FINISH: task_flow_tick(&flow, now_ms()); task_flow_finish(&flow); break;
  case ACT_BACK: task_flow_back(&flow); break;
  case ACT_PREV:
  case ACT_NEXT: {
   const int n = device_card_count();
   if (flow.screen == TASK_CARDS && n > 1) {
    flow.selected = (flow.selected + 1) % (size_t)n;
   }
   break;
  }
  case ACT_PROGRESS:
   if (flow.screen == TASK_CARDS && !device_cards()[sel].done) device_net_report(DEVICE_ACTION_PROGRESS, device_cards()[sel].id);
   break;
  case ACT_DONE:
   if (flow.screen == TASK_CARDS) device_net_report(device_cards()[sel].done ? DEVICE_ACTION_REOPEN : DEVICE_ACTION_DONE, device_cards()[sel].id);
   break;
 }
 render();
}
/* 按钮和滑动都异步执行：动作里会删除并重建控件，不能在触摸处理途中做 */
static void action_async(void *p) { do_action((action_t)(intptr_t)p); }
static void request(action_t a) { lv_async_call(action_async, (void *)(intptr_t)a); }
static void clicked(lv_event_t *e) { request((action_t)(intptr_t)lv_event_get_user_data(e)); }

static lv_obj_t *card_button(lv_obj_t *parent, const char *caption, int x, int y, int width, int height, action_t a, bool primary, bool enabled) {
 lv_obj_t *b = lv_button_create(parent);
 lv_obj_set_pos(b, x, y);
 lv_obj_set_size(b, width, height);
 lv_obj_set_style_radius(b, 14, 0);
 lv_obj_set_style_shadow_width(b, 0, 0);
 lv_obj_set_style_bg_color(b, lv_color_hex(primary ? ACCENT : 0xeeeeeb), 0);
 lv_obj_set_style_bg_color(b, lv_color_hex(primary ? 0xb9e523 : 0xdcdcd8), LV_STATE_PRESSED);
 lv_obj_set_style_border_width(b, primary ? 0 : 1, 0);
 lv_obj_set_style_border_color(b, lv_color_hex(0xe2e2df), 0);
 lv_obj_t *l = lv_label_create(b);
 lv_label_set_text(l, caption);
 lv_obj_set_style_text_font(l, &task_ui_25, 0);
 lv_obj_set_style_text_color(l, lv_color_hex(primary ? 0x1b2809 : 0x444444), 0);
 lv_obj_center(l);
 if (enabled) lv_obj_add_event_cb(b, clicked, LV_EVENT_CLICKED, (void *)(intptr_t)a);
 else { lv_obj_remove_flag(b, LV_OBJ_FLAG_CLICKABLE); lv_obj_set_style_opa(b, LV_OPA_40, 0); }
 return b;
}

static lv_obj_t *bar_button(const char *caption, int x, int y, int width, int height, action_t a) {
 lv_obj_t *b = card_button(root, caption, x, y, width, height, a, false, true);
 lv_obj_t *l = lv_obj_get_child(b, 0);
 lv_obj_set_style_text_font(l, &task_ui_16, 0);
 return b;
}

static void page_dots(int center_x, int y) {
 const int dot = 8, gap = 8, wide = 22;
 const int n = device_card_count();
 if (n <= 1) return;
 int x = center_x - ((n - 1) * (dot + gap) + wide) / 2;
 for (int i = 0; i < n; i++) {
  bool on = i == (int)flow.selected;
  lv_obj_t *d = lv_obj_create(root);
  lv_obj_remove_flag(d, LV_OBJ_FLAG_CLICKABLE | LV_OBJ_FLAG_SCROLLABLE);
  lv_obj_set_pos(d, x, y);
  lv_obj_set_size(d, on ? wide : dot, dot);
  lv_obj_set_style_radius(d, dot / 2, 0);
  lv_obj_set_style_border_width(d, 0, 0);
  lv_obj_set_style_pad_all(d, 0, 0);
  lv_obj_set_style_bg_color(d, lv_color_hex(on ? ACCENT : 0xd9d9d5), 0);
  x += (on ? wide : dot) + gap;
 }
}

static void draw_flowers(lv_obj_t *card, int count, bool dim) {
 const lv_image_dsc_t *img = flower_img();
 if (!img) return;
 int shown = count < SHOWN_FLOWERS ? count : SHOWN_FLOWERS;
 for (int i = 0; i < shown; i++) {
  lv_obj_t *f = lv_image_create(card);
  lv_image_set_src(f, img);
  lv_obj_set_pos(f, PAD + (i % FLOWERS_PER_ROW) * 28, 226 + (i / FLOWERS_PER_ROW) * 28);
  lv_obj_remove_flag(f, LV_OBJ_FLAG_CLICKABLE);
  if (dim) lv_obj_set_style_opa(f, LV_OPA_40, 0);
 }
}

static void render_cards(void) {
 const int sel = (int)flow.selected;
 const device_card_t *t = &device_cards()[sel];
 const bool dn = t->done;
 lv_obj_t *card = root;   /* 铺满整个画面，不画外框 */
 text(card, t->scene, PAD, 24, 120, &task_ui_16, 0x888888);
 lv_obj_set_style_text_align(text(card, t->priority, W - PAD - 140, 24, 140, &task_ui_16, 0x888888), LV_TEXT_ALIGN_RIGHT, 0);
 lv_obj_t *title = text(card, t->title, PAD, 58, CW, &task_ui_25, dn ? 0x999999 : 0x333333);
 lv_label_set_long_mode(title, LV_LABEL_LONG_DOT);
 lv_obj_set_height(title, 68);   /* 最多两行，超出用省略号 */
 text(card, dn ? "已完成" : t->deadline, PAD, 140, CW, &task_ui_16, dn ? ACCENT : 0x888888);
 char v[48];
 snprintf(v, sizeof v, "小红花 %u 朵", t->flowers);
 text(card, v, PAD, 196, CW, &task_ui_16, 0x777777);
 draw_flowers(card, t->flowers, dn);
 card_button(card, "专注", PAD, 318, 96, 60, ACT_START, true, !dn);
 card_button(card, "进展", PAD + 104, 318, 96, 60, ACT_PROGRESS, false, !dn);
 card_button(card, dn ? "重开" : "完成", PAD + 208, 318, 96, 60, ACT_DONE, false, true);
 page_dots(W / 2, 394);
 const char *praise = device_praise();
 centered(text(root, praise && praise[0] ? praise : "左右滑动，任选一件", PAD, 408, CW, &task_ui_16, 0x888888));
}

static void render_focus(void) {
 const device_card_t *t = &device_cards()[flow.selected];
 centered(text(root, t->title, PAD, 58, CW, &task_ui_25, 0x333333));
 centered(text(root, t->scene, PAD, 100, CW, &task_ui_16, 0x888888));
 clock_arc = lv_arc_create(root);
 lv_obj_set_pos(clock_arc, 82, 142);
 lv_obj_set_size(clock_arc, 204, 204);
 lv_arc_set_rotation(clock_arc, 270);
 lv_arc_set_bg_angles(clock_arc, 0, 360);
 lv_arc_set_range(clock_arc, 0, FOCUS_SECONDS);
 lv_obj_remove_style(clock_arc, NULL, LV_PART_KNOB);
 lv_obj_remove_flag(clock_arc, LV_OBJ_FLAG_CLICKABLE);
 lv_obj_set_style_arc_width(clock_arc, 3, LV_PART_MAIN);
 lv_obj_set_style_arc_color(clock_arc, lv_color_hex(0xe7e7e3), LV_PART_MAIN);
 lv_obj_set_style_arc_width(clock_arc, 3, LV_PART_INDICATOR);
 lv_obj_set_style_arc_color(clock_arc, lv_color_hex(ACCENT), LV_PART_INDICATOR);
 clock_label = text(root, "", 84, 220, 200, &lv_font_montserrat_48, 0x333333);
 centered(clock_label);
 refresh_clock();
 const char *caption = flow.screen == TASK_FOCUS_RUNNING ? "专注中" : flow.screen == TASK_FOCUS_PAUSED ? "已暂停" : "本次专注已结束";
 centered(text(root, caption, 79, 292, 210, &task_ui_16, 0x888888));
 if (flow.screen == TASK_FOCUS_CONFIRM) {
  bar_button("返回任务卡", PAD, 366, CW, 52, ACT_BACK);
 } else {
  bool paused = flow.screen == TASK_FOCUS_PAUSED;
  bar_button(paused ? "继续" : "暂停", PAD, 366, 146, 52, paused ? ACT_RESUME : ACT_PAUSE);
  bar_button("结束专注", PAD + 158, 366, 146, 52, ACT_FINISH);
 }
}

static void render(void) {
 clock_label = clock_arc = NULL;
 lv_obj_clean(root);
 if (flow.screen == TASK_CARDS) render_cards();
 else render_focus();
}

static void tick_cb(lv_timer_t *t) {
 (void)t;
 task_screen_t before = flow.screen;
 uint32_t rem = flow.remaining;
 task_flow_tick(&flow, now_ms());
 if (flow.screen != before) render();
 else if (rem != flow.remaining) refresh_clock();
}

void ui_init(lv_obj_t *screen, uint64_t (*now)(void)) {
 now_ms = now;
 root = screen;
 task_flow_init(&flow, (size_t)device_card_count());
 lv_obj_set_style_bg_color(root, lv_color_white(), 0);
 lv_obj_set_style_pad_all(root, 0, 0);
 lv_obj_remove_flag(root, LV_OBJ_FLAG_SCROLLABLE);
 render();
 lv_timer_create(tick_cb, 200, NULL);
}

void ui_pointer_read(lv_indev_t *indev, lv_indev_data_t *data, bool down, int x, int y) {
 if (down) { last_x = x; last_y = y; }
 int dir = swipe_update(&swipe, down, x, y);
 if (dir && flow.screen == TASK_CARDS) {
  lv_indev_wait_release(indev);   /* 这次按压算滑动，不再触发按钮点击 */
  request(dir > 0 ? ACT_NEXT : ACT_PREV);
 }
 data->state = down ? LV_INDEV_STATE_PRESSED : LV_INDEV_STATE_RELEASED;
 data->point.x = last_x;
 data->point.y = last_y;
}

/* 预防措施：把 LVGL 局部刷新区域对齐成偶数起点、奇数终点（screen-test 实机就是这样画的）。
 * 厂商 LVGL 例程不做这一步也能显示，所以这不是已证实的硬件要求；若发现画面边缘错位，先看这里。 */
void ui_round_area(lv_event_t *e) {
 lv_area_t *a = lv_event_get_param(e);
 a->x1 &= ~1; a->y1 &= ~1;
 a->x2 |= 1; a->y2 |= 1;
}

void ui_get_state(ui_state_t *out) {
 out->screen = flow.screen;
 out->selected = (int)flow.selected;
 for (int i = 0; i < UI_TASK_COUNT && i < device_card_count(); i++) {
  out->flowers[i] = device_cards()[i].flowers;
  out->done[i] = device_cards()[i].done;
 }
 out->remaining = flow.remaining;
}
