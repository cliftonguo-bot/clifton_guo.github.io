import { menu } from "./menu.js";
import { food, sums } from "./program.js";

export const dish = (name) => menu.find((row) => row[0] === name && row[2]);
export function portions(names, share = 1) {
  const list = new Map();
  for (const name of names) {
    const weights =
      dish(name)?.[2] ||
      (Object.hasOwn(food, name) ? { [name]: food[name][2] } : {});
    for (const [key, g] of Object.entries(weights))
      list.set(key, (list.get(key) || 0) + g);
  }
  return [...list].map(([key, g]) => [key, Math.round(g * share)]);
}
export const range = (kcal) => [
  Math.round((kcal * 0.83) / 10) * 10,
  Math.round((kcal * 1.22) / 10) * 10,
];
export const portionKcal = (names) => sums(portions(names)).kcal;

let ready;
const asset = (name) => new URL("./vision/meal/" + name, document.baseURI).href;
async function get(name) {
  const response = await fetch(asset(name), { cache: "force-cache" });
  if (!response.ok) throw Error("未能下载餐照模型");
  return response.arrayBuffer();
}
async function load(progress) {
  const ort = await import(asset("ort.wasm.min.mjs"));
  ort.env.wasm.wasmPaths = asset("");
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
  const bytes = new Uint8Array(89117001);
  let index = 0,
    loaded = 0;
  async function pull() {
    while (index < 9) {
      const i = index++;
      const part = new Uint8Array(await get("clip-0" + i));
      if (part.length !== Math.min(10000000, bytes.length - i * 10000000))
        throw Error("下载不完整");
      bytes.set(part, i * 10000000);
      loaded += part.length;
      progress(
        "正在准备本机识别 · " +
          Math.round((loaded / bytes.length) * 100) +
          "% · 首次约 100 MB",
      );
    }
  }
  await Promise.all([pull(), pull(), pull()]);
  const labels = new Float32Array(await get("labels.f32"));
  if (labels.length !== 512 * menu.length) throw Error("菜单版本不匹配");
  progress("正在加载餐照模型…");
  const session = await ort.InferenceSession.create(bytes, {
    executionProviders: ["wasm"],
    graphOptimizationLevel: "all",
  });
  return { session, ort, labels };
}
export function rank(embedding, labels) {
  const magnitude = Math.hypot(...embedding) || 1;
  return menu.map(([name, , recipe, kind], i) => {
    let sum = 0;
    for (let j = 0; j < 512; j++) sum += embedding[j] * labels[i * 512 + j];
    return { name, recipe, kind, score: sum / magnitude };
  });
}
function best(rows) {
  return [...rows].sort((a, b) => b.score - a.score);
}
// Combine whole-image and centre crops. Only add an extra side after independent visual evidence.
export function choose(full, centre, corners, objects = []) {
  const ranked = best(
    full.map((row, i) => ({
      ...row,
      score: row.score * 0.42 + centre[i].score * 0.58,
    })),
  );
  const first = ranked[0];
  if (!first.recipe || first.score < 0.215)
    return {
      names: [],
      alternatives: best(ranked.filter((x) => x.recipe))
        .slice(0, 3)
        .map((x) => x.name),
      uncertain: true,
    };
  const names = [first.name];
  const side = best(
    corners
      .map((rows) => best(rows)[0])
      .filter(
        (x) => x.kind === "side" && x.name !== first.name && x.score > 0.27,
      ),
  );
  if (
    !first.kind &&
    first.recipe["米饭"] &&
    !first.recipe["西兰花"] &&
    (objects.includes("西兰花") || side.some((x) => x.name === "蒜蓉西兰花"))
  )
    names.push("蒜蓉西兰花");
  const options = ranked
    .filter((x) => x.recipe && !names.includes(x.name))
    .slice(0, 3)
    .map((x) => x.name);
  return {
    names,
    alternatives: options,
    uncertain: first.score - ranked[1].score < 0.015,
  };
}
export function normalize(rgba) {
  const n = 224 * 224,
    data = new Float32Array(3 * n);
  const mean = [0.48145466, 0.4578275, 0.40821073],
    std = [0.26862954, 0.26130258, 0.27577711];
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < n; i++)
      data[j * n + i] = (rgba[4 * i + j] / 255 - mean[j]) / std[j];
  return data;
}
export async function estimate(canvas, objects, progress, cancelled) {
  if (!ready)
    ready = load(progress).catch((e) => {
      ready = null;
      throw e;
    });
  const { ort, labels, session } = await ready;
  const mini = document.createElement("canvas");
  mini.width = mini.height = 224;
  const ctx = mini.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingQuality = "high";
  const { width: w, height: h } = canvas;
  const view = async (x, y, width, height) => {
    if (cancelled()) throw Error("取消");
    ctx.drawImage(canvas, x * w, y * h, width * w, height * h, 0, 0, 224, 224);
    const input = new ort.Tensor(
      "float32",
      normalize(ctx.getImageData(0, 0, 224, 224).data),
      [1, 3, 224, 224],
    );
    let out;
    try {
      out = await session.run({ pixel_values: input });
      return rank(out.image_embeds.data, labels);
    } finally {
      input.dispose();
      if (out) Object.values(out).forEach((v) => v.dispose());
    }
  };
  progress("正在比较主食和常见菜式…");
  const full = await view(0, 0, 1, 1);
  const centre =
    w >= h ? await view(0.15, 0, 0.7, 1) : await view(0, 0.15, 1, 0.7);
  const corners = [];
  if (best(full)[0].recipe && best(full)[0].score > 0.215) {
    progress("正在检查配菜…");
    for (const [x, y] of [
      [0.55, 0],
      [0, 0],
      [0.55, 0.42],
      [0, 0.42],
    ])
      corners.push(await view(x, y, 0.45, 0.58));
  }
  return choose(full, centre, corners, objects);
}
