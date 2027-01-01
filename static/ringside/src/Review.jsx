import { useState, useRef, useEffect } from "react";
import { FileArchive, Play, Repeat2, CheckCircle2, Target } from "lucide-react";
import { parseReview, prepareReview } from "./reviewPack.js";

function time(value) {
  const t = Math.round(value * 10) / 10;
  return (
    String(Math.floor(t / 60)).padStart(2, "0") +
    ":" +
    String(Math.floor(t % 60)).padStart(2, "0") +
    "." +
    (Math.round((t % 1) * 10) % 10)
  );
}
export function ReviewImport({ logs, save, busy, view }) {
  const [pack, set] = useState(),
    [day, D] = useState(""),
    [status, S] = useState(""),
    [reading, R] = useState(false);
  const input = useRef();
  async function load(file) {
    if (!file) return;
    set(null);
    S("");
    R(true);
    try {
      const p = await parseReview(file);
      D(p.date);
      set(p);
    } catch (e) {
      S(
        e instanceof SyntaxError || e instanceof TypeError
          ? "复盘格式有误，请重新下载原始 ZIP 文件。"
          : e.message,
      );
    } finally {
      R(false);
    }
  }
  const plan = pack && prepareReview(logs, pack, day);
  return (
    <div className="pad stack">
      <input
        ref={input}
        hidden
        type="file"
        accept=".zip,application/zip,application/x-zip-compressed"
        onChange={(e) => {
          load(e.target.files[0]);
          e.target.value = "";
        }}
      />
      <button
        className="drop"
        type="button"
        disabled={busy || reading}
        onClick={() => input.current.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (!busy && !reading) load(e.dataTransfer.files[0]);
        }}
      >
        <FileArchive />
        <b>
          {reading
            ? "正在校验视频和评语…"
            : pack
              ? "重新选择复盘包"
              : "选择复盘包"}
        </b>
        <small>直接选择下载的 ZIP 文件，无需解压</small>
      </button>
      {status && (
        <div className="error" role="alert">
          {status}
        </div>
      )}
      {plan && (
        <>
          <div className="rv-lead">
            <small>本组重点</small>
            <b>{pack.clips[0].review.cue}</b>
            {pack.clips.map((c) => (
              <p key={c.id}>
                {c.review.title} · {c.review.points.length} 个标记
              </p>
            ))}
          </div>
          <label>
            归档日期
            <input
              type="date"
              min="2000-01-01"
              max="2099-12-31"
              disabled={busy || plan.fixed}
              value={plan.key}
              onChange={(e) => D(e.target.value)}
            />
          </label>
          <small>
            {plan.fixed
              ? "同一复盘包已归档，已有的视频和笔记会保留。"
              : pack.clips[0].review.basis}
          </small>
          {plan.additions.length ? (
            <button
              className="btn primary wide"
              disabled={busy || !/^20\d\d-\d\d-\d\d$/.test(plan.key)}
              onClick={() => save(plan.key, plan.patch, null, null, plan.media)}
            >
              {busy
                ? "正在写入本机…"
                : "导入 " + plan.additions.length + " 段视频与复盘"}
            </button>
          ) : (
            <button className="btn primary wide" onClick={() => view(plan.key)}>
              已导入 · 查看复盘
            </button>
          )}
        </>
      )}
      <small>
        仅写入此浏览器，保留原有打卡。启用设备配对后，视频与评语会随训练日志同步到配对设备。请妥善保留原始复盘包。
      </small>
    </div>
  );
}
export function Points({ clip, onJump }) {
  const r = clip.review;
  return (
    <div className="rv-points">
      <b>{r.title}</b>
      {r.points.map((p, i) => (
        <button
          className="rv-point"
          type="button"
          key={i}
          onClick={() => onJump(clip, p.at)}
        >
          <span>
            <Play size={11} fill="currentColor" />
            {time(p.at)}
          </span>
          <span>
            <b>{p.label}</b>
            <small>{p.text}</small>
          </span>
        </button>
      ))}
    </div>
  );
}
export function ReviewBoard({ clips, onJump }) {
  const groups = new Map();
  for (const c of clips) {
    if (!groups.has(c.review.group)) groups.set(c.review.group, []);
    groups.get(c.review.group).push(c);
  }
  return (
    <div className="stack">
      {[...groups.values()].map((group) => {
        group.sort((a, b) => a.review.order - b.review.order);
        const r = group[0].review;
        const comparison = group.find(
          (c) => c.review.points.filter((p) => p.compare).length === 2,
        );
        return (
          <div className="stack" key={r.group}>
            <div className="rv-lead">
              <small>下一次只盯一个动作</small>
              <b>{r.cue}</b>
              <p>{r.summary}</p>
            </div>
            {comparison && (
              <button
                type="button"
                className="btn outline"
                onClick={() =>
                  onJump(
                    comparison,
                    comparison.review.points.find((p) => p.compare).at,
                    true,
                  )
                }
              >
                <Repeat2 />
                并排慢放 ·{" "}
                {comparison.review.points
                  .filter((p) => p.compare)
                  .map((p) => time(p.at))
                  .join(" / ")}
              </button>
            )}
            <div className="box positive">
              <CheckCircle2 />
              <div>
                <b>值得保留</b>
                <p>{r.strength}</p>
              </div>
            </div>
            <div className="box">
              <Target />
              <div>
                <b>下一堂课</b>
                {r.drills.map((s, i) => (
                  <p key={i}>{s}</p>
                ))}
              </div>
            </div>
            <small>
              点时间码定位到动作前约 1 秒，按播放键以 0.5 倍速回看。
            </small>
            {group.map((c) => (
              <Points key={c.id} clip={c} onJump={onJump} />
            ))}
            <small>{r.basis}</small>
          </div>
        );
      })}
    </div>
  );
}
// The two contact instants are lined up at t=1 s. Pause after one pass.
export function Compare({ src, clip, main, initial }) {
  const pts = clip.review.points.filter((p) => p.compare);
  const pair = useRef([]),
    [visible, show] = useState(Boolean(initial)),
    [warning, set] = useState("");
  const box = useRef();
  useEffect(() => {
    if (visible && box.current) box.current.scrollIntoView({ block: "center" });
  }, [visible]);
  if (pts.length !== 2) return null;
  const seek = (video, i) => {
    video.pause();
    video.currentTime = pts[i].at;
    video.playbackRate = 0.5;
  };
  function replay() {
    main.current?.pause();
    set("");
    pair.current.forEach((video, i) => {
      if (!video) return;
      video.currentTime = Math.max(0, pts[i].at - 1);
      video.playbackRate = 0.5;
      video
        .play()
        .catch(() => set("此浏览器限制双视频播放，可用下方时间码逐段回看。"));
    });
  }
  return (
    <div className="stack">
      <button
        type="button"
        className="btn outline wide"
        onClick={() => {
          main.current?.pause();
          show(!visible);
        }}
        aria-expanded={visible}
      >
        <Repeat2 />
        {visible ? "收起对照" : "并排对照两次动作"}
      </button>
      {visible && (
        <div className="rv-compare" ref={box}>
          <div>
            {pts.map((p, i) => (
              <div key={i}>
                <video
                  ref={(v) => (pair.current[i] = v)}
                  src={src}
                  playsInline
                  muted
                  preload="metadata"
                  onLoadedMetadata={(e) => seek(e.currentTarget, i)}
                  onTimeUpdate={(e) => {
                    const v = e.currentTarget;
                    if (!v.paused && v.currentTime >= p.at + 1.45) v.pause();
                  }}
                />
                <small>
                  {time(p.at)} · {p.label}
                </small>
              </div>
            ))}
          </div>
          <button type="button" className="btn primary wide" onClick={replay}>
            <Play />
            0.5× 同时回放
          </button>
          {warning && <small>{warning}</small>}
        </div>
      )}
    </div>
  );
}
