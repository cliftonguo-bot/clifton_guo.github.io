let rt, init;
const models = {};
async function infer(name, pixels, n) {
  if (!init)
    init = (async () => {
      rt = await import("./lite/core.js");
      await rt.loadLiteRt(
        new URL("./vision/litert_wasm_compat_internal.js", document.baseURI)
          .href,
      );
    })().catch((e) => {
      init = null;
      throw e;
    });
  await init;
  if (!models[name])
    models[name] = rt
      .loadAndCompile(
        new URL("./vision/" + name + ".tflite", document.baseURI).href,
        { accelerator: "wasm" },
      )
      .catch((e) => {
        delete models[name];
        throw e;
      });
  const model = await models[name],
    input = new rt.Tensor(pixels, [1, n, n, 3]);
  let out = [];
  try {
    out = await model.run(input);
    return [await out[0].data(), await out[1].data()];
  } finally {
    input.delete();
    for (let t of out) t.delete();
  }
}
function imageData(source, n, size, x, y, offset) {
  const cv = document.createElement("canvas");
  cv.width = cv.height = n;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, n, n);
  const scale = n / size;
  ctx.drawImage(
    source,
    n / 2 - x * scale,
    n / 2 - y * scale,
    source.width * scale,
    source.height * scale,
  );
  const input = new Float32Array(n * n * 3),
    a = ctx.getImageData(0, 0, n, n).data;
  for (let i = 0, j = 0; i < a.length; i += 4)
    for (let k = 0; k < 3; k++)
      input[j++] = offset ? (a[i + k] - 127.5) / 127.5 : a[i + k] / 255;
  return input;
}
export async function photo(f) {
  const src = URL.createObjectURL(f),
    img = new Image();
  try {
    img.src = src;
    await img.decode();
  } finally {
    URL.revokeObjectURL(src);
  }
  const cv = document.createElement("canvas"),
    s = Math.min(1, 1280 / Math.max(img.width, img.height));
  cv.width = img.width * s;
  cv.height = img.height * s;
  cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
  const blob = await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.88));
  return { cv, blob };
}
const classes = [
  "香蕉",
  "苹果",
  "三明治",
  "橙子",
  "西兰花",
  "胡萝卜",
  "热狗",
  "披萨",
  "甜甜圈",
  "蛋糕",
];
export async function recognize(cv) {
  const [score] = await infer(
    "efficientdet_lite0",
    imageData(
      cv,
      320,
      Math.max(cv.width, cv.height),
      cv.width / 2,
      cv.height / 2,
      true,
    ),
    320,
  );
  const found = new Set();
  for (let i = 0; i < score.length; i += 90) {
    let j = 0;
    for (let k = 1; k < 90; k++) if (score[i + k] > score[i + j]) j = k;
    if (j >= 51 && j <= 60 && score[i + j] > 0.37) found.add(classes[j - 51]);
  }
  return [...found];
}
const sigmoid = (x) => 1 / (1 + Math.exp(-x));
const anchors = [];
for (const [stride, count] of [
  [8, 2],
  [16, 2],
  [32, 6],
])
  for (let y = stride / 2; y < 224; y += stride)
    for (let x = stride / 2; x < 224; x += stride)
      for (let i = 0; i < count; i++) anchors.push([x, y]);
async function detect(c, t) {
  const w = c.width,
    h = c.height,
    size = Math.max(w, h);
  const [box, scores] = await infer(
    "pose_detector",
    imageData(c, 224, size, w / 2, h / 2, true),
    224,
  );
  let j = 0;
  for (let i = 1; i < scores.length; i++) if (scores[i] > scores[j]) j = i;
  if (sigmoid(scores[j]) < 0.55) return null;
  const point = (i) => [
    anchors[i][0] + box[i * 12 + 4],
    anchors[i][1] + box[i * 12 + 5],
  ];
  const [a, b] = point(j),
    r = Math.hypot(
      box[j * 12 + 6] - box[j * 12 + 4],
      box[j * 12 + 7] - box[j * 12 + 5],
    );
  if (r < 12 || r > 300) return null;
  for (let i = 0; i < scores.length; i++)
    if (sigmoid(scores[i]) > 0.64) {
      const [u, v] = point(i);
      if (Math.hypot(u - a, v - b) > r * 0.72) return "multi";
    }
  const cx = w / 2 + ((a - 112) * size) / 224,
    cy = h / 2 + ((b - 112) * size) / 224,
    side = (r * 2.5 * size) / 224;
  const [data, conf] = await infer(
    "pose_landmarks_detector",
    imageData(c, 256, side, cx, cy, false),
    256,
  );
  if (conf[0] < 0.55) return null;
  const l = Array.from({ length: 33 }, (_, i) => ({
    x: cx + (data[i * 5] / 256 - 0.5) * side,
    y: cy + (data[i * 5 + 1] / 256 - 0.5) * side,
    ok: sigmoid(data[i * 5 + 3]) > 0.55 && sigmoid(data[i * 5 + 4]) > 0.6,
  }));
  const visible = (...ids) =>
    ids.every(
      (i) => l[i].ok && l[i].x > 0 && l[i].x < w && l[i].y > 0 && l[i].y < h,
    );
  if (!visible(11, 12, 23, 24)) return null;
  const sh = (l[11].y + l[12].y) / 2,
    hip = (l[23].y + l[24].y) / 2,
    len = hip - sh;
  if (len < h * 0.1) return null;
  const frame = {
    t,
    coords: [15, 16, 25, 26, 27, 28].map((i) =>
      visible(i) ? [l[i].x / h, l[i].y / h] : null,
    ),
    lean: (l[11].x + l[12].x - l[23].x - l[24].x) / (2 * len),
  };
  if (visible(15, 16)) {
    const hands = [l[15].y, l[16].y].map((y) => (y - sh) / len);
    frame.low = Math.min(...hands) > 0.15;
    frame.both = Math.max(...hands) < 0.055;
    const reach = [15, 16].map((i) => Math.abs(l[i].x - l[i - 4].x) / len);
    if (Math.max(...reach) > 0.74 && Math.min(...reach) < 0.55)
      frame.guard = hands[reach[0] > reach[1] ? 1 : 0] < 0.08;
  }
  if (visible(25, 26, 27, 28)) {
    const dy = Math.abs(l[27].y - l[28].y) / len;
    frame.lift = dy > 0.55 && Math.min(l[25].y, l[26].y) < hip + 0.43 * len;
    frame.down = dy < 0.22 && Math.min(l[25].y, l[26].y) > hip + 0.22 * len;
  }
  return frame;
}
export function review(frames, total, mode, start, end, multi) {
  const result = {
      start,
      end,
      count: frames.length,
      total,
      good: [],
      watch: [],
    },
    g = result.good,
    b = result.watch;
  if (multi > total * 0.2 || frames.length < Math.max(5, total * 0.35)) {
    result.reason =
      multi > total * 0.2
        ? "多人入镜，无法判断哪位是你。请用单人画面。"
        : "画面中的有效姿态不足。请固定镜头，让肩、髋和双脚同时入镜。";
    return result;
  }
  if (frames[0].coords) {
    const motion = [];
    for (let j = 1; j < frames.length; j++) {
      const a = frames[j - 1],
        b = frames[j];
      if (b.t - a.t > 0.55) continue;
      const shift = b.coords.map((v, i) =>
        v && a.coords[i]
          ? Math.hypot(v[0] - a.coords[i][0], v[1] - a.coords[i][1])
          : 0,
      );
      motion.push(Math.max(...shift));
    }
    if (motion.filter((x) => x > 0.036).length < 2) {
      result.reason =
        "动作变化太小，暂时无法判断连续动作。请选一段从起势到回位的完整组合。";
      return result;
    }
  }
  const punches = frames.filter((f) => f.guard != null),
    cover = punches.filter((f) => f.guard),
    high = frames.filter((f) => f.both);
  if (mode !== "右中扫踢" && punches.length >= 3) {
    if (cover.length >= punches.length * 0.6)
      g.push([
        cover[0].t,
        "单臂前伸的 " +
          punches.length +
          " 帧中，有 " +
          cover.length +
          " 帧另一只手腕在肩线附近或更高。保留这个护手高度。",
      ]);
    if (punches.length - cover.length >= 2)
      b.push([
        punches.find((f) => !f.guard).t,
        "一侧手臂伸展时，另一手腕低于肩线。若此处是直拳，慢放检查非出拳手是否护脸。",
      ]);
  }
  if (!g.length && high.length >= 2)
    g.push([
      high[0].t,
      "有 " +
        high.length +
        " 帧双手腕都在肩线附近或更高。可以用这个时刻对照抱架。",
    ]);
  const dip = frames.find(
    (f, i) => f.low && frames[i + 1]?.low && frames[i + 1].t - f.t < 0.5,
  );
  if (dip && mode !== "右中扫踢" && !dip.lift)
    b.push([
      dip.t,
      "连续画面中双手腕都低于肩线。排除休息和扫踢摆臂后，检查是否需要更快收手。",
    ]);
  if (mode !== "左右直拳") {
    let base, up;
    for (const f of frames) {
      if (f.lift && base && !up && f.t - base.t < 0.8) up = f;
      if (!f.down) continue;
      if (up && f.t - up.t < 2) {
        const after = frames.find(
          (x) => x.t - f.t > 0.25 && x.t - f.t < 0.7 && x.down,
        );
        if (after) {
          if (Math.abs(after.lean - base.lean) < 0.2)
            g.unshift([
              f.t,
              "抬腿后双脚回到相近高度，躯干侧倾也接近起腿前。保留这个回位节奏。",
            ]);
          else
            b.unshift([
              f.t,
              "脚落下后，躯干侧倾与起腿前有差异。慢放确认是否需要多跨一步才能站稳。",
            ]);
          break;
        }
      }
      base = f;
      up = null;
    }
  }
  if (!g.length && !b.length)
    result.reason =
      "检测到了身体，但没有足够清楚的抱架或起落腿动作。试试换一个片段。";
  return result;
}
function wait(v, event, act) {
  return new Promise((ok, no) => {
    function done(e) {
      clearTimeout(timer);
      v.removeEventListener(event, done);
      v.removeEventListener("error", done);
      if (e?.type === event) ok();
      else no(Error("请使用兼容的 MP4 视频"));
    }
    const timer = setTimeout(done, 12000);
    v.addEventListener(event, done);
    v.addEventListener("error", done);
    act();
  });
}
export async function analyze(blob, start, mode, progress, signal) {
  const v = document.createElement("video"),
    url = URL.createObjectURL(blob);
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  try {
    await wait(v, "loadeddata", () => {
      v.src = url;
      v.load();
    });
    const end = Math.min(start + 20, v.duration),
      total = Math.ceil((end - start) * 6);
    if (!Number.isFinite(total) || total < 6) throw Error("请至少保留一秒");
    const c = document.createElement("canvas"),
      s = Math.min(1, 700 / Math.max(v.videoWidth, v.videoHeight));
    c.width = v.videoWidth * s;
    c.height = v.videoHeight * s;
    const frames = [];
    let multi = 0,
      moving = 0,
      previous;
    const mini = document.createElement("canvas");
    mini.width = 72;
    mini.height = 64;
    const scan = mini.getContext("2d", { willReadFrequently: true });
    for (let i = 0; i < total; i++) {
      if (signal.aborted) return null;
      const t = start + ((end - start) * (i + 0.25)) / total;
      await wait(v, "seeked", () => (v.currentTime = t));
      c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
      scan.drawImage(c, 0, 0, 72, 64);
      const pixels = scan.getImageData(0, 0, 72, 64).data;
      if (previous) {
        let count = 0;
        for (let q = 0; q < pixels.length; q += 4)
          if (Math.abs(pixels[q + 1] - previous[q + 1]) > 18) count++;
        if (count > 36) moving++;
      }
      previous = pixels;
      const f = await detect(c, +t.toFixed(2));
      if (f === "multi") multi++;
      else if (f) frames.push(f);
      if (!signal.aborted) progress(Math.round(((i + 1) / total) * 100));
    }
    if (moving < 2)
      return {
        start,
        end,
        total,
        count: frames.length,
        good: [],
        watch: [],
        reason:
          "画面几乎静止，暂时无法判断连续动作。请选一段从起势到回位的完整组合。",
      };
    return review(frames, total, mode, start, end, multi);
  } finally {
    v.removeAttribute("src");
    v.load();
    URL.revokeObjectURL(url);
  }
}
