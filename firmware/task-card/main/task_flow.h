#pragma once
#include <stdbool.h>
#include <stdint.h>
#include <stddef.h>
typedef enum { TASK_CARDS, TASK_FOCUS_RUNNING, TASK_FOCUS_PAUSED, TASK_FOCUS_CONFIRM } task_screen_t;
typedef struct {
    task_screen_t screen;
    size_t card_count, selected;
    uint32_t remaining;
    uint64_t anchor_ms;
} task_flow_t;
void task_flow_init(task_flow_t *flow, size_t card_count);
bool task_flow_swipe(task_flow_t *flow, int direction);
bool task_flow_start(task_flow_t *flow, uint32_t seconds, uint64_t now_ms);
void task_flow_tick(task_flow_t *flow, uint64_t now_ms);
bool task_flow_pause(task_flow_t *flow, uint64_t now_ms);
bool task_flow_resume(task_flow_t *flow, uint64_t now_ms);
bool task_flow_finish(task_flow_t *flow);
bool task_flow_back(task_flow_t *flow);
