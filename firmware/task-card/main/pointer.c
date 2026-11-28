#include "pointer.h"
#include <stdlib.h>

int swipe_update(swipe_t *s, bool down, int x, int y) {
 if (!down) { s->down = false; s->fired = false; return 0; }
 if (!s->down) { s->down = true; s->fired = false; s->x0 = x; s->y0 = y; return 0; }
 if (s->fired) return 0;
 int dx = x - s->x0, dy = y - s->y0;
 if (abs(dx) >= SWIPE_MIN_DX && abs(dx) * 2 > abs(dy) * 3) {
  s->fired = true;
  return dx < 0 ? 1 : -1;
 }
 return 0;
}

void latch_set(latch_t *l, bool down, int x, int y) {
 if (down) { l->x = x; l->y = y; l->pending = true; }
 l->down = down;
}

bool latch_get(latch_t *l, int *x, int *y) {
 *x = l->x; *y = l->y;
 bool d = l->down || l->pending;
 l->pending = false;
 return d;
}
