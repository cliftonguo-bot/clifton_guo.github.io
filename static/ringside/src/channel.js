import { checkChange, summary, differences, fileId } from "./replica.js";

const encode = new TextEncoder(),
  decode = new TextDecoder();
const size = 12 * 1024,
  max = 80 * 1024 * 1024;
const random = (n) => crypto.getRandomValues(new Uint8Array(n));
export const newKey = () =>
  btoa(String.fromCharCode(...random(32)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .slice(0, 43);
export const validKey = (key) =>
  typeof key === "string" && /^[\w-]{43}$/.test(key);
function raw(key) {
  if (!validKey(key)) throw Error("配对码无效");
  return Uint8Array.from(
    atob(key.replaceAll("-", "+").replaceAll("_", "/") + "="),
    (v) => v.charCodeAt(0),
  );
}
export async function address(key) {
  const b = await crypto.subtle.digest("SHA-256", raw(key));
  return (
    "ringside-" +
    Array.from(new Uint8Array(b).slice(0, 16), (v) =>
      v.toString(16).padStart(2, "0"),
    ).join("")
  );
}
// Each connection has two fresh random nonces. Derive an independent key for
// that session, then use disjoint counters for its two ordered directions.
async function sessionKey(key, local, remote, side) {
  const master = await crypto.subtle.importKey("raw", raw(key), "HKDF", false, [
    "deriveKey",
  ]);
  return crypto.subtle.deriveKey(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt: new Uint8Array(
        side ? [...remote, ...local] : [...local, ...remote],
      ),
      info: encode.encode("ringside journal paired session v1"),
    },
    master,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
function nonce(side, count) {
  const bytes = new Uint8Array(12);
  bytes[0] = side;
  new DataView(bytes.buffer).setBigUint64(4, BigInt(count));
  return { name: "AES-GCM", iv: bytes };
}
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
export function startSession(conn, { key, side }, db, callbacks) {
  const local = random(32);
  let aes,
    sendCount = 0,
    recvCount = 0,
    active = true,
    receiver = Promise.resolve(),
    sender = Promise.resolve(),
    buffer = [],
    length = 0,
    pending = null,
    parts = [],
    received = 0,
    confirmed = false,
    initialSend = false,
    initialReceive = false;
  const fail = (e) => {
    if (!active) return;
    active = false;
    callbacks.error(e);
    conn.close();
  };
  function queue(action) {
    sender = sender
      .then(async () => {
        if (active) await action();
      })
      .catch(fail);
  }
  async function frame(tag, data) {
    if (!active || !conn.open) throw Error("连接中断");
    let checks = 0;
    while (
      (conn.dataChannel?.bufferedAmount || 0) > 512 * 1024 ||
      conn.bufferSize > 2
    ) {
      if (!conn.open || !active || checks++ > 600) throw Error("网络连接超时");
      await delay(25);
    }
    const bytes = new Uint8Array(data.length + 1);
    bytes[0] = tag;
    bytes.set(data, 1);
    const packet = await crypto.subtle.encrypt(
      nonce(side, sendCount++),
      aes,
      bytes,
    );
    if (active && conn.open) conn.send(packet);
  }
  async function json(obj) {
    const b = encode.encode(JSON.stringify(obj));
    for (let i = 0; i < b.length; i += size)
      await frame(i + size >= b.length ? 1 : 0, b.subarray(i, i + size));
  }
  const sendIndex = () =>
    queue(async () => json({ t: "index", stamps: summary(await db.logs()) }));
  async function sendUpdates(stamps) {
    const list = differences(await db.logs(), stamps);
    for (const item of list) {
      if (!active) return;
      const id = fileId(item.slot, item.value);
      const file = id ? await db.readFile(id) : null;
      if (id && !file) throw Error("有媒体文件无法读取，请检查原设备");
      await json({
        t: "delta",
        item,
        length: file?.size || 0,
        mime: file?.type || "",
      });
      if (file) {
        for (let i = 0; i < file.size; i += size) {
          const bytes = new Uint8Array(
            await file.slice(i, i + size).arrayBuffer(),
          );
          await frame(2, bytes);
          if (i % (size * 80) === 0)
            callbacks.status(
              "发送媒体 " + Math.round((i / file.size) * 100) + "%",
            );
        }
      }
    }
    await json({ t: "end" });
  }
  async function handle(obj) {
    if (!confirmed && obj.t !== "ready") throw Error("配对验证失败");
    if (obj.t === "ready") {
      if (confirmed) throw Error("重复验证");
      confirmed = true;
      callbacks.status("同步中");
      sendIndex();
    } else if (obj.t === "need") {
      sendIndex();
    } else if (obj.t === "index") {
      queue(() => sendUpdates(obj.stamps));
    } else if (obj.t === "delta") {
      checkChange(obj.item);
      if (fileId(obj.item.slot, obj.item.value)) {
        if (
          !Number.isInteger(obj.length) ||
          obj.length < 1 ||
          obj.length > max ||
          !/^(image|video)\//.test(obj.mime)
        )
          throw Error("媒体格式异常");
        pending = obj;
        parts = [];
        received = 0;
      } else await db.applyChange(obj.item);
    } else if (obj.t === "end") {
      await callbacks.refresh();
      initialReceive = true;
      if (initialSend) callbacks.done();
      queue(() => json({ t: "ack" }));
    } else if (obj.t === "ack") {
      initialSend = true;
      if (initialReceive) callbacks.done();
    } else throw Error("同步版本不兼容");
  }
  async function receive(data) {
    if (!active) return;
    const rawData = new Uint8Array(
      data instanceof Blob ? await data.arrayBuffer() : data,
    );
    if (!aes) {
      if (rawData.length !== 32) throw Error("配对信号无效");
      aes = await sessionKey(key, local, rawData, side);
      queue(() => json({ t: "ready" }));
      return;
    }
    if (rawData.length > size + 17) throw Error("无效数据");
    const b = new Uint8Array(
      await crypto.subtle.decrypt(nonce(1 - side, recvCount++), aes, rawData),
    );
    const tag = b[0],
      part = b.subarray(1);
    if (!active) return;
    if (pending) {
      if (tag !== 2 || (received += part.length) > pending.length)
        throw Error("文件不完整");
      parts.push(part);
      if (parts.length % 80 === 0)
        callbacks.status(
          "接收媒体 " + Math.round((received / pending.length) * 100) + "%",
        );
      if (received === pending.length) {
        await db.applyChange(
          pending.item,
          new Blob(parts, { type: pending.mime }),
        );
        pending = null;
        parts = [];
      }
    } else {
      if (tag > 1 || (length += part.length) > 16 * 1024 * 1024)
        throw Error("记录过大");
      buffer.push(part);
      if (tag === 1) {
        const msg = JSON.parse(
          decode.decode(await new Blob(buffer).arrayBuffer()),
        );
        buffer = [];
        length = 0;
        await handle(msg);
      }
    }
  }
  conn.on("data", (data) => {
    receiver = receiver.then(() => receive(data)).catch(fail);
  });
  conn.on("close", () => {
    active = false;
  });
  conn.send(local.buffer);
  return {
    notify() {
      if (confirmed) queue(() => json({ t: "need" }));
    },
    sync() {
      if (confirmed) {
        sendIndex();
        queue(() => json({ t: "need" }));
      }
    },
    stop() {
      active = false;
    },
  };
}
