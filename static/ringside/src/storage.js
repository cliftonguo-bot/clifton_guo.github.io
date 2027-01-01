import { mark, merge, fileId, valueOf, checkChange } from "./replica.js";
// IndexedDB keeps the media as blobs instead of encoding them into the journal.
// A revision check prevents stale tabs from overwriting a newer entry.
let connection;
function openDB() {
  if (!connection)
    connection = new Promise((resolve, reject) => {
      const req = indexedDB.open("ringside-journal-v1", 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        db.createObjectStore("days", { keyPath: "key" });
        db.createObjectStore("files");
      };
      req.onsuccess = () => {
        req.result.onversionchange = () => {
          req.result.close();
          connection = null;
        };
        resolve(req.result);
      };
      req.onerror = () => reject(req.error);
    }).catch((err) => {
      connection = null;
      throw err;
    });
  return connection;
}
export async function readLogs(start) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("days", "readwrite");
    const days = tx.objectStore("days"),
      all = days.getAll();
    let logs;
    all.onsuccess = () => {
      logs = Object.fromEntries(all.result.map(({ key, data }) => [key, data]));
      if (!logs.profile) {
        logs.profile = { start, rev: 0 };
      }
      for (const [key, row] of Object.entries(logs)) {
        if (!row._t) {
          const data = mark(key, {}, row, true);
          logs[key] = data;
          days.put({ key, data });
        }
      }
    };
    tx.oncomplete = () => resolve(logs);
    tx.onabort = () => reject(tx.error || new Error("无法读取本机记录"));
  });
}
export async function readFile(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const req = db.transaction("files").objectStore("files").get(id);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export async function commit(
  key,
  rev,
  data,
  id,
  file,
  remove,
  extraFiles = [],
) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["days", "files"], "readwrite");
    const days = tx.objectStore("days"),
      files = tx.objectStore("files");
    const current = days.get(key);
    let error;
    current.onsuccess = () => {
      if ((current.result?.data.rev ?? 0) !== rev) {
        error = new Error("其他页面已经修改这条记录，请刷新后重试。");
        tx.abort();
        return;
      }
      try {
        if (file) files.add(file.slice(0, file.size, file.type), id);
        for (const [fileId, media] of extraFiles) files.add(media, fileId);
        if (remove) files.delete(remove);
        const updated = mark(key, current.result?.data || {}, data);
        days.put({ key, data: { ...updated, rev: rev + 1 } });
      } catch (err) {
        error = err;
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve(rev + 1);
    tx.onabort = () =>
      reject(error || tx.error || new Error("本机保存失败，请检查可用空间"));
  });
}

// Apply a complete remote edit and its media atomically. Re-read the local
// version in this transaction in case a form was saved during the transfer.
export async function applyChange(change, file) {
  checkChange(change);
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(["days", "files"], "readwrite");
    const days = tx.objectStore("days"),
      files = tx.objectStore("files");
    let changed = false,
      error;
    const req = days.get(change.key);
    req.onsuccess = () => {
      try {
        const old = req.result?.data || {},
          next = merge(old, change);
        if (!next) return;
        const id = fileId(change.slot, change.value);
        const prior = fileId(change.slot, valueOf(old, change.slot));
        if (id && !file) throw Error("缺少关联文件");
        if (id) files.put(file, id);
        if (prior && prior !== id) files.delete(prior);
        days.put({ key: change.key, data: next });
        changed = true;
      } catch (e) {
        error = e;
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve(changed);
    tx.onabort = () => reject(error || tx.error || new Error("同步保存失败"));
  });
}
