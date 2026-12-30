export const meals = ["早餐", "午餐", "晚餐", "加餐"],
  types = {
    boxing: "泰拳",
    A: "力量 A",
    B: "力量 B",
    walk: "轻有氧",
    rest: "休息",
  };
export const today = () =>
  new Date(Date.now() + 28800000).toISOString().slice(0, 10);
export const add = (d, n) =>
  new Date(Date.parse(d) + 86400000 * n).toISOString().slice(0, 10);
export const defaults = {
  name: "训练者",
  start: add(today(), -((new Date(today()).getUTCDay() + 1) % 7)),
  rest: 2255,
  light: 2415,
  hard: 2575,
  protein: 145,
  sleep: 8,
  steps: 10000,
  cycle: "boxing",
};
export const diff = (a, b) =>
  Math.round((Date.parse(a) - Date.parse(b)) / 86400000);
export const wd = (d) => "周" + "日一二三四五六"[new Date(d).getUTCDay()];
export const md = (d, y = false) =>
  (y ? d.slice(0, 4) + "年" : "") + +d.slice(5, 7) + "月" + +d.slice(8) + "日";
export const fmt = (n) =>
  Number(n).toLocaleString("en-US", { maximumFractionDigits: 1 });
const lessons = [
  "站姿、抱架与收拳",
  "直拳组合与防守",
  "步法与距离",
  "组合拳与轻打靶",
  "基础拳腿衔接",
  "收拳与防守复习",
  "重心转换与步法",
  "节奏与打靶",
  "距离与防守复习",
  "组合后退出",
  "拳腿衔接与防守",
  "纠错与慢速空击",
  "组合与节奏",
  "技术串联与打靶",
  "技术复盘与纠错",
];
const focus = [
  "先站稳再出拳，每次出拳后手回到脸侧。",
  "左直拳接右直拳，重点看非出拳手能否留在脸侧，出拳后及时收回。",
  "小步进出，移动后检查双脚间距和重心。",
  "放慢前两组，确认左右直拳之间没有多余停顿。",
  "左直拳、右直拳接右中扫踢，踢完恢复抱架。",
  "每打一拳就看另一只手的位置，下巴微收。",
  "小步前后移动，双脚不交叉，再接直拳。",
  "跟着教练口令变速，注意加速后是否还能收拳。",
  "出拳后小步退出，检查身体是否过分前倾。",
  "打完组合先收拳，再换角度。",
  "支撑脚随髋转动，控制扫踢速度，落地恢复抱架。",
  "只选上次录像里的一处问题，录下慢速和常速各一组。",
  "尝试两种节奏，比较落地后能否顺畅接下一拳。",
  "把步法、左右直拳与右扫踢连起来，每组结束回到防守。",
  "用相同机位重拍首课组合，与教练确定下一阶段的重点。",
];
export function plan(d, p, logs) {
  const n = diff(d, p.start),
    w = Math.floor(n / 7) + 1,
    i = ((n % 7) + 7) % 7,
    lesson = [0, 4, 7, 11, 14, 16, 18, 21, 23, 25, 28, 30, 32, 35, 37].indexOf(
      n,
    );
  const o = logs[d]?.plan;
  const map =
    w < 3
      ? { 1: "walk", 2: "A", 5: "B" }
      : w <= 6
        ? { 1: "A", 5: "B" }
        : w === 7
          ? { 2: "A", 4: "walk", 5: "B" }
          : p.cycle === "strength" && w <= 12
            ? {
                0: "walk",
                2: w % 2 ? "B" : "A",
                4: w % 2 ? "A" : "B",
                6: w % 2 ? "B" : "A",
              }
            : { 0: "boxing", 1: "walk", 2: "A", 4: "boxing", 5: "B" };
  const k =
      o?.k || (n < 0 ? "rest" : lesson >= 0 ? "boxing" : map[i] || "rest"),
    boxing = k === "boxing",
    rest = k === "rest",
    walk = k === "walk",
    lift = k === "A" || k === "B",
    easy = k === "A" && w >= 3 && w <= 6;
  const j = lesson >= 0 ? lesson : i === 0 ? 10 : 1;
  const title =
    o?.title ||
    (boxing
      ? lessons[j]
      : lift
        ? (easy ? "轻量" : "全身") + "力量 " + k
        : walk
          ? "轻松快走"
          : "完全休息");
  const tip = boxing
    ? focus[j]
    : lift
      ? k === "A"
        ? "推胸、下拉与髋部控制。给出拳和转髋留足余力。"
        : "划船、推举与臀腿力量。保持躯干稳定，避免力竭。"
      : walk
        ? "选平坦路线，保持能完整说话的速度。腿沉可以休息。"
        : "今天不补练，正常吃三餐，给下一堂课留足体力。";
  const min = rest
    ? 0
    : +o?.min ||
      (boxing
        ? 60
        : walk
          ? w === 1 || w === 7
            ? 20
            : w === 2
              ? 25
              : 30
          : w === 7
            ? 30
            : easy || w === 1
              ? 40
              : w <= 3 || w === 8
                ? 45
                : 50);
  const time = rest
    ? ""
    : o?.time ||
      (boxing
        ? n === 0
          ? "11:00"
          : i === 0
            ? "10:30"
            : "18:30"
        : walk
          ? "10:30"
          : "17:30");
  const rpe = rest
    ? "0"
    : walk
      ? "2–3"
      : easy || (boxing && i === 2)
        ? "3–4"
        : (boxing && i === 0 && w >= 3) || (lift && w > 2)
          ? "5–6"
          : "4–5";
  return {
    d,
    w,
    i,
    k,
    boxing,
    lift,
    rest,
    walk,
    easy,
    lesson,
    title,
    tip,
    time,
    min,
    rpe,
  };
}
export function upcoming(d, p, logs) {
  for (let i = 0; i < 90; i++) {
    const c = plan(add(d, i), p, logs);
    if (c.boxing && !logs[c.d]?.session) return c;
  }
  return plan(d, p, logs);
}
export function recommendation(c, logs) {
  const prev = logs[add(c.d, -1)] || {},
    b = logs[c.d]?.body || {},
    a = prev.body || {};
  if ((b.issue || a.issue) === "stop")
    return [
      2,
      "还有锐痛、头晕、发热或伤口未闭合时先停训。必要时就医，重新确认身体状态后再恢复。",
    ];
  if (c.rest) return [0, c.tip];
  const causes = [];
  if ((b.sleep ?? a.sleep ?? 8) < 6) causes.push("睡眠不足 6 小时");
  if ((b.energy ?? a.energy ?? 8) <= 4) causes.push("精力偏低");
  if ((b.issue || a.issue) === "sore") causes.push("酸痛影响动作");
  if (+prev.session?.rpe >= 7) causes.push("前一天训练较累");
  if (a.steps >= 15000 && c.lift) causes.push("前一天步行较多");
  return causes.length
    ? [
        1,
        causes.join("、") +
          "。" +
          (c.boxing
            ? "建议先与教练确认，改为 " +
              Math.min(30, c.min) +
              " 分钟慢速技术练习，跳过强打靶。"
            : c.lift
              ? "主项各做一组，省去腿部负重和配项，不加重量。"
              : "今天可以休息，无须补步数。") +
          "热身后仍不舒服就停下。",
      ]
    : [0, c.tip];
}
const exercises = {
  A: [
    ["高脚杯深蹲", "8–10", "脚掌稳定，膝随脚尖", 120],
    ["器械推胸", "8–12", "手腕中立", 90],
    ["高位下拉", "8–12", "拉到胸前，不仰头", 90],
    ["哑铃罗马尼亚硬拉", "8–10", "髋向后，哑铃贴腿", 120],
    ["绳索面拉", "12–15", "不耸肩", 60],
    ["死虫式", "每侧 6–8", "呼气伸腿，腰不拱", 45],
  ],
  B: [
    ["坐姿腿举", "10–12", "不锁膝，骨盆稳定", 120],
    ["上斜哑铃卧推", "8–12", "肩部舒适", 90],
    ["坐姿划船", "8–12", "躯干稳定，避免后仰", 90],
    ["臀桥", "10–12", "臀部发力，不顶腰", 90],
    ["哑铃侧平举", "12–15", "控制速度，不借力", 60],
    ["绳索抗旋转推", "每侧 8–10", "躯干朝前，抵住转动", 45],
  ],
};
export function details(c, level) {
  if (level === 2) return [];
  if (c.rest || c.walk)
    return [["恢复安排", "按时吃饭，睡前收起屏幕，争取睡足 7–8 小时。", ""]];
  if (c.boxing) {
    const m = level ? Math.min(c.min, 30) : c.min,
      a = [0.14, 0.2, 0.33, 0.23].map((x) => Math.round(m * x));
    a.push(m - a.reduce((x, y) => x + y, 0));
    return [
      ["动态热身", "活动肩、腕、胸椎和髋关节，确认轻踏、转身无痛。"],
      ["站姿与步法", "小步进退，肩放松，双手回到脸侧。"],
      ["主练动作", c.tip],
      ["慢速复盘", "录一组单人全身视频，检查抱架和回位。"],
      ["放松", "慢走降温，记下一处需要改进的动作。"],
    ].map(([t, h], i) => [t, h, a[i] + " 分钟"]);
  }
  const sets =
    c.w === 7
      ? [1, 1, 1, 1, 1, 1]
      : c.easy
        ? [1, 2, 2, 1, 1, 2]
        : [1, 8].includes(c.w)
          ? [1, 2, 2, 1, 1, 1]
          : [2, 3, 9].includes(c.w)
            ? [2, 2, 2, 1, 1, 2]
            : c.k === "A"
              ? [2, 2, 2, 2, 2, 2]
              : [2, 3, 3, 2, 2, 2];
  return [
    ["热身", "慢走、徒手蹲、弹力带拉开，主项先试轻重量。", "6–8 分钟"],
    ...exercises[c.k]
      .map(([t, reps, h, sec], i) => [
        t,
        h + "，组间休息 " + sec + " 秒",
        (level ? 1 : sets[i]) + " 组 × " + reps,
      ])
      .filter((x, i) => !level || [1, 2, 5].includes(i)),
    ["放松", "慢走降温，轻拉胸髋。", "3–5 分钟"],
  ];
}
export const food = {
  米饭: [130, 2.7, 200],
  猪肉末: [265, 25, 75],
  茄子: [35, 0.8, 120],
  调味汁: [100, 2, 20],
  腊肠: [450, 20, 80],
  寿司: [150, 7, 230],
  汉堡: [260, 13, 185],
  鸡胸肉: [165, 31, 120],
  鸡蛋: [155, 12.6, 50],
  青菜: [20, 1.5, 200],
  牛奶: [61, 3.2, 250],
  燕麦: [379, 13.2, 60],
  香蕉: [89, 1.1, 120],
  沙姜鸡: [215, 23, 150],
  鱼肉: [130, 23, 150],
  牛肉: [215, 26, 120],
  三文鱼: [206, 22, 150],
  豆腐: [85, 9, 100],
  食用油: [884, 0, 10],
  吐司: [265, 9, 60],
  高蛋白酸奶: [73, 10, 200],
  酸奶: [75, 3.5, 180],
  坚果: [600, 19, 15],
  苹果: [52, 0.3, 180],
  鸡腿肉: [205, 25, 150],
  瘦猪肉: [190, 28, 120],
  虾仁: [99, 24, 100],
  豆浆: [35, 3, 250],
  蛋白粉: [390, 76, 30],
  红薯: [90, 2, 150],
  玉米: [96, 3.4, 150],
  土豆: [87, 1.9, 150],
  糙米饭: [123, 2.7, 200],
  面条: [138, 4.5, 220],
  米粉: [109, 1.8, 200],
  饺子: [220, 9, 200],
  馒头: [223, 7, 100],
  粥: [46, 1, 250],
  橙子: [47, 0.9, 150],
  西兰花: [35, 2.4, 150],
  胡萝卜: [41, 0.9, 100],
  番茄: [18, 0.9, 150],
  黄瓜: [15, 0.7, 100],
  牛油果: [160, 2, 80],
  拿铁: [55, 3, 300],
  黑咖啡: [2, 0.1, 250],
  奶茶: [70, 0.9, 500],
  果汁: [45, 0.7, 250],
  披萨: [266, 11, 110],
  三明治: [240, 11, 150],
  热狗: [290, 10, 120],
  甜甜圈: [420, 5, 70],
  蛋糕: [350, 5, 80],
  炒饭: [185, 5, 300],
  烧鸭: [320, 18, 120],
  叉烧: [270, 23, 100],
  鸡肉: [190, 27, 150],
  蔬菜: [25, 1.5, 200],
};
export const presets = {
  燕麦早餐: ["燕麦", "牛奶", "鸡蛋", "香蕉"],
  鸡胸饭: ["米饭", "鸡胸肉", "青菜", "食用油"],
  蒸鱼饭: ["米饭", "鱼肉", "青菜", "食用油"],
  沙姜鸡饭: ["米饭", "沙姜鸡", "青菜"],
  酸奶水果: ["高蛋白酸奶", "苹果", "坚果"],
};
export function sums(items) {
  let k = 0,
    p = 0;
  for (let [n, g] of items) {
    k += (food[n][0] * g) / 100;
    p += (food[n][1] * g) / 100;
  }
  return { kcal: Math.round(k), protein: Math.round(p * 10) / 10 };
}
export function goal(c, log = {}, p) {
  const k = log.session?.k || c.k;
  return p[
    log.load ||
      (["rest", "walk"].includes(k)
        ? "rest"
        : +log.session?.rpe >= 7
          ? "hard"
          : "light")
  ];
}
export function stats(log, p, c) {
  const ms = log.meals || [],
    all = ms.filter(Boolean),
    target = goal(c, log, p),
    kcal = all.reduce((x, m) => x + m.kcal, 0),
    protein = all.reduce((x, m) => x + (m.protein || 0), 0),
    miss = meals.slice(0, 3).filter((_, i) => !ms[i]),
    left = target - kcal;
  let advice = !all.length
    ? "记下餐食和份量后，这里会汇总你今天的热量和蛋白质。"
    : miss.length
      ? "已记录 " +
        fmt(kcal) +
        " kcal。" +
        miss.join("、") +
        "尚未记录，暂不判断全天是否吃够。"
      : (left > 200
          ? "比参考量少约 " + fmt(left) + " kcal。若仍饿，可加一份酸奶和水果。"
          : left < -200
            ? "比参考量多约 " + fmt(-left) + " kcal。明天照常吃饭，无需补练。"
            : "热量已接近参考量。") +
        (all.some((m) => m.protein == null)
          ? " 部分餐食未填写蛋白质。"
          : p.protein - protein > 15
            ? " 蛋白质还差约 " +
              Math.round(p.protein - protein) +
              " g，可考虑鱼、蛋或豆制品。"
            : " 蛋白质接近或达到参考值。");
  return { ms, kcal, protein, target, advice, count: 3 - miss.length };
}
