import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export type Grade = "A" | "B" | "C" | "D" | "E";
export type Topic = "cortisol" | "training" | "nutrition";
export type Knowledge = {
  id: string;
  year: number | null;
  grade: Grade;
  topic: Topic;
  title: string;
  url: string;
  keywords: string[];
  summary: string;
};

/** A06 §1 的 55 条。摘要来自研究稿对摘要的转述，不是全文。链接按原清单。 */
const ROWS: Array<[string, number | null, Grade, Topic, string, string, string, string]> = [
  ["C1", 2022, "B", "cortisol", "van der Valk 等 2022，Obes Rev：头发皮质醇与 BMI、腰围", "https://pubmed.ncbi.nlm.nih.gov/34811866/", "皮质醇,腰围,BMI,皮质醇肚", "146 个队列、34242 人。头发皮质醇与 BMI 合并相关 r=0.10，头发可的松与腰围 r=0.18。"],
  ["C2", 2015, "B", "cortisol", "Incollingo Rodriguez 等 2015：腹部脂肪与 HPA 轴", "https://pubmed.ncbi.nlm.nih.gov/26356039/", "皮质醇,腹部脂肪,HPA,皮质醇肚", "腹部脂肪多的人 HPA 轴反应性更高，但各研究不一致，作者认为尚无定论。"],
  ["C3", 2017, "E", "cortisol", "van Rossum 2017，Obesity：肥胖与皮质醇的叙述性综述", "https://pubmed.ncbi.nlm.nih.gov/28229549/", "皮质醇,肥胖", "叙述性综述，只适合解释概念，不能单独用来下数值结论。"],
  ["C4", 2016, "B", "cortisol", "Cadegiani & Kater 2016：肾上腺疲劳没有证据", "https://pubmed.ncbi.nlm.nih.gov/27557747/", "肾上腺疲劳,皮质醇", "系统综述纳入 58 项研究，认为肾上腺疲劳没有证据支持，仍是迷思。"],
  ["C5", 2008, "A", "cortisol", "Nieman 等 2008，内分泌学会库欣综合征诊断指南", "https://pubmed.ncbi.nlm.nih.gov/18334580/", "库欣,皮质醇过高,诊断", "病理性皮质醇过高要按医学流程诊断。只用来划医疗边界，不做诊断。"],
  ["C6", 2008, "C", "cortisol", "Hill 等 2008：不同强度运动后的皮质醇", "https://pubmed.ncbi.nlm.nih.gov/18787373/", "运动,皮质醇,强度", "12 人。30 分钟运动后皮质醇：40% VO2max +5.7%，60% +39.9%，80% +83.1%。校正后低强度反而降低。"],
  ["C7", 2012, "D", "cortisol", "West & Phillips 2012：运动后皮质醇与瘦体重", "https://pubmed.ncbi.nlm.nih.gov/22105707/", "皮质醇,增肌,吃掉肌肉", "56 人。运动后急性皮质醇升高与瘦体重增加呈弱正相关 r=0.29，与力量增长无关。"],
  ["C8", 2016, "C", "cortisol", "Morton 等 2016：运动后激素升高与增肌无关", "https://pubmed.ncbi.nlm.nih.gov/27174923/", "皮质醇,激素,增肌,吃掉肌肉", "49 人的随机试验。运动后各种激素的急性升高与增肌、力量增长都无关。"],
  ["C9", 1997, "C", "cortisol", "Leproult 等 1997：睡眠剥夺与次日皮质醇", "https://pubmed.ncbi.nlm.nih.gov/9415946/", "睡眠,皮质醇", "部分或完全睡眠剥夺后，次日傍晚皮质醇分别升高 37% 和 45%。"],
  ["C10", 2004, "C", "cortisol", "Spiegel 等 2004：限制睡眠、瘦素与饥饿素", "https://pubmed.ncbi.nlm.nih.gov/15583226/", "睡眠,饥饿,瘦素,饥饿素", "12 人随机交叉。限制睡眠后瘦素降 18%，饥饿素升 28%，饥饿感升 24%。"],
  ["C11", 2017, "B", "cortisol", "Al Khatib 等 2017：睡眠剥夺与能量摄入", "https://pubmed.ncbi.nlm.nih.gov/27804960/", "睡眠不足,多吃,385", "系统综述和荟萃分析。部分睡眠剥夺后每日能量摄入增加 385 kcal，能量消耗无变化。"],
  ["C12", 2000, "D", "cortisol", "Epel 等 2000：腰臀比与压力下的皮质醇", "https://pubmed.ncbi.nlm.nih.gov/11020091/", "皮质醇肚,压力,腰臀比", "59 名女性的横断面实验。腰臀比高的人在压力下分泌更多皮质醇，不能证明因果。"],
  ["C13", 2007, "E", "cortisol", "Torres & Nowson 2007：压力、进食与肥胖", "https://pubmed.ncbi.nlm.nih.gov/17869482/", "压力,进食,肥胖", "叙述性综述，只解释概念，不单独下数值结论。"],
  ["C14", 2016, "A", "cortisol", "Stalder 等 2016（2022 更新）：皮质醇觉醒反应测量共识", "https://pubmed.ncbi.nlm.nih.gov/26563991/", "皮质醇,测量,觉醒反应", "专家共识，讲怎样测量皮质醇觉醒反应。更新见 https://pubmed.ncbi.nlm.nih.gov/36252387/ 。"],
  ["C15", 2009, "D", "cortisol", "Adam & Kumari 2009：唾液皮质醇的测量问题", "https://pubmed.ncbi.nlm.nih.gov/19647372/", "唾液皮质醇,测量", "方法学综述，大样本研究里唾液皮质醇怎么测会出问题。"],
  ["C16", 2009, "B", "cortisol", "Chida & Steptoe 2009：皮质醇觉醒反应与心理社会因素", "https://pubmed.ncbi.nlm.nih.gov/19022335/", "皮质醇觉醒,压力", "系统综述和荟萃分析，讲觉醒反应和心理社会因素的关系。"],
  ["E1", 2026, "A", "training", "Currier 等 2026，ACSM 立场声明：抗阻训练", "https://pubmed.ncbi.nlm.nih.gov/41843416/", "增肌,组数,力量,ACSM,训练计划", "137 篇系统综述、超过 3 万人。每周至少约 10 组、离心超负荷有利于增肌；更重（约 80% 1RM 以上）有利于力量。练到力竭、器械类型、分期没有一致影响。"],
  ["E2", 2009, "A", "training", "ACSM 2009 立场声明：抗阻训练进阶", "https://pubmed.ncbi.nlm.nih.gov/19204579/", "抗阻,进阶,ACSM", "经典进阶原则。已被 E1 更新，不再单独当作最新处方。"],
  ["E3", 2011, "A", "training", "Garber 等 2011，ACSM：运动的量与质", "https://pubmed.ncbi.nlm.nih.gov/21694556/", "运动处方,有氧,力量", "健康成人的心肺、肌肉和神经运动训练处方。"],
  ["E4", 2020, "A", "training", "Bull 等 2020，WHO 身体活动指南", "https://pubmed.ncbi.nlm.nih.gov/33239350/", "WHO,身体活动,每周", "全球身体活动推荐。"],
  ["E5", 2021, "A", "training", "中国人群身体活动指南（2021）", "https://html.rhhz.net/zhlxbx/20220102.htm", "中国,身体活动,150分钟", "18–64 岁每周 150–300 分钟中等强度，或 75–150 分钟高强度，每周至少 2 天肌肉力量。数值来自检索摘要。"],
  ["E6", 2017, "B", "training", "Schoenfeld 等 2017：每周组数与增肌", "https://pubmed.ncbi.nlm.nih.gov/27433992/", "组数,增肌,剂量", "15 项研究的荟萃分析。每周组数和增肌呈剂量反应，每多 1 组增肌约多 0.37%。"],
  ["E7", 2016, "B", "training", "Schoenfeld 等 2016：训练频率与增肌", "https://pubmed.ncbi.nlm.nih.gov/27102172/", "频率,增肌", "荟萃分析。训练频率对增肌的影响，在组数相近时差异变小。"],
  ["E8", 2017, "B", "training", "Schoenfeld 等 2017：轻重量与大重量", "https://pubmed.ncbi.nlm.nih.gov/28834797/", "轻重量,大重量,力竭,塑形", "21 项研究。练到力竭时，轻重量和大重量的增肌效果相近；大重量的最大力量增长更多。"],
  ["E9", 2023, "B", "training", "Refalo 等 2023：练到力竭并不额外增肌", "https://pubmed.ncbi.nlm.nih.gov/36334240/", "力竭,增肌", "15 项研究的荟萃分析。练到力竭并不比不力竭增肌更多。"],
  ["E10", 2020, "B", "training", "Roberts 等 2020：男女增肌差异", "https://pubmed.ncbi.nlm.nih.gov/32218059/", "女性,男性,增肌", "同样的训练方案，男女增肌效果没有显著差异。"],
  ["E11", 2022, "B", "training", "Ramirez-Campillo 等 2022：不存在局部减脂", "https://doi.org/10.5114/hm.2022.110373", "局部减脂,瘦小腿,瘦腿,瘦手臂", "13 项研究、1158 人。局部训练对局部脂肪的合并效应量 ES=-0.03（95% CI -0.10 到 0.05），也就是不存在局部减脂。"],
  ["E12", 2013, "C", "training", "Ramírez-Campillo 等 2013：单腿训练 12 周", "https://pubmed.ncbi.nlm.nih.gov/23222084/", "局部减脂,单腿,瘦腿", "11 人单腿训练 12 周。全身脂肪减少 5.1%，减少的部位在上肢和躯干，被训练的那条腿没有变化。"],
  ["E13", 2011, "C", "training", "Vispute 等 2011：只练腹部", "https://pubmed.ncbi.nlm.nih.gov/21804427/", "腹部,局部减脂,腹肌", "24 人、6 周。只练腹部，腹部脂肪和腰围都没有减少，只提高了腹肌耐力。"],
  ["E14", 2022, "B", "training", "Murphy & Koehler 2022：热量缺口与增肌", "https://pubmed.ncbi.nlm.nih.gov/34623696/", "热量缺口,减脂,增肌,500", "荟萃分析加回归。热量缺口会削弱增肌但不影响力量；每天约 500 kcal 缺口时瘦体重不再增加。"],
  ["E15", 2018, "B", "training", "Morton 等 2018：补充蛋白质与增肌", "https://pubmed.ncbi.nlm.nih.gov/28698222/", "蛋白质,蛋白粉,1.62,增肌", "49 项随机对照、1863 人。补充蛋白质让去脂体重多增加 0.30 kg。总蛋白质超过约 1.62 g/kg/天后不再有额外增益。"],
  ["E16", 2018, "B", "training", "Sheikhhoseini 等 2018：头前伸矫正", "https://pubmed.ncbi.nlm.nih.gov/30107937/", "头前伸,体态,圆肩", "7 项随机对照、627 人。矫正训练能改善头前伸的颅椎角，对颈痛有中等改善。"],
  ["E17", 2020, "B", "training", "Swain 等 2020：姿势与腰痛", "https://pubmed.ncbi.nlm.nih.gov/31451200/", "体态,腰痛,骨盆", "41 篇综述。脊柱姿势、体力暴露和腰痛之间的因果关系没有共识。"],
  ["E18", 2011, "D", "training", "Herrington 2011：无症状者的骨盆前倾", "https://pubmed.ncbi.nlm.nih.gov/21658988/", "骨盆前倾,体态", "120 名无症状者。85% 的男性和 75% 的女性呈骨盆前倾。"],
  ["E19", 2019, "E", "training", "Slater 等 2019，JOSPT：Sit Up Straight", "https://pubmed.ncbi.nlm.nih.gov/31366294/", "体态,坐直", "编者按。A06 只核对了题目和出处，内容未细读，不能用来下数值结论。"],
  ["E20", null, "E", "training", "NSCA《Essentials of Strength Training and Conditioning》", "https://www.ncbi.nlm.nih.gov/nlmcatalog?cmd=PureSearch&term=101647597%5Bnlmid%5D", "教科书,力量训练", "教科书。版次未核实。只解释概念，不单独下数值结论。"],
  ["N1", 2022, "A", "nutrition", "中国居民膳食指南（2022）", "http://dg.cnsoc.org/article/04/wDCyy7cWSJCN6pwKHOo5Dw.html", "喝水,1500,1700,膳食指南", "温和气候、低身体活动时，成年男性每天喝水 1700 ml，女性 1500 ml。推荐白水或茶，不用饮料代替白水。"],
  ["N2", 2023, "A", "nutrition", "中国居民膳食营养素参考摄入量（2023）", "https://www.cnsoc.org/drpostand/", "DRIs,营养素,水", "能量、营养素和水的参考值入口。A06 未读原书，不下书中未摘出的数字。"],
  ["N3", 2018, "A", "nutrition", "中国食物成分表 标准版第 6 版", "https://www.fao.org/food-composition/tables-and-databases/detail/(china--2018)-china-food-composition-table---standard-edition-6-release-1/en", "食物成分,中国", "中国食物营养数据的权威来源。受版权限制，本应用不内置其数值，热量用 USDA 离线子集。"],
  ["N4", 2010, "A", "nutrition", "EFSA 2010 水的膳食参考值", "https://efsa.onlinelibrary.wiley.com/doi/10.2903/j.efsa.2010.1459", "喝水,总水量,EFSA", "每日总水量：成年女性 2.0 L、男性 2.5 L。这是总水，不等于膳食指南里的饮水量。"],
  ["N5", 2007, "A", "nutrition", "ACSM 2007 立场声明：运动与补液", "https://pubmed.ncbi.nlm.nih.gov/17277604/", "运动补水,出汗,脱水", "运动中避免缺水导致体重下降超过 2%。用运动前后体重估出汗，补液因人而异。没有给出国内指南那种固定毫升数。"],
  ["N6", 2016, "A", "nutrition", "Thomas 等 2016，ACSM/AND/DC：营养与运动表现", "https://pubmed.ncbi.nlm.nih.gov/26891166/", "运动营养,补液", "运动营养总纲。丢失体重后的补液倍数，A06 未核对到原文，不把 1.25–1.5 L 写成已核实。"],
  ["N7", 2017, "A", "nutrition", "Jäger 等 2017，ISSN：蛋白质与运动", "https://pubmed.ncbi.nlm.nih.gov/28642676/", "蛋白质,蛋白粉,1.4,2.0", "多数运动人群每天 1.4–2.0 g/kg。每餐约 0.25 g/kg 或 20–40 g。"],
  ["N8", 2017, "A", "nutrition", "Kerksick 等 2017，ISSN：营养时机", "https://pubmed.ncbi.nlm.nih.gov/28919842/", "营养时机,训练餐", "什么时候吃。立场声明。"],
  ["N9", 2018, "E", "nutrition", "Kerksick 等 2018，ISSN 运动营养综述", "https://pubmed.ncbi.nlm.nih.gov/30068354/", "运动营养,肉碱,CLA", "综述。肉碱和 CLA 在增肌或表现上几乎没有证据。叙述性更新，数值不单独当结论。"],
  ["N10", 2014, "E", "nutrition", "Helms 等 2014：自然健美备赛营养", "https://pubmed.ncbi.nlm.nih.gov/24864135/", "备赛,减脂,营养", "循证综述，叙述性。备赛营养的概念，不单独下剂量结论。"],
  ["N11", 2016, "C", "nutrition", "Maughan 等 2016：饮料补水指数", "https://pubmed.ncbi.nlm.nih.gov/26702122/", "咖啡,茶,可乐,啤酒,喝水", "72 人。咖啡、茶、可乐、果汁、啤酒与水的 4 小时排尿量无差异。牛奶和口服补液盐留水更多。"],
  ["N12", 2014, "C", "nutrition", "Killer 等 2014：咖啡与水的补水效果", "https://pubmed.ncbi.nlm.nih.gov/24416202/", "咖啡,喝水,咖啡因", "50 人交叉试验。适量咖啡（4×200 ml，咖啡因 4 mg/kg）的补水效果与水相同。"],
  ["N13", 2018, "E", "nutrition", "Armstrong & Johnson 2018：每日需水量没有广泛共识", "https://pubmed.ncbi.nlm.nih.gov/30563134/", "喝水,个体差异", "综述。每日需水量没有广泛共识，个体差异大。不下新的毫升数。"],
  ["N14", 2019, "C", "nutrition", "Hall 等 2019：超加工饮食与自发多吃", "https://pubmed.ncbi.nlm.nih.gov/31105044/", "超加工,体重", "住院随机对照。吃超加工饮食的人会自发多摄入热量、体重增加。"],
  ["N15", 2018, "C", "nutrition", "Gardner 等 2018，DIETFITS：低脂与低碳水", "https://pubmed.ncbi.nlm.nih.gov/29466592/", "低脂,低碳水,减脂", "随机对照。低脂和低碳水饮食 12 个月的减重效果对比，没有一种可以写成唯一答案。"],
  ["N16", 1992, "D", "nutrition", "Lichtman 等 1992：自报饮食和运动的误差", "https://pubmed.ncbi.nlm.nih.gov/1454084/", "低估,饮食记录", "自报节食无效的人平均少报饮食 47%，多报运动 51%。"],
  ["N17", 2018, "A", "nutrition", "Maughan 等 2018，IOC 补剂共识", "https://pubmed.ncbi.nlm.nih.gov/29540367/", "补剂,肌酸,咖啡因,IOC", "少数补剂有良好表现证据：咖啡因、肌酸、特定缓冲剂、硝酸盐。用之前先做营养评估。有误服违禁成分的风险。"],
  ["N18", 2017, "A", "nutrition", "Kreider 等 2017，ISSN 肌酸立场声明", "https://pubmed.ncbi.nlm.nih.gov/28615996/", "肌酸,一水肌酸,5克,3克", "冲击期每次约 5 g（约 0.3 g/kg），每天 4 次，共 5–7 天；维持期每天 3–5 g。也可每天 3 g 连续约 28 天。健康人每天最高约 30 g、连续数年，摘要认为耐受良好。冲击期会短期留水。"],
  ["N19", 2021, "A", "nutrition", "Guest 等 2021，ISSN 咖啡因立场声明", "https://pubmed.ncbi.nlm.nih.gov/33388079/", "咖啡因,运动表现,3毫克,6毫克", "运动表现：每次 3–6 mg/kg，常在运动前 60 分钟。约 9 mg/kg 副作用更多，也没有必要。"],
];

export const KNOWLEDGE: Knowledge[] = ROWS.map(([id, year, grade, topic, title, url, keywords, summary]) => ({
  id,
  year,
  grade,
  topic,
  title,
  url,
  keywords: keywords.split(",").map((item) => item.trim()).filter(Boolean),
  summary,
}));

export function loadKnowledgeExtras(_dataDir: string) {
  // 扩展条目可以后放进数据目录。本期没有额外资料要并入。
}

export const KNOWLEDGE_BY_ID = new Map(KNOWLEDGE.map((item) => [item.id, item]));

export function searchKnowledge(query: string, limit = 4) {
  const q = query.toLowerCase();
  const scored = KNOWLEDGE.map((item) => {    let score = 0;
    for (const keyword of item.keywords) {
      if (q.includes(keyword.toLowerCase())) score += keyword.length >= 3 ? 4 : 2;
    }
    if (item.title.toLowerCase().includes(q.slice(0, 12)) && q.length >= 4) score += 1;
    const bits = item.summary;
    for (const gram of q.match(/[\u4e00-\u9fff]{2,4}/g) || []) {
      if (bits.includes(gram)) score += 0.3;
    }
    return { item, score };
  })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

export function gradeLabel(grade: Grade) {
  if (grade === "A" || grade === "B") return "证据较强";
  if (grade === "C") return "证据中等";
  if (grade === "D") return "证据较弱";
  return "叙述性资料";
}
