import { useState, useEffect, useRef } from "react";
import {
  RefreshCw,
  Smartphone,
  ScanLine,
  Copy,
  Unlink,
  Link2,
} from "lucide-react";
import { newKey, validKey, address, startSession } from "./channel";
import { readLogs, readFile, applyChange } from "./storage";
import { defaults } from "./program";

const store = "ringside-direct-pair-v1";
const saved = () => {
  try {
    const x = JSON.parse(localStorage.getItem(store));
    if (x && validKey(x.key) && [0, 1].includes(x.side)) return x;
  } catch {}
  return null;
};
function extract(text) {
  const candidate = text.trim().split("#pair=").at(-1);
  return validKey(candidate) ? candidate : "";
}
let invite = "";
if (location.hash.startsWith("#pair=")) {
  invite = extract(location.hash);
  history.replaceState(history.state, "", location.pathname + location.search);
}
const db = { logs: () => readLogs(defaults.start), readFile, applyChange };
export const notifySaved = () =>
  window.dispatchEvent(new Event("ringside-saved"));

export function connectPair(pair, callbacks) {
  let live = true,
    peer,
    conn,
    session,
    retry,
    stalled;
  const status = (x) => {
    if (live) callbacks.status(x);
  };
  const disconnected = (message) => {
    clearTimeout(stalled);
    session?.stop();
    session = null;
    const old = conn;
    conn = null;
    old?.close();
    status(message);
    if (live && !retry)
      retry = setTimeout(() => {
        retry = null;
        start();
      }, 12000);
  };
  function attach(c) {
    if (!live || conn) {
      c.close();
      return;
    }
    clearTimeout(retry);
    retry = null;
    conn = c;
    status("连接中");
    clearTimeout(stalled);
    stalled = setTimeout(() => {
      if (conn === c) disconnected("网络超时，等待重试");
    }, 30000);
    c.on("close", () => {
      if (conn === c) disconnected("等待另一台设备");
    });
    c.on("error", () => {
      if (conn === c) disconnected("连接失败，等待重试");
    });
    c.on("open", () => {
      if (!live || c !== conn) return;
      status("验证配对");
      session = startSession(c, pair, db, {
        refresh: async () => {
          if (live) await callbacks.refresh();
        },
        status: (x) => {
          clearTimeout(stalled);
          status(x);
        },
        done: () => {
          if (live && c === conn) callbacks.done();
        },
        error: (e) => {
          if (live && conn === c)
            disconnected(
              e.name === "QuotaExceededError"
                ? "本机空间不足"
                : "同步中断，等待重试",
            );
        },
      });
    });
  }
  async function start() {
    if (!live || conn) return;
    const old = peer;
    peer = null;
    old?.destroy();
    try {
      const [{ Peer }, id] = await Promise.all([
        import("peerjs"),
        address(pair.key),
      ]);
      if (!live) return;
      const p = pair.side ? new Peer() : new Peer(id);
      peer = p;
      const current = () => live && p === peer;
      p.on("open", () => {
        if (!current()) return;
        status("等待另一台设备");
        if (pair.side)
          attach(p.connect(id, { reliable: true, serialization: "raw" }));
      });
      p.on("connection", (c) => {
        if (current() && !pair.side && c.serialization === "raw") attach(c);
        else c.close();
      });
      p.on("error", (e) => {
        if (!current() || conn?.open) return;
        disconnected(
          e.type === "peer-unavailable"
            ? "等待另一台设备"
            : e.type === "unavailable-id"
              ? "请关闭重复打开的标签页"
              : "无法连接，等待重试",
        );
      });
      p.on("disconnected", () => {
        if (current() && !conn?.open) disconnected("等待重连");
      });
    } catch {
      if (live) disconnected("连接失败，等待重试");
    }
  }
  function more() {
    if (live && session) {
      session.notify();
      status("同步中");
    }
  }
  function sync() {
    if (session) {
      status("同步中");
      session.sync();
    } else if (!conn) {
      clearTimeout(retry);
      retry = null;
      status("正在连接");
      start();
    }
  }
  const resume = () => {
    if (document.visibilityState === "visible" && (!peer?.open || session))
      sync();
  };
  window.addEventListener("ringside-saved", more);
  window.addEventListener("online", sync);
  document.addEventListener("visibilitychange", resume);
  start();
  return {
    sync,
    stop() {
      live = false;
      clearTimeout(retry);
      clearTimeout(stalled);
      session?.stop();
      conn?.close();
      peer?.destroy();
      window.removeEventListener("ringside-saved", more);
      window.removeEventListener("online", sync);
      document.removeEventListener("visibilitychange", resume);
    },
  };
}

export function Sync({ Dialog, ready, refresh }) {
  const [pair, P] = useState(saved),
    [show, H] = useState(!!invite),
    [code, C] = useState(invite),
    [qr, Q] = useState(""),
    [status, S] = useState("正在连接"),
    [error, E] = useState(""),
    [seen, T] = useState(null),
    [writing, W] = useState(false),
    [ask, A] = useState(false),
    [reveal, R] = useState(false);
  const control = useRef(),
    reloader = useRef(refresh);
  reloader.current = refresh;
  const link = pair
    ? location.origin + location.pathname + "#pair=" + pair.key
    : "";
  const expanded =
    pair && pair.side === 0 && (reveal || (!pair.paired && !seen));
  const ok = status === "已同步";
  useEffect(() => {
    if (!ready || !pair) return;
    S("正在连接");
    const c = connectPair(pair, {
      refresh: () => reloader.current(),
      status: S,
      done: () => {
        S("已同步");
        T(new Date());
        R(false);
        try {
          if (saved()?.key === pair.key)
            localStorage.setItem(
              store,
              JSON.stringify({ ...pair, paired: true }),
            );
        } catch {}
      },
    });
    control.current = c;
    return () => {
      control.current = null;
      c.stop();
    };
  }, [pair, ready]);
  useEffect(() => {
    if (!link || !show || !expanded) return;
    let active = true;
    import("qrcode")
      .then((m) =>
        m.default.toDataURL(link, {
          width: 500,
          margin: 2,
          errorCorrectionLevel: "M",
        }),
      )
      .then((s) => {
        if (active) Q(s);
      })
      .catch(() => {
        if (active) E("二维码生成失败，可复制配对链接。");
      });
    return () => {
      active = false;
    };
  }, [link, show, expanded]);
  useEffect(() => {
    const onChange = (e) => {
      if (e.key === store && saved()?.key !== pair?.key) {
        P(saved());
        T(null);
        Q("");
      }
    };
    window.addEventListener("storage", onChange);
    return () => window.removeEventListener("storage", onChange);
  }, [pair]);
  function persist(p) {
    try {
      if (p) localStorage.setItem(store, JSON.stringify(p));
      else localStorage.removeItem(store);
      E("");
      A(false);
      R(false);
      Q("");
      T(null);
      P(p);
      C("");
      invite = "";
    } catch {
      E("浏览器不允许保存配对信息。请使用非无痕窗口。");
    }
  }
  const join = () => {
    const key = extract(code);
    if (!key) return E("请粘贴另一台设备生成的完整链接。");
    persist({ key, side: 1 });
  };
  return (
    <>
      <div className="syncwrap">
        <button
          className={"syncpill " + (ok ? "linked" : "")}
          aria-label="设备同步"
          onClick={() => {
            E("");
            H(true);
          }}
        >
          <RefreshCw />
          <i>{!pair ? "设备同步" : ok ? "已同步" : "同步状态"}</i>
        </button>
      </div>
      {show && (
        <Dialog
          title="设备同步"
          sub="两台设备同时打开网页时自动同步"
          close={() => {
            H(false);
            E("");
            A(false);
            R(false);
          }}
          busy={false}
          error={error}
        >
          <div className="pad stack syncbody">
            <div className="syncIntro">
              <Smartphone />
              <div>
                <b>{pair ? status : "连接手机和电脑"}</b>
                <small>
                  {pair
                    ? seen
                      ? "上次同步 " + seen.toLocaleTimeString("zh-CN")
                      : "保持两台设备的网页打开，首次同步请耐心等待。"
                    : "建议在电脑生成二维码，用手机相机扫码后在常用浏览器中打开。"}
                </small>
              </div>
            </div>
            {!pair ? (
              <>
                <p>
                  开启后，两端会交换训练、饮食、设置、身体记录和原始媒体。相同项目按较新的修改合并，删除也会同步。建议先保留原片。
                </p>
                {!code && (
                  <button
                    className="btn primary"
                    disabled={!ready}
                    onClick={() => persist({ key: newKey(), side: 0 })}
                  >
                    <ScanLine />
                    生成配对二维码
                  </button>
                )}
                <label>
                  在另一台设备上加入
                  <input
                    type="password"
                    autoComplete="off"
                    value={code}
                    onChange={(e) => C(e.target.value)}
                    placeholder="或粘贴配对链接"
                  />
                </label>
                <button
                  className={code ? "btn primary" : "btn outline"}
                  disabled={!ready || !code}
                  onClick={join}
                >
                  <Link2 />
                  {code ? "确认配对并同步" : "连接已有设备"}
                </button>
                {code && (
                  <button
                    className="plain"
                    onClick={() => {
                      C("");
                      invite = "";
                      E("");
                    }}
                  >
                    取消加入
                  </button>
                )}
              </>
            ) : (
              <>
                {expanded && (
                  <>
                    {qr && (
                      <img
                        className="pairqr"
                        src={qr}
                        alt="仅限本人设备扫描的配对二维码"
                      />
                    )}
                    <small>
                      只让自己的另一台设备扫描，再点「确认配对并同步」。二维码和链接相当于访问密钥，切勿公开。
                    </small>
                    <button
                      className="btn outline"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(link);
                          W(true);
                          setTimeout(() => W(false), 2500);
                        } catch {
                          E("复制受限，请使用相机扫码。");
                        }
                      }}
                    >
                      <Copy />
                      {writing ? "已复制，请在另一台设备打开" : "复制配对链接"}
                    </button>
                  </>
                )}
                {!expanded && !pair.side && (
                  <button className="btn outline" onClick={() => R(true)}>
                    显示配对二维码
                  </button>
                )}
                <button
                  className="btn outline"
                  onClick={() => control.current?.sync()}
                >
                  <RefreshCw />
                  立即同步
                </button>
                <small>
                  同步包含所有日志与原始媒体。未配对时不会交换内容。连接不成功时，请关闭重复标签页，保持页面在前台，或让两台设备连接同一个
                  Wi-Fi。配对只支持一对设备。
                </small>
                <button
                  className="plain redtext"
                  onClick={() => (ask ? persist(null) : A(true))}
                >
                  <Unlink />
                  {ask ? "确认解除，本机数据保留" : "解除本机配对"}
                </button>
              </>
            )}
            <small>
              数据仍在本机保存。配对使用 PeerJS
              提供的联网服务建立连接，网络服务可见连接信息，日志和媒体加密传输。没有云端备份。仅连接自己的设备。请勿扫描他人发来的配对码。
            </small>
          </div>
        </Dialog>
      )}
    </>
  );
}
