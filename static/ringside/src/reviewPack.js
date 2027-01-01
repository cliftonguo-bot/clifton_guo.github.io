// Review packs use ordinary ZIP, store mode, with local sizes and CRC32.
// Read slices so a phone never has to inflate or buffer a whole video in JS.
const MiB = 1048576;
const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  for (let j = 0; j < 8; j++) i = (i >>> 1) ^ (i & 1 ? 0xedb88320 : 0);
  return i;
});
async function verify(blob, crc) {
  let v = 0xffffffff;
  for (let i = 0; i < blob.size; i += MiB) {
    const bytes = new Uint8Array(await blob.slice(i, i + MiB).arrayBuffer());
    for (const b of bytes) v = (v >>> 8) ^ crcTable[(v ^ b) & 255];
  }
  if (~v >>> 0 !== crc) throw Error("复盘包内容损坏，请重新下载。");
}
const invalid = () => {
  throw Error("请选择完整的 RINGSIDE 复盘包，保留原始 ZIP 格式。");
};
const str = (v, n = 480) =>
  typeof v === "string" && v.trim() && v.length <= n ? v.trim() : invalid();
const list = (v, n) =>
  Array.isArray(v) && v.length && v.length <= n ? v : invalid();
const segment = (v) =>
  typeof v === "number" && v >= 0 && v < 3600 ? v : invalid();
export async function parseReview(file) {
  if (!file || !file.size || file.size > 160 * MiB) invalid();
  const files = new Map();
  let pos = 0;
  const utf = new TextDecoder();
  while (pos + 30 <= file.size) {
    const h = new DataView(await file.slice(pos, pos + 30).arrayBuffer());
    const sig = h.getUint32(0, true);
    if (sig === 0x02014b50) break;
    if (
      sig !== 0x04034b50 ||
      h.getUint16(6, true) & ~2048 ||
      h.getUint16(8, true) !== 0 ||
      files.size >= 10
    )
      invalid();
    const len = h.getUint32(18, true),
      nameSize = h.getUint16(26, true);
    if (
      len === 0 ||
      len > 80 * MiB ||
      len !== h.getUint32(22, true) ||
      nameSize > 64
    )
      invalid();
    pos += 30;
    const name = utf.decode(
      await file.slice(pos, pos + nameSize).arrayBuffer(),
    );
    pos += nameSize + h.getUint16(28, true);
    if (
      pos + len > file.size ||
      files.has(name) ||
      !/^(report\.json|[1-8]\.mp4|README\.txt)$/.test(name)
    )
      invalid();
    if (!name.endsWith(".mp4") && len > 65536) invalid();
    const data = file.slice(
      pos,
      pos + len,
      name.endsWith(".mp4") ? "video/mp4" : "text/plain",
    );
    await verify(data, h.getUint32(14, true));
    files.set(name, data);
    pos += len;
  }
  const end = new DataView(await file.slice(-22).arrayBuffer());
  if (
    end.byteLength !== 22 ||
    end.getUint32(0, true) !== 0x06054b50 ||
    end.getUint16(10, true) !== files.size ||
    end.getUint32(16, true) !== pos ||
    !files.has("report.json")
  )
    invalid();
  const src = JSON.parse(await files.get("report.json").text());
  if (
    src?.format !== "ringside.review/1" ||
    !/^[a-f0-9]{32}$/.test(str(src.id, 32)) ||
    !/^20\d\d-\d\d-\d\d$/.test(str(src.date, 10)) ||
    !Number.isFinite(Date.parse(src.date)) ||
    new Date(src.date).toISOString().slice(0, 10) !== src.date
  )
    invalid();
  const group = {
    group: src.id,
    cue: str(src.cue, 80),
    summary: str(src.summary),
    strength: str(src.strength),
    drills: list(src.drills, 6).map((s) => str(s, 220)),
    basis: str(src.basis, 160),
  };
  const clips = [],
    media = new Map();
  for (const [order, v] of list(src.clips, 8).entries()) {
    const file = files.get(order + 1 + ".mp4");
    if (
      !file ||
      utf.decode(await file.slice(4, 8).arrayBuffer()) !== "ftyp" ||
      !["拳腿组合", "左右直拳", "右中扫踢"].includes(v.mode)
    )
      invalid();
    const id = "rv_" + src.id + "_" + (order + 1);
    const points = list(v.points, 12).map((p) => ({
      at: segment(p.at),
      label: str(p.label, 26),
      text: str(p.text, 300),
      compare: p.compare === true,
    }));
    const review = {
      ...group,
      order,
      title: str(v.title, 42),
      lead: str(v.lead, 90),
      points,
    };
    clips.push({ id, mode: v.mode, note: "", focus: group.cue, review });
    media.set(id, file);
  }
  if (files.size !== clips.length + 1 + Number(files.has("README.txt")))
    invalid();
  return { date: src.date, clips, media };
}
export function prepareReview(logs, pack, date) {
  const ids = new Set(pack.clips.map((c) => c.id));
  const days = Object.entries(logs).filter(([, v]) =>
    v.clips?.some((c) => ids.has(c.id)),
  );
  const key = days[0]?.[0] || date;
  for (const [, row] of days) for (const c of row.clips) ids.delete(c.id);
  const additions = pack.clips.filter((c) => ids.has(c.id));
  return {
    key,
    fixed: days.length > 0,
    additions,
    patch: { clips: [...(logs[key]?.clips || []), ...additions] },
    media: additions.map((c) => [c.id, pack.media.get(c.id)]),
  };
}
