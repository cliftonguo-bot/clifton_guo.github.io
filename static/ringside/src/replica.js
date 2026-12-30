// Merge each meal, video and body measurement independently. The revision used
// by the local form is never replicated. Null slots are retained as tombstones.
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const keyForm = /^(profile|\d{4}-\d\d-\d\d)$/;
const regular = ["plan", "session", "load"],
  profile = [
    "start",
    "name",
    "cycle",
    "steps",
    "protein",
    "sleep",
    "hard",
    "light",
    "rest",
  ];
const idForm = /^[\w-]{1,80}$/;
export function valueOf(row, slot) {
  if (slot.startsWith("meal:"))
    return row.meals?.[Number(slot.slice(5))] ?? null;
  if (slot.startsWith("clip:"))
    return row.clips?.find((c) => c.id === slot.slice(5)) ?? null;
  if (slot.startsWith("body:")) return row.body?.[slot.slice(5)] ?? null;
  return row[slot] ?? null;
}
function slots(key, row) {
  const keys =
    key === "profile"
      ? profile
      : [
          ...regular,
          "meal:0",
          "meal:1",
          "meal:2",
          "meal:3",
          ...Object.keys(row.body || {}).map((n) => "body:" + n),
          ...(row.clips || []).map((v) => "clip:" + v.id),
        ];
  return keys;
}
export function mark(key, before, data, seed = false) {
  const stamps = { ...before._t };
  const previous = Math.max(
    0,
    ...Object.values(stamps).map((x) => Number(x.slice(0, 13)) || 0),
  );
  const now = String(Math.max(Date.now(), previous + 1)).padStart(13, "0");
  const id = crypto.randomUUID();
  for (const k of new Set([...slots(key, before), ...slots(key, data)])) {
    const v = valueOf(data, k);
    if (!same(v, valueOf(before, k))) {
      const date = seed
        ? key === "profile" && k === "start" && !data.rev
          ? String(99999999 - Number(v.replaceAll("-", ""))).padStart(13, "0")
          : "0000100000000"
        : now;
      stamps[k] = date + "-" + id;
    }
  }
  return { ...data, _t: stamps };
}
export function summary(logs) {
  return Object.fromEntries(
    Object.entries(logs).map(([key, row]) => [key, row._t || {}]),
  );
}
export function differences(logs, remote) {
  const changes = [];
  for (const [key, row] of Object.entries(logs)) {
    for (const [slot, stamp] of Object.entries(row._t || {})) {
      if (stamp > (remote[key]?.[slot] || ""))
        changes.push({ key, slot, stamp, value: valueOf(row, slot) });
    }
  }
  return changes;
}
export function fileId(slot, value) {
  return (
    (slot.startsWith("clip:")
      ? value?.id
      : slot.startsWith("meal:")
        ? value?.image
        : null) || null
  );
}
export function checkChange({ key, slot, stamp, value }) {
  if (
    !keyForm.test(key) ||
    typeof slot !== "string" ||
    !/^\d{13}-[a-f\d-]{36}$/.test(stamp)
  )
    throw Error("记录版本不兼容");
  const valid =
    key === "profile"
      ? profile.includes(slot)
      : regular.includes(slot) ||
        /^(meal:[0-3]|clip:[\w-]{1,80}|body:[a-zA-Z]{1,32})$/.test(slot);
  if (!valid || slot === "body:constructor") throw Error("无法识别记录类型");
  const id = fileId(slot, value);
  if (id && !idForm.test(id)) throw Error("文件编号异常");
  if (
    value != null &&
    slot.startsWith("clip:") &&
    (!id || id !== slot.slice(5))
  )
    throw Error("视频编号不匹配");
  if (
    value != null &&
    slot.startsWith("meal:") &&
    (!Array.isArray(value.items) || !Number.isFinite(value.kcal))
  )
    throw Error("餐食数据不完整");
  if (key === "profile" && slot === "start" && !/^\d{4}-\d\d-\d\d$/.test(value))
    throw Error("日期不正确");
}
export function merge(row, change) {
  checkChange(change);
  const { slot, stamp, value } = change;
  if ((row._t?.[slot] || "") >= stamp) return null;
  const next = {
    ...row,
    rev: (row.rev || 0) + 1,
    _t: { ...row._t, [slot]: stamp },
  };
  if (slot.startsWith("meal:")) {
    next.meals = [...(row.meals || [])];
    next.meals[Number(slot.slice(5))] = value;
  } else if (slot.startsWith("clip:")) {
    next.clips = (row.clips || []).filter((c) => c.id !== slot.slice(5));
    if (value) next.clips.push(value);
    next.clips.sort(
      (a, b) =>
        next._t["clip:" + a.id].localeCompare(
          next._t["clip:" + b.id].toString(),
        ) || a.id.localeCompare(b.id),
    );
  } else if (slot.startsWith("body:")) {
    next.body = { ...row.body };
    if (value == null) delete next.body[slot.slice(5)];
    else next.body[slot.slice(5)] = value;
    if (!Object.keys(next.body).length) next.body = null;
  } else next[slot] = value;
  return next;
}
