#include "task_flow.h"
void task_flow_init(task_flow_t *f, size_t count) {
    *f = (task_flow_t){.screen=TASK_CARDS, .card_count=count};
}
bool task_flow_swipe(task_flow_t *f, int direction) {
    if(f->screen!=TASK_CARDS || !f->card_count || !direction) return false;
    if(direction>0) { if(f->selected+1>=f->card_count) return false; ++f->selected; }
    else { if(!f->selected) return false; --f->selected; }
    return true;
}
bool task_flow_start(task_flow_t *f, uint32_t seconds, uint64_t now) {
    if(f->screen!=TASK_CARDS || !f->card_count || seconds<60 || seconds>14400) return false;
    f->remaining=seconds; f->anchor_ms=now; f->screen=TASK_FOCUS_RUNNING; return true;
}
void task_flow_tick(task_flow_t *f, uint64_t now) {
    if(f->screen!=TASK_FOCUS_RUNNING || now<f->anchor_ms) return;
    uint64_t elapsed=(now-f->anchor_ms)/1000;
    if(elapsed>=f->remaining) { f->remaining=0; f->screen=TASK_FOCUS_CONFIRM; }
    else { f->remaining-=(uint32_t)elapsed; f->anchor_ms+=elapsed*1000; }
}
bool task_flow_pause(task_flow_t *f, uint64_t now) {
    task_flow_tick(f,now);
    if(f->screen!=TASK_FOCUS_RUNNING) return false;
    f->screen=TASK_FOCUS_PAUSED; return true;
}
bool task_flow_resume(task_flow_t *f, uint64_t now) {
    if(f->screen!=TASK_FOCUS_PAUSED) return false;
    f->anchor_ms=now; f->screen=TASK_FOCUS_RUNNING; return true;
}
bool task_flow_finish(task_flow_t *f) {
    if(f->screen!=TASK_FOCUS_RUNNING && f->screen!=TASK_FOCUS_PAUSED) return false;
    f->screen=TASK_FOCUS_CONFIRM; return true;
}
bool task_flow_back(task_flow_t *f) {
    if(f->screen!=TASK_FOCUS_CONFIRM) return false;
    f->screen=TASK_CARDS; return true;
}
