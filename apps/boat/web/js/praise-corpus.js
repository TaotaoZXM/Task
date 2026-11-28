/* Encouragement corpus. Data only: edit or add lines here, praise.js picks from them at random.
   Placeholders (a line is skipped when its value is unknown): {title} task name, {n} tasks finished today,
   {k} steps done, {total} steps in the plan, {left} steps remaining, {name} the user's name. */
(function () {
  "use strict";
  const B = (window.Task = window.Task || {});
  B.praiseCorpus = {
    /* a step of a checklist was ticked, the task is not finished yet */
    step: [
      "又往前一步，节奏很稳。",
      "这一步搞定了，继续保持。",
      "漂亮，一步一步来，终点会到的。",
      "进度条又长了一截，看得见的进步。",
      "不用一口气做完，你已经在路上了。",
      "「{title}」又前进一格，干得好。",
      "这一步不简单，你做到了。",
      "稳稳地推进，我都替你开心。",
      "一小步也算数，今天的你很靠谱。",
      "又清掉一步，脑子里的负担轻了一点吧。",
      "这样一步步拆开做，再大的事也变小了。",
      "{k}/{total} 了，每一步都算数。",
      "还剩 {left} 步，慢慢来，不着急。",
      "你现在状态不错，继续。",
      "推进了一点，就比刚才的自己多走一步。"
    ],
    stepFirst: [
      "第一步迈出去了，最难的部分已经过去。",
      "开始了就是胜利，后面会越来越顺。",
      "动起来了！有了第一步，后面就顺了。"
    ],
    stepLast: [
      "只差最后一步了，终点就在眼前。",
      "最后一步，收个尾就大功告成。",
      "马上就完成了，再加把劲。"
    ],
    /* a task was finished */
    done: [
      "完成了！这件事可以从心里划掉了。",
      "又搞定一件，你真的很能干。",
      "「{title}」完成，干净利落。",
      "做完了就是做完了，值得好好夸一下。",
      "你说到做到，这一点很了不起。",
      "漂亮收尾！给自己一点掌声。",
      "拖着的事清掉了，是不是轻松不少？",
      "这件事交给你，我一点都不担心。",
      "又一件落地，你的清单在变短。",
      "辛苦了，这件事你处理得很好。",
      "做到了！别忘了为自己高兴一下。",
      "一件一件来，你在稳稳地往前走。",
      "今天的你，比昨天的你更靠谱。",
      "行动力满分，不错哦。",
      "「{title}」搞定，去喝口水歇一会儿吧。",
      "完成的感觉真好，对吧？",
      "你把想做的事真的做完了，这很不容易。",
      "我就知道你可以。",
      "能把事情做完的人，本身就很厉害。",
      "你又赢了一局，对手是拖延。",
      "叮，任务完成。今天的你闪闪发光。"
    ],
    /* the whole checklist of a task is finished */
    planDone: [
      "整个清单全部做完了，从头到尾一步没落下，太棒了。",
      "每一步都走完了，这件事被你完整地做完了。",
      "拆开做，一步一步，最后全部完成，这就是你的方法。",
      "「{title}」从头到尾都做完了，这种完整感很难得。",
      "清单清零！你的耐心和执行力都值得一个赞。"
    ],
    hard: [
      "这是一件难事，你还是啃下来了，佩服。",
      "难度不低，你做完了，这份耐心很难得。",
      "硬骨头也被你拿下了，真的很强。",
      "最难的这件完成了，今天可以对自己好一点。",
      "能做完这种有难度的事，说明你比自己以为的更有能力。",
      "「{title}」不容易，你做到了，鼓掌。"
    ],
    /* how many tasks were finished today */
    first: [
      "今天的第一件完成了，开局很漂亮。",
      "开张大吉！第一件已经落袋。",
      "有了第一件，今天就不会白过。"
    ],
    three: [
      "第 {n} 件完成，今天的节奏很棒。",
      "已经 {n} 件了，稳定输出。",
      "今天 {n} 件了，状态在线。"
    ],
    many: [
      "今天第 {n} 件了，你今天很猛。",
      "已经 {n} 件了，你是怎么做到的？太强了。",
      "{n} 件事清掉，今天的你效率爆表。"
    ],
    /* addressed by name: only used when the user has set a name */
    stepNamed: [
      "{name}，这一步干得漂亮。",
      "{name}，又推进了一点，继续。",
      "{name}，你今天状态不错。",
      "稳稳的，{name}。"
    ],
    doneNamed: [
      "{name}，又搞定一件，真棒。",
      "{name}，我就知道你可以。",
      "做到了，{name}，给自己一点掌声。",
      "辛苦了，{name}，这件事漂亮收尾。",
      "{name} 出手，事情就办成了。"
    ],
    /* by scene: work / life */
    work: [
      "工作上的事又清掉一件，职场表现很稳。",
      "这件工作搞定了，同事和未来的你都会感谢你。",
      "专业、利落，这件工作收得漂亮。",
      "工作的担子又轻了一点，你处理得很好。"
    ],
    life: [
      "生活里的小事也认真做完了，很了不起。",
      "把日子过得有条理，这就是本事。",
      "生活的事一件件理顺，你在好好照顾自己。",
      "这件生活小事搞定，心里是不是踏实了？"
    ],
    /* time of day, used for both steps and finished tasks */
    morning: [
      "一大早就把事情往前推，今天会很顺。",
      "早上的效率最珍贵，你用得很好。",
      "上午就有进展，今天已经赚到了。"
    ],
    night: [
      "这么晚还在推进，辛苦了，忙完早点休息。",
      "夜深了还在努力，做完这一点就好好睡一觉吧。",
      "今晚的你很拼，记得好好休息。"
    ]
  };
  B.praiseCorpusEn = {
    step: [
      "One more steady step forward.",
      "That step is done. Keep it up.",
      "Lovely. One step at a time, and you'll get there.",
      "Your progress bar just grew. That's progress you can see.",
      "You don't have to finish it all at once. You're already on your way.",
      "“{title}” moved forward another step. Well done.",
      "That wasn't an easy step, and you did it.",
      "You're moving along steadily, and I'm happy for you.",
      "Small steps count. You're doing great today.",
      "One less step to think about. Feeling a little lighter?",
      "Break it down step by step, and even a big task gets smaller.",
      "{k}/{total} done. Every step counts.",
      "{left} steps to go. Take your time.",
      "You're in a good groove. Keep going.",
      "You made some progress. That's one step beyond where you were."
    ],
    stepFirst: [
      "You've taken the first step. The hardest part is behind you.",
      "Getting started is a win. It gets easier from here.",
      "You're moving! Now that you've taken the first step, the rest will flow."
    ],
    stepLast: [
      "Just one last step. The finish line is right there.",
      "One final step, and you'll have it all wrapped up.",
      "Almost done. Give it one more push."
    ],
    done: [
      "Done! You can cross this one off your mind.",
      "Another one done. You're really capable.",
      "“{title}” is complete. Nicely done.",
      "You got it done, and that deserves a little praise.",
      "You did what you said you'd do. That's impressive.",
      "What a finish! Give yourself a round of applause.",
      "That thing you've been putting off is done. Feel lighter?",
      "I never worry when you take something on.",
      "Another one wrapped up. Your list is getting shorter.",
      "That took effort, and you handled it so well.",
      "You did it! Remember to be happy with yourself.",
      "One thing at a time. You're moving forward steadily.",
      "You're more dependable today than you were yesterday.",
      "Full marks for follow-through. Nice work.",
      "“{title}” is done. Go get a drink of water and take a break.",
      "It feels good to get it done, doesn't it?",
      "You really finished something you wanted to do. That's no small thing.",
      "I knew you could do it.",
      "People who see things through are impressive in their own right.",
      "You won another round. Your opponent was procrastination.",
      "Ding! Task complete. You're shining today."
    ],
    planDone: [
      "The whole checklist is done, every step accounted for. Amazing.",
      "You made it through every step and finished the whole thing.",
      "Break it down, take it one step at a time, and finish it all. That's your way.",
      "You saw “{title}” through from start to finish. That sense of completion is special.",
      "Checklist cleared! Your patience and follow-through deserve a cheer."
    ],
    hard: [
      "That was tough, and you got through it. I'm impressed.",
      "It wasn't easy, but you finished it. That patience means a lot.",
      "You took on a real challenge and came out strong.",
      "The hardest part is done. Be kind to yourself today.",
      "Finishing something this challenging shows you're more capable than you think.",
      "“{title}” wasn't easy, but you did it. Applause!"
    ],
    first: [
      "Your first task of the day is done. A great start.",
      "Off to a great start! The first one is in the bag.",
      "With the first one done, today won't be a wasted day."
    ],
    three: [
      "Task number {n} is done. You're in a great rhythm today.",
      "That's {n} tasks already. Steady progress.",
      "{n} tasks today. You're on a roll."
    ],
    many: [
      "That's task number {n} today. You're on fire.",
      "Already {n} tasks. How do you do it? Amazing.",
      "{n} tasks cleared. Your productivity is off the charts today."
    ],
    stepNamed: [
      "{name}, that was a great step.",
      "{name}, you've made a little more progress. Keep going.",
      "{name}, you're doing great today.",
      "Steady as ever, {name}."
    ],
    doneNamed: [
      "{name}, another one done. Great work.",
      "{name}, I knew you could do it.",
      "You did it, {name}. Give yourself a round of applause.",
      "Well done, {name}. You wrapped that up beautifully.",
      "When {name} gets to work, things get done."
    ],
    work: [
      "Another work task cleared. You're doing great professionally.",
      "This work task is done. Your colleagues and future self will thank you.",
      "Professional and efficient. You wrapped that up beautifully.",
      "Your workload just got a little lighter. You handled it well."
    ],
    life: [
      "You took care of that little life task, too. That's wonderful.",
      "Keeping life organized is a skill in itself.",
      "You're getting life's little things in order and taking good care of yourself.",
      "That little life task is done. Feeling more at ease?"
    ],
    morning: [
      "Getting things moving first thing. Today is off to a good start.",
      "Morning focus is precious, and you made great use of it.",
      "You've made progress before noon. You're already ahead."
    ],
    night: [
      "You're still making progress this late. Once you're done, get some rest.",
      "It's late and you're still at it. Finish this bit, then get a good night's sleep.",
      "You've worked hard tonight. Remember to get some rest."
    ]
  };
})();
