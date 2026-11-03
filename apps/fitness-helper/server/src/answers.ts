import { KNOWLEDGE_BY_ID, gradeLabel, searchKnowledge, type Knowledge } from "./knowledge.js";
import { DOCTOR_LINE, SUPPLEMENT_REFUSE } from "./rules.js";

export type LocalAnswer = {
  text: string;
  topicIds: string[];
  intent: string;
};

function citeReady(ids: string[]) {
  return ids.map((id) => KNOWLEDGE_BY_ID.get(id)).filter((item): item is Knowledge => Boolean(item));
}

export function formatCitations(ids: string[]) {
  const items = citeReady(ids);
  if (!items.length) return "上一问没有对上资料条目。你可以直接问具体的问题。";
  return items
    .map((item) => {
      const year = item.year ? `年份：${item.year}` : "年份：未标明";
      return `· ${item.title}\n  ${year}\n  链接：${item.url}`;
    })
    .join("\n");
}

const CARDS: Array<{ id: string; test: RegExp; answer: LocalAnswer }> = [
  {
    id: "spot",
    test: /瘦小腿|瘦腿|局部减脂|瘦手臂|局部瘦|只练.*瘦/,
    answer: {
      intent: "qa",
      topicIds: ["E11", "E12", "E13"],
      text: "目前证据不支持「只练某一块就能瘦那一块」。局部减脂这一说法没有依据。［证据：无依据］\n\n把同一块肌肉练很久，并不会让那一块皮下脂肪单独减少。全身脂肪降下来，腿围或臂围才会跟着变；局部训练改变的主要是肌肉。",
    },
  },
  {
    id: "cortisol-belly",
    test: /皮质醇肚|降皮质醇|皮质醇.*减脂|减脂.*皮质醇/,
    answer: {
      intent: "qa",
      topicIds: ["C1", "C2", "C12"],
      text: "「皮质醇肚」跑在证据前面。皮质醇和腰围只有很弱的相关，不能据此说把皮质醇降下来就会减脂。［证据：弱］\n\n目前多为相关性研究，缺少干预证据。",
    },
  },
  {
    id: "adrenal",
    test: /肾上腺疲劳/,
    answer: {
      intent: "qa",
      topicIds: ["C4"],
      text: "「肾上腺疲劳」没有可靠证据支持。系统综述把它称为迷思。［证据：无依据］",
    },
  },
  {
    id: "cortisol-muscle",
    test: /吃掉肌肉|皮质醇.*肌肉|肌肉.*皮质醇/,
    answer: {
      intent: "qa",
      topicIds: ["C7", "C8"],
      text: "现有证据不支持「运动后皮质醇升高会吃掉肌肉」。有研究是很弱的正相关，另一项是无关。［证据：无依据］",
    },
  },
  {
    id: "sleep-eat",
    test: /睡不够|睡眠不足|少睡.*吃|睡得少/,
    answer: {
      intent: "qa",
      topicIds: ["C11", "C10"],
      text: "睡眠不足会让人吃得更多。荟萃分析里，部分睡眠剥夺后每天大约多摄入 385 千卡，消耗没有同步增加。［证据：强］",
    },
  },
  {
    id: "fatloss",
    test: /怎么减脂|如何减脂|怎样减脂|怎么瘦|如何瘦/,
    answer: {
      intent: "qa",
      topicIds: ["E11", "E14"],
      text: "减脂看的是全身热量差，不是练哪一块瘦哪一块。局部减脂没有依据。［证据：无依据］针对「按部位减」。\n\n缺口大约大到每天 500 千卡时，瘦体重就很难再增加。这里不做减脂类补剂建议。",
    },
  },
  {
    id: "protein-food",
    test: /蛋白质.*(每天|多少|几克)|每天.*蛋白质|增肌.*蛋白质/,
    answer: {
      intent: "qa",
      topicIds: ["N7", "E15"],
      text: "运动人群的蛋白质，立场声明里常见的范围是每天 1.4–2.0 克/公斤。总摄入超过大约 1.62 克/公斤/天之后，增肌不再明显增加。［证据：强］\n\n这是食物里的蛋白质总量，不单指蛋白粉。",
    },
  },
  {
    id: "water",
    test: /喝多少水|每天喝水|饮水量|喝水目标/,
    answer: {
      intent: "qa",
      topicIds: ["N1", "N11"],
      text: "按《中国居民膳食指南（2022）》，温和气候、活动量不大时，成年女性每天喝水约 1500 毫升，男性约 1700 毫升。这是喝进去的水，不含食物里的水。［证据：强］\n\n茶、咖啡、白水和无糖汽水按同样毫升计入。含糖饮料也计入水量，但另记热量。酒不计入水量。",
    },
  },
  {
    id: "sets",
    test: /一周.*组|每周.*组|练到力竭|轻重量|大重量|训练频率/,
    answer: {
      intent: "qa",
      topicIds: ["E1", "E6", "E8", "E9"],
      text: "较新的立场声明支持：想增肌，每周大约 10 组以上更有利；想加力量，负荷更重更有帮助。练到力竭并不是必须。轻重量和大重量在都接近力竭时，增肌效果相近。［证据：强］\n\n首版不排课表。",
    },
  },
];

export function answerCard(text: string): LocalAnswer | null {
  const compact = text.replace(/\s+/g, "");
  if (/蛋白粉|乳清/.test(compact) && /蛋白质/.test(compact)) return null;
  for (const card of CARDS) {
    if (card.test.test(compact)) return card.answer;
  }
  return null;
}

export function answerFromCorpus(text: string): LocalAnswer {
  const hits = searchKnowledge(text, 3);
  if (!hits.length || hits[0].score < 2) {
    return {
      intent: "qa",
      topicIds: [],
      text: "这个问题超出当前收录的资料。我不会编一篇看起来像真的论文。配置 DEEPSEEK_API_KEY 之后，开放问题会走云端，仍然只使用这批资料，不爬网页。",
    };
  }
  const strong = hits.filter((hit) => hit.item.grade !== "E");
  const used = strong.length ? strong : hits;
  if (!strong.length) {
    return {
      intent: "qa",
      topicIds: used.map((hit) => hit.item.id),
      text: "收录里对得上的主要是叙述性资料，不能据此下数值结论。可以说得更具体一点，或改问有指南、综述的问题。",
    };
  }
  const lines = used.slice(0, 2).map((hit) => `${hit.item.summary}［${gradeLabel(hit.item.grade)}］`);
  return {
    intent: "qa",
    topicIds: used.map((hit) => hit.item.id),
    text: lines.join("\n\n"),
  };
}

export function supplementAnswer(name: "creatine" | "protein" | "caffeine" | "beta" | "melatonin" | "magnesium", minor: boolean): LocalAnswer {
  if (minor) {
    return {
      intent: "supplement_refuse",
      topicIds: [],
      text: `${SUPPLEMENT_REFUSE}\n未成年不做补剂用量建议。`,
    };
  }
  const common = DOCTOR_LINE;
  if (name === "creatine") {
    return {
      intent: "supplement",
      topicIds: ["N18", "N17"],
      text: `肌酸（一水肌酸）对增肌和反复高强度出力的证据强。IOC 共识把它列为少数有良好证据的运动补剂之一。［证据：强］\n\n来源原文的用量范围：冲击期每次约 5 克（约 0.3 克/公斤），每天 4 次，共 5–7 天；维持期每天 3–5 克。也可以每天 3 克，连续约 28 天。摘要里，健康人每天最高约 30 克、连续数年，认为耐受良好。冲击期可能短期留水。\n\n${common}`,
    };
  }
  if (name === "protein") {
    return {
      intent: "supplement",
      topicIds: ["N7", "E15"],
      text: `蛋白粉的作用是把每天的蛋白质总量补够，本身不是额外的增肌开关。证据强。［证据：强］\n\n来源原文：多数运动人群每天 1.4–2.0 克/公斤；每餐约 0.25 克/公斤或 20–40 克。总摄入超过约 1.62 克/公斤/天之后，增肌不再明显增加。\n\n${common}`,
    };
  }
  if (name === "caffeine") {
    return {
      intent: "supplement",
      topicIds: ["N19", "N17"],
      text: `咖啡因用于运动表现的证据强。［证据：强］\n\n来源原文：每次约 3–6 毫克/公斤，常在运动前 60 分钟。大约 9 毫克/公斤时副作用更多，也没有必要。健康非孕成人习惯摄入每天不超过约 400 毫克，通常被 EFSA 认为没有安全顾虑；它可能影响睡眠，个体差异大。\n\n这不是燃脂建议。咖啡因对减重的作用很小。\n\n${common}`,
    };
  }
  if (name === "beta") {
    return {
      intent: "supplement",
      topicIds: ["N17"],
      text: `β-丙氨酸主要和 1–4 分钟的高强度运动有关，证据中等。ISSN 立场声明和 IOC 把它归在缓冲剂一类。［证据：中］\n\n来源原文的用量范围：每天 4–6 克，至少 2–4 周。\n\n安全提示：A06 把安全性标为未核实，这里不能写成已经核实。\n\n${common}`,
    };
  }
  if (name === "melatonin") {
    return {
      intent: "supplement",
      topicIds: [],
      text: `褪黑素对睡眠的证据弱。荟萃分析里大约只是入睡快几分钟、总睡眠多几分钟，效果温和。对健康成人的外推并没有核实。［证据：弱］\n\n国内保健食品原料的参考用量是每天 1–3 毫克。驾驶或机械作业前不要吃。\n\n${common}`,
    };
  }
  return {
    intent: "supplement",
    topicIds: [],
    text: `镁用于睡眠的证据弱。现有试验很少，而且主要在老年失眠者里，质量低到极低，外推到健康成人并未核实。［证据：弱］\n\n补剂来源的可耐受最高量是每天 350 毫克（不含食物里的镁）。过量会腹泻。\n\n${common}`,
  };
}

export function fatLossAnswer(): LocalAnswer {
  return {
    intent: "supplement_refuse",
    topicIds: ["N9"],
    text: SUPPLEMENT_REFUSE,
  };
}

export function caffeineCutAnswer(): LocalAnswer {
  return {
    intent: "supplement",
    topicIds: ["N19"],
    text: "咖啡因对减重的作用很小，习惯之后更不明显。这里不做燃脂推荐。",
  };
}

export function refuseSupplement(extra?: string): LocalAnswer {
  return {
    intent: "supplement_refuse",
    topicIds: [],
    text: extra ? `${SUPPLEMENT_REFUSE}\n${extra}` : SUPPLEMENT_REFUSE,
  };
}

export function trainingPlanAnswer(): LocalAnswer {
  return {
    intent: "qa",
    topicIds: ["E1"],
    text: "首版不排训练计划。组数和负荷可以按证据聊，具体课表需要你自己定。",
  };
}

export function stripUnaskedCitations(text: string) {
  return text
    .replace(/https?:\/\/\S+/g, "")
    .replace(/^(出处|参考文献|来源|链接)[:：].*$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
