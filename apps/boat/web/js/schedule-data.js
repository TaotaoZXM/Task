/* 示例数据，不是 8898 真数据。
   稿内「今天」锁定为 2026-11-30（周一）Asia/Shanghai。
   现有字段对齐 8898：长任务 weekTasks（scenario / project / blocks[] / dependsOn），
   短任务 todo（title / scenario / project / deadline / important / plan / dependsOn / createdAt），
   循环 repeatTasks（startDay / repeatDays / occurrencePlans）。
   下列为方案提出的新字段，现有产品里没有，DESIGN.md 会单独标出：
   - scheduledOn：短任务被安排到哪一天，和 deadline、createdAt 分开
   - anchorId / anchorBlockId：短任务挂在哪件长任务、哪一段上（不是前置关系）
*/
(function (global) {
  "use strict";

  var TODAY = "2026-11-30";
  var WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];

  function pad(n) { return String(n).padStart(2, "0"); }

  function fromKey(value) {
    var p = String(value).split("-");
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]), 12, 0, 0);
  }

  function toKey(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  function addDays(value, n) {
    var d = fromKey(value);
    d.setDate(d.getDate() + n);
    return toKey(d);
  }

  function diffDays(a, b) {
    return Math.round((fromKey(b) - fromKey(a)) / 86400000);
  }

  function daysIn(start, end) {
    var out = [];
    if (!start || !end || start > end) return out;
    var cur = start;
    while (cur <= end) {
      out.push(cur);
      cur = addDays(cur, 1);
    }
    return out;
  }

  function weekday(value) {
    return WEEKDAYS[fromKey(value).getDay()];
  }

  function formatDay(value, opts) {
    var d = fromKey(value);
    var text = (d.getMonth() + 1) + "月" + d.getDate() + "日";
    if (opts && opts.week) text += " 周" + weekday(value);
    if (value === TODAY) text += " · 今天";
    return text;
  }

  function formatRange(start, end) {
    if (!start) return "未安排";
    if (!end || start === end) return formatDay(start);
    var a = fromKey(start), b = fromKey(end);
    if (a.getMonth() === b.getMonth()) return (a.getMonth() + 1) + "月" + a.getDate() + "–" + b.getDate() + "日";
    return (a.getMonth() + 1) + "月" + a.getDate() + "日–" + (b.getMonth() + 1) + "月" + b.getDate() + "日";
  }

  function deepClone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function seedLongs() {
    return [
      {
        id: "week_visa",
        title: "日本签证材料",
        scenario: "life",
        createdAt: "2026-11-14T09:12:00+08:00",
        dependsOn: [],
        blocks: [
          {
            id: "wb_visa_1",
            title: "准备材料",
            startDay: "2026-11-16",
            endDay: "2026-11-20",
            checks: {
              "2026-11-16": true,
              "2026-11-17": true,
              "2026-11-18": true,
              "2026-11-19": true,
              "2026-11-20": true
            }
          }
        ]
      },
      {
        id: "week_proposal",
        title: "客户提案撰写",
        scenario: "work",
        project: "客户 A",
        createdAt: "2026-11-22T18:40:00+08:00",
        deadline: "2026-12-03T18:00:00",
        dependsOn: [],
        blocks: [
          {
            id: "wb_prop_1",
            title: "初稿",
            startDay: "2026-11-23",
            endDay: "2026-11-27",
            checks: {
              "2026-11-23": true,
              "2026-11-24": true,
              "2026-11-25": true,
              "2026-11-26": true,
              "2026-11-27": true
            }
          },
          {
            id: "wb_prop_2",
            title: "内审修改",
            startDay: "2026-12-01",
            endDay: "2026-12-03",
            checks: {
              "2026-12-01": false,
              "2026-12-02": false,
              "2026-12-03": false
            }
          }
        ]
      },
      {
        id: "week_parents",
        title: "爸妈来上海",
        scenario: "life",
        createdAt: "2026-11-20T21:05:00+08:00",
        dependsOn: [],
        blocks: [
          {
            id: "wb_par_1",
            title: "接机和安顿",
            startDay: "2026-11-28",
            endDay: "2026-11-29",
            checks: { "2026-11-28": true, "2026-11-29": true }
          },
          {
            id: "wb_par_2",
            title: "陪逛和聚餐",
            startDay: "2026-11-30",
            endDay: "2026-12-02",
            checks: { "2026-11-30": false, "2026-12-01": false, "2026-12-02": false }
          }
        ]
      },
      {
        id: "week_invoice",
        title: "报销发票整理",
        scenario: "work",
        project: "行政",
        createdAt: "2026-11-30T10:18:00+08:00",
        dependsOn: [],
        blocks: [
          {
            id: "wb_inv_1",
            title: "收集与分类",
            startDay: "2026-11-30",
            endDay: "2026-12-04",
            checks: {
              "2026-11-30": false,
              "2026-12-01": false,
              "2026-12-02": false,
              "2026-12-03": false,
              "2026-12-04": false
            }
          }
        ]
      },
      {
        id: "week_close",
        title: "年底关账",
        scenario: "work",
        project: "行政",
        createdAt: "2026-11-29T16:02:00+08:00",
        deadline: "2026-12-11T18:00:00",
        dependsOn: ["week_invoice"],
        blocks: [
          {
            id: "wb_close_1",
            title: "对账和报送",
            startDay: "2026-12-03",
            endDay: "2026-12-06",
            checks: {
              "2026-12-03": false,
              "2026-12-04": false,
              "2026-12-05": false,
              "2026-12-06": false
            }
          }
        ]
      },
      {
        id: "week_kitchen",
        title: "厨房翻新咨询",
        scenario: "life",
        createdAt: "2026-11-25T20:11:00+08:00",
        dependsOn: ["week_parents"],
        blocks: [
          {
            id: "wb_kit_1",
            title: "量房和比价",
            startDay: "2026-12-04",
            endDay: "2026-12-06",
            checks: {
              "2026-12-04": false,
              "2026-12-05": false,
              "2026-12-06": false
            }
          }
        ]
      }
    ];
  }

  function seedShorts() {
    return [
      {
        id: "short_passport",
        title: "更新护照复印件",
        scenario: "life",
        createdAt: "2026-11-21T11:04:00+08:00",
        deadline: "",
        important: false,
        dependsOn: [],
        scheduledOn: null,
        anchorId: null,
        anchorBlockId: null
      },
      {
        id: "short_receipts",
        title: "找齐上月发票",
        scenario: "work",
        project: "行政",
        createdAt: "2026-11-24T09:40:00+08:00",
        deadline: "",
        important: false,
        dependsOn: [],
        scheduledOn: "2026-11-30",
        anchorId: "week_invoice",
        anchorBlockId: "wb_inv_1"
      },
      {
        id: "short_data",
        title: "收集客户数据",
        scenario: "work",
        project: "客户 A",
        createdAt: "2026-11-26T14:22:00+08:00",
        deadline: "2026-11-28T18:00:00",
        important: true,
        dependsOn: [],
        scheduledOn: "2026-11-28",
        anchorId: "week_proposal",
        anchorBlockId: "wb_prop_1"
      },
      {
        id: "short_agenda",
        title: "回客户确认议程",
        scenario: "work",
        project: "客户 A",
        createdAt: "2026-11-27T09:16:00+08:00",
        deadline: "2026-11-30T18:00:00",
        important: false,
        dependsOn: ["short_data"],
        scheduledOn: "2026-11-30",
        anchorId: "week_proposal",
        anchorBlockId: null
      },
      {
        id: "short_invite",
        title: "发送内审邀请",
        scenario: "work",
        project: "客户 A",
        createdAt: "2026-11-28T19:05:00+08:00",
        deadline: "2026-12-01T12:00:00",
        important: false,
        dependsOn: ["short_review"],
        scheduledOn: "2026-11-29",
        anchorId: "week_proposal",
        anchorBlockId: "wb_prop_2"
      },
      {
        id: "short_gift",
        title: "买新年礼物",
        scenario: "life",
        createdAt: "2026-11-29T16:48:00+08:00",
        deadline: "",
        important: false,
        dependsOn: [],
        scheduledOn: null,
        anchorId: null,
        anchorBlockId: null
      },
      {
        id: "short_review",
        title: "约设计评审",
        scenario: "work",
        project: "客户 A",
        createdAt: "2026-11-30T11:02:00+08:00",
        deadline: "2026-12-02T18:00:00",
        important: true,
        dependsOn: ["short_data"],
        scheduledOn: "2026-11-30",
        anchorId: "week_proposal",
        anchorBlockId: null
      },
      {
        id: "short_flowers",
        title: "订一束花",
        scenario: "life",
        createdAt: "2026-11-30T08:20:00+08:00",
        deadline: "",
        important: false,
        dependsOn: [],
        scheduledOn: "2026-11-30",
        anchorId: "week_parents",
        anchorBlockId: "wb_par_2"
      },
      {
        id: "short_taxi",
        title: "预约回程车",
        scenario: "life",
        createdAt: "2026-11-27T21:33:00+08:00",
        deadline: "2026-12-02T21:00:00",
        important: false,
        dependsOn: [],
        scheduledOn: "2026-12-02",
        anchorId: "week_parents",
        anchorBlockId: "wb_par_2"
      },
      {
        id: "short_room",
        title: "确认会议室",
        scenario: "work",
        project: "客户 A",
        createdAt: "2026-11-29T10:08:00+08:00",
        deadline: "2026-12-03T10:00:00",
        important: false,
        dependsOn: ["short_review"],
        scheduledOn: null,
        anchorId: "week_proposal",
        anchorBlockId: "wb_prop_2"
      },
      {
        id: "short_submit",
        title: "提交提案终稿",
        scenario: "work",
        project: "客户 A",
        createdAt: "2026-11-30T15:40:00+08:00",
        deadline: "2026-12-04T18:00:00",
        important: true,
        dependsOn: ["week_proposal"],
        scheduledOn: "2026-12-04",
        anchorId: "week_proposal",
        anchorBlockId: "wb_prop_2"
      }
    ];
  }

  function seedRepeats() {
    return [
      {
        id: "repeat_stretch",
        title: "每晚拉伸",
        scenario: "life",
        startDay: "2026-11-27",
        repeatDays: 21,
        dependsOn: [],
        occurrencePlans: {},
        doneDays: ["2026-11-27", "2026-11-28", "2026-11-29"]
      }
    ];
  }

  function seedDone() {
    return [
      { id: "done_meeting", title: "客户会议材料", scenario: "work", project: "客户 A", completed: "2026-11-25T17:40:00+08:00" },
      { id: "done_room", title: "整理房间", scenario: "life", completed: "2026-11-28T20:15:00+08:00" },
      { id: "done_report", title: "写完周报", scenario: "work", project: "行政", completed: "2026-11-30T16:10:00+08:00" }
    ];
  }

  function seed() {
    return {
      longs: seedLongs(),
      shorts: seedShorts(),
      repeats: seedRepeats(),
      done: seedDone()
    };
  }

  function titleOf(state, id) {
    var i, item;
    for (i = 0; i < state.longs.length; i++) if (state.longs[i].id === id) return state.longs[i].title;
    for (i = 0; i < state.shorts.length; i++) if (state.shorts[i].id === id) return state.shorts[i].title;
    for (i = 0; i < state.repeats.length; i++) if (state.repeats[i].id === id) return state.repeats[i].title;
    return id;
  }

  function find(state, id) {
    var i;
    for (i = 0; i < state.longs.length; i++) if (state.longs[i].id === id) return { kind: "long", item: state.longs[i] };
    for (i = 0; i < state.shorts.length; i++) if (state.shorts[i].id === id) return { kind: "short", item: state.shorts[i] };
    for (i = 0; i < state.repeats.length; i++) if (state.repeats[i].id === id || id.indexOf(state.repeats[i].id + ":") === 0) {
      return { kind: "repeat", item: state.repeats[i], occurrenceDay: id.split(":")[1] || null };
    }
    return null;
  }

  function esc(text) {
    return String(text || "").replace(/[&<>"']/g, function (ch) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch];
    });
  }

    global.UploopSchedule = global.UploopSchedule || {};
  global.UploopSchedule.esc = esc;
  global.UploopSchedule.TODAY = TODAY;
  global.UploopSchedule.WEEKDAYS = WEEKDAYS;
  global.UploopSchedule.pad = pad;
  global.UploopSchedule.fromKey = fromKey;
  global.UploopSchedule.toKey = toKey;
  global.UploopSchedule.addDays = addDays;
  global.UploopSchedule.diffDays = diffDays;
  global.UploopSchedule.daysIn = daysIn;
  global.UploopSchedule.weekday = weekday;
  global.UploopSchedule.formatDay = formatDay;
  global.UploopSchedule.formatRange = formatRange;
  global.UploopSchedule.deepClone = deepClone;
  global.UploopSchedule.seed = seed;
  global.UploopSchedule.titleOf = titleOf;
  global.UploopSchedule.find = find;
})(window);
