import { ReviewBoard, ReviewImport, Points, Compare } from "./Review.jsx";
import { Sync, notifySaved } from "./Sync";
import { createRoot } from "react-dom/client";
import { readLogs, readFile, commit } from "./storage";
import { useState as state, useEffect, useRef } from "react";
import {
  Flame,
  Beef,
  Footprints,
  MoonStar,
  LayoutDashboard,
  CalendarDays,
  Clapperboard,
  Utensils,
  Settings,
  ChevronDown,
  ChartNoAxesColumn,
  Activity,
  CalendarClock,
  Video,
  Pencil,
  Plus,
  CloudUpload,
  Sunrise,
  Sun,
  Sunset,
  Apple,
  Dumbbell,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Target,
  X,
  NotebookText,
  Trash2,
  HeartPulse,
  Check,
  Camera,
  Play,
  Clock3,
  ClipboardList,
  CircleHelp,
  NotebookPen,
  ScanLine,
  ImagePlus,
  SlidersHorizontal,
  Eye,
} from "lucide-react";
import {
  defaults,
  meals,
  types,
  today,
  add,
  diff,
  wd,
  md,
  fmt,
  plan,
  upcoming,
  recommendation,
  details,
  food,
  presets,
  sums,
  goal,
  stats,
} from "./program";
import { menu } from "./menu.js";
import { estimate, portions, range, portionKcal } from "./meal";
import { analyze, photo, recognize } from "./vision";
const tabs = [
  ["今日概览", LayoutDashboard],
  ["训练计划", CalendarDays],
  ["视频复盘", Clapperboard],
  ["饮食记录", Utensils],
];
const sec = (x) =>
  Math.floor(x / 60) + ":" + (x % 60).toFixed(1).padStart(4, "0");
function useAsset(id) {
  const [src, set] = state(id ? null : "");
  const current = useRef(0);
  useEffect(() => {
    const token = ++current.current;
    if (id)
      readFile(id)
        .then((f) => {
          if (token === current.current) set(f ? URL.createObjectURL(f) : "");
        })
        .catch(() => {
          if (token === current.current) set("");
        });
    return () => {
      current.current++;
    };
  }, [id]);
  useEffect(
    () => () => {
      if (src?.startsWith("blob:")) URL.revokeObjectURL(src);
    },
    [src],
  );
  return [
    src,
    (url) => {
      current.current++;
      set(url);
    },
  ];
}
function PhotoThumb({ id, name }) {
  const [src] = useAsset(id);
  return src ? (
    <img src={src} alt={name} />
  ) : (
    <i>
      <Camera />
    </i>
  );
}
function MovieThumb({ id }) {
  const [src] = useAsset(id);
  return src ? (
    <video src={src + "#t=0.1"} preload="metadata" muted playsInline />
  ) : null;
}
function Box({ title, icon: Icon = Target, children, tone = "" }) {
  return (
    <div className={"box " + tone}>
      <Icon />
      <div>
        <b>{title}</b>
        {children}
      </div>
    </div>
  );
}
function Dialog({ children, title, sub, busy, close, error }) {
  const ref = useRef();
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      d.close();
      document.body.style.overflow = "";
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <header>
        <div>
          <h2>{title}</h2>
          <small>{sub}</small>
        </div>
        <button
          className="icon"
          disabled={busy}
          aria-label="关闭"
          onClick={close}
        >
          <X />
        </button>
      </header>
      {error && (
        <div role="alert" className="error">
          {error}
        </div>
      )}
      {children}
    </dialog>
  );
}
function End({ busy, remove, text = "保存记录", blocked = false }) {
  const [sure, set] = state(false);
  return (
    <footer>
      {remove && (
        <button
          type="button"
          className="plain redtext"
          disabled={busy}
          onClick={() => (sure ? remove() : set(true))}
        >
          <Trash2 />
          {sure ? "确认删除" : "删除"}
        </button>
      )}
      <button className="btn primary" disabled={busy || blocked}>
        {busy ? "保存中…" : text}
      </button>
    </footer>
  );
}
function Field({
  name,
  v,
  on,
  suffix,
  min = 0,
  max = 100000,
  step = 1,
  required = false,
  type = "number",
  hint = "",
  options,
}) {
  return (
    <label>
      {name}
      <div>
        {options ? (
          <>
            <select value={v ?? ""} onChange={(e) => on(e.target.value)}>
              {Object.entries(options).map(([k, n]) => (
                <option key={k} value={k}>
                  {n}
                </option>
              ))}
            </select>
            <ChevronDown />
          </>
        ) : (
          <>
            <input
              type={type}
              value={v ?? ""}
              onChange={(e) => on(e.target.value)}
              placeholder={hint}
              min={min}
              max={max}
              step={step}
              required={required}
              maxLength={type === "text" ? 80 : undefined}
            />
            {suffix && <span>{suffix}</span>}
          </>
        )}
      </div>
    </label>
  );
}
function Section({ icon: Icon, title, action, children, cl = "" }) {
  return (
    <section className={"card panel " + cl}>
      <div className="row head">
        <h2>
          <Icon />
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}
export default function Page() {
  const [home, H] = state(today),
    [day, D] = state(home),
    [tab, T] = state(0),
    [logs, L] = state({}),
    [ready, R] = state(0),
    [modal, M] = state(null),
    [busy, B] = state(false),
    [error, E] = state(""),
    [toast, S] = state("");
  const dateInput = useRef(),
    activeModal = useRef(),
    pendingRefresh = useRef(false);
  activeModal.current = modal;
  const refresh = async () => {
    const next = await readLogs(defaults.start);
    if (activeModal.current) pendingRefresh.current = true;
    else L(next);
  };
  useEffect(() => {
    if (!modal && pendingRefresh.current) {
      pendingRefresh.current = false;
      refresh().catch(() => R(-1));
    }
  }, [modal]);
  const p = { ...defaults, ...logs.profile },
    log = logs[day] || {},
    course = (d) => plan(d, p, logs),
    c = course(day),
    tom = course(add(day, 1)),
    hero = upcoming(day, p, logs);
  const { ms, kcal, protein, target, advice, count } = stats(log, p, c),
    a = log.body || {};
  const reload = () => {
    R(0);
    readLogs(defaults.start)
      .then((x) => {
        L(x);
        R(1);
      })
      .catch(() => R(-1));
  };
  useEffect(() => {
    reload();
  }, []);
  useEffect(() => {
    const id = setInterval(() => {
      const d = today();
      if (!modal && d !== home) {
        H(d);
        if (day === home) D(d);
      }
    }, 30000);
    return () => clearInterval(id);
  }, [day, home, modal]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => S(""), 2400);
    return () => clearTimeout(id);
  }, [toast]);
  const nav = (i) => {
    T(i);
    window.scrollTo(0, 0);
  };
  const open = (kind, payload = {}, d = day) => {
    E("");
    M({ kind, d, ...payload });
  };
  const close = () => {
    M(null);
    E("");
  };
  useEffect(() => {
    const request = () => {
      if (ready === 1 && !modal && window.location.hash === "#import") {
        nav(2);
        open("import");
        window.history.replaceState(
          null,
          "",
          window.location.pathname + window.location.search,
        );
      }
    };
    request();
    window.addEventListener("hashchange", request);
    return () => window.removeEventListener("hashchange", request);
  }, [ready, modal]);
  async function save(d, patch, blob, deleteId, extras) {
    if (ready !== 1) {
      E("记录尚未读取，请刷新重试");
      return;
    }
    B(true);
    E("");
    let id;
    try {
      if (blob) id = crypto.randomUUID();
      const { rev = 0, ...old } = logs[d] || {},
        data = { ...old, ...(typeof patch === "function" ? patch(id) : patch) };
      await commit(d, rev, data, id, blob, deleteId, extras);
      notifySaved();
      L(await readLogs(defaults.start));
      close();
      if (extras) {
        D(d);
        nav(2);
      }
      S(extras ? "复盘已导入本机" : "已保存到本机");
    } catch (e) {
      E(
        e.name === "QuotaExceededError"
          ? "本机可用空间不足。请先备份原片并清理空间。"
          : e.message,
      );
    } finally {
      B(false);
    }
  }
  const detail = (d) => open("detail", {}, d);
  const [level, msg] = recommendation(c, logs),
    [nextLevel, nextTip] = recommendation(tom, logs);
  const recentReview = Object.keys(logs)
    .sort()
    .reverse()
    .find((d) => logs[d]?.clips?.some((v) => v.review));
  const reviews = (log.clips || []).filter((v) => v.review);
  const clips = log.clips || [],
    last = clips.at(-1),
    priorReview = Object.keys(logs)
      .sort()
      .reverse()
      .find(
        (d) =>
          d <= day && diff(day, d) < 14 && logs[d].clips?.some((c) => c.review),
      ),
    focus =
      last?.focus ||
      last?.report?.watch?.[0]?.[1] ||
      (priorReview &&
        logs[priorReview].clips
          .slice()
          .reverse()
          .find((c) => c.review)?.focus);
  const week = Array.from({ length: 7 }, (_, i) => course(add(day, i - c.i))),
    siteDate = day === home;
  const rel =
    siteDate && diff(hero.d, day) === 0
      ? "今日"
      : siteDate && diff(hero.d, day) === 1
        ? "明日"
        : "下次";
  const heading = ["今日概览", "训练计划", "视频复盘", "饮食记录"][tab];
  const history = Object.keys(logs)
    .filter(
      (d) =>
        d !== "profile" &&
        day !== d &&
        (tab === 2 ? logs[d].clips?.length : logs[d].meals?.some(Boolean)),
    )
    .sort()
    .reverse();
  const showStats = (
    <div className={"metrics " + (tab ? "two" : "")}>
      {[
        ["摄入热量", Flame, kcal, target, "kcal", "red"],
        ["蛋白质", Beef, protein, p.protein, "g", "gold"],
        ["步数", Footprints, a.steps, p.steps, "步", "green"],
        ["睡眠", MoonStar, a.sleep, p.sleep, "小时", "blue"],
      ]
        .slice(0, tab ? 2 : 4)
        .map(([n, Icon, num, max, unit, color], i) => (
          <button
            key={n}
            className={"card metric " + color}
            onClick={() =>
              i >= 2
                ? open("body")
                : open("meal", {
                    index: Math.max(
                      0,
                      meals.findIndex((_, j) => !ms[j]),
                    ),
                  })
            }
          >
            <span className="metriclabel">
              <i>
                <Icon />
              </i>
              {n}
              {i >= 2 ? <Pencil /> : <Plus />}
            </span>
            <span className="num">
              <strong>{num != null ? fmt(num) : "—"}</strong> / {fmt(max)}{" "}
              {unit}
            </span>
            <span className="track">
              <span
                style={{ width: Math.min(100, ((num || 0) / max) * 100) + "%" }}
              />
            </span>
          </button>
        ))}
    </div>
  );
  const foodCard = (
    <Section
      cl="food"
      icon={Utensils}
      title="饮食打卡"
      action={<small>{count} / 3 餐</small>}
    >
      {meals.map((n, i) => {
        const Icon = [Sunrise, Sun, Sunset, Apple][i],
          m = ms[i];
        return (
          <button
            key={i}
            className="foodrow"
            onClick={() => open("meal", { index: i })}
          >
            {m?.image ? (
              <PhotoThumb id={m.image} name={n} />
            ) : (
              <i className={["gold", "red", "blue", "green"][i]}>
                <Icon />
              </i>
            )}
            <span>
              <b>{n}</b>
              <small>{m?.desc}</small>
            </span>
            <small>
              {m ? fmt(m.kcal) + " kcal" : i === 3 ? "选填" : "未记录"}
              {m && tab === 3 && (
                <small>
                  {m.protein == null
                    ? "蛋白质未填"
                    : fmt(m.protein) + " g 蛋白质"}
                </small>
              )}
            </small>
            <i>{m ? <Pencil /> : <Plus />}</i>
          </button>
        );
      })}
      {tab === 3 && (
        <Box title="饮食小结">
          <p>{advice}</p>
        </Box>
      )}
    </Section>
  );
  const videoCard = (
    <Section
      cl="video"
      icon={Video}
      title="训练视频"
      action={
        <button
          className="plain muted"
          onClick={() => (tab ? open("tips") : nav(2))}
        >
          {tab ? "拍摄建议" : "查看复盘"}
          <ChevronRight />
        </button>
      }
    >
      {recentReview && (tab !== 2 || day !== recentReview) && (
        <button
          className="rv-jump"
          onClick={() => {
            D(recentReview);
            nav(2);
          }}
        >
          <span>
            <small>最近复盘 · {recentReview}</small>
            <b>
              {
                logs[recentReview].clips
                  .slice()
                  .reverse()
                  .find((v) => v.review).review.cue
              }
            </b>
          </span>
          <ChevronRight />
        </button>
      )}
      {tab === 2 && (
        <button
          className="btn outline wide rv-import"
          onClick={() => open("import")}
          disabled={ready !== 1}
        >
          <NotebookPen />
          导入复盘包
        </button>
      )}
      {(!clips.length || tab === 2) && (
        <button
          className="drop"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            open("clip", { file: e.dataTransfer.files[0] });
          }}
          onClick={() => open("clip")}
        >
          <i>
            <CloudUpload />
          </i>
          <b>添加训练视频</b>
          <small>拖入或选择视频，在本机分析动作</small>
          <small>MP4、MOV、WebM · 最大 80 MB</small>
        </button>
      )}
      {clips
        .slice()
        .reverse()
        .slice(0, tab ? 100 : 2)
        .map((v) => (
          <button
            key={v.id}
            className="clip"
            onClick={() => open("clip", { clip: v })}
          >
            <span className="preview">
              <MovieThumb id={v.id} />
              <Play fill="white" />
            </span>
            <span>
              <b>{v.review?.title || v.mode}</b>
              <small>
                {v.review?.lead ||
                  v.focus ||
                  v.report?.watch?.[0]?.[1] ||
                  v.report?.good?.[0]?.[1] ||
                  "慢放与复盘笔记"}
              </small>
            </span>
            <ChevronRight />
          </button>
        ))}
      {!!clips.length && !tab && (
        <button className="btn outline wide" onClick={() => open("clip")}>
          <Plus />
          添加视频
        </button>
      )}
    </Section>
  );
  const tomorrow = (
    <Section
      title="次日安排"
      icon={CalendarClock}
      action={
        <button className="plain muted" onClick={() => detail(tom.d)}>
          {md(tom.d)} {wd(tom.d)}
          <ChevronRight />
        </button>
      }
    >
      <div className="grid">
        <Box
          icon={tom.lift ? Dumbbell : Activity}
          title={
            nextLevel === 2
              ? "暂停训练"
              : tom.title + (tom.time ? " · " + tom.time : "")
          }
        >
          <p>{nextTip}</p>
          {tom.boxing && !nextLevel && focus && <p>复习重点 · {focus}</p>}
        </Box>
        <Box
          title={
            "饮食参考 · " +
            fmt(nextLevel === 2 ? p.rest : goal(tom, logs[tom.d], p)) +
            " kcal"
          }
          icon={Utensils}
        >
          <p>
            {nextLevel === 2 || tom.rest
              ? "按时吃三餐，蛋白质分散到每餐。"
              : tom.boxing
                ? tom.time < "12:00"
                  ? "课前约两小时安排吐司、鸡蛋和牛奶，课后正常吃午餐。"
                  : "午餐吃米饭、鱼或鸡肉和蔬菜。晚课前按需加香蕉或酸奶，课后正常吃晚餐。"
                : "训练前按需加餐，晚饭配米饭、鱼肉或豆腐与蔬菜。"}
          </p>
        </Box>
      </div>
    </Section>
  );
  return (
    <>
      <header className="top">
        <div className="wrap row">
          <button
            className="brand"
            onClick={() => {
              nav(0);
              D(home);
            }}
          >
            <img src="./assets/favicon.svg" alt="" />
            RINGSIDE
          </button>
          <nav>
            {tabs.map(([n, Icon], i) => (
              <button
                key={n}
                className={i === tab ? "active" : ""}
                onClick={() => nav(i)}
              >
                <Icon />
                {n}
              </button>
            ))}
          </nav>
          <div className="user">
            <Sync Dialog={Dialog} ready={ready === 1} refresh={refresh} />
            <button
              className="icon"
              aria-label="设置"
              onClick={() => open("settings")}
            >
              <Settings />
            </button>
            <button onClick={() => open("settings")}>
              <span>{p.name[0]?.toUpperCase()}</span>
              <b>{p.name}</b>
              <ChevronDown />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        <div className="row heading">
          <div>
            <h1>{!siteDate && !tab ? "每日概览" : heading}</h1>
            <small>
              {c.w > 0 ? "第 " + c.w + " 周 · " : ""}
              {log.session
                ? types[log.session.k] + "已记"
                : c.rest
                  ? "休息日"
                  : c.boxing
                    ? "泰拳日"
                    : c.lift
                      ? "力量日"
                      : "恢复日"}
            </small>
          </div>
          <div>
            {!siteDate && (
              <button className="plain" onClick={() => D(home)}>
                今天
              </button>
            )}
            <div className="dates">
              <button aria-label="前一天" onClick={() => D(add(day, -1))}>
                <ChevronLeft />
              </button>
              <button
                onClick={() => {
                  try {
                    dateInput.current.showPicker();
                  } catch {
                    dateInput.current.click();
                  }
                }}
              >
                <CalendarDays />
                {md(day, true)}
                <span>{wd(day)}</span>
              </button>
              <input
                ref={dateInput}
                type="date"
                aria-label="选择日期"
                min="2020-01-01"
                max="2099-12-01"
                value={day}
                onChange={(e) =>
                  e.target.value && e.target.validity.valid && D(e.target.value)
                }
              />
              <button aria-label="后一天" onClick={() => D(add(day, 1))}>
                <ChevronRight />
              </button>
            </div>
          </div>
        </div>
        {ready === -1 && (
          <div className="error">
            无法读取记录，请确认浏览器允许此站点使用本地存储。
            <button onClick={reload}>重试</button>
          </div>
        )}
        {!tab && (
          <>
            <section className="hero">
              <div className="kicker">
                <em />
                {rel}泰拳课
                <span />
                {md(hero.d)} · {hero.time}
              </div>
              <h2>{hero.title}</h2>
              <div className="meta">
                <span>
                  <Clock3 />
                  {hero.min} 分钟
                </span>
                <span>
                  <ChartNoAxesColumn />
                  RPE {hero.rpe}
                </span>
                <span>
                  <Target />
                  {hero.lesson >= 0
                    ? "第 " + (hero.lesson + 1) + " / 15 课"
                    : "技术训练"}
                </span>
              </div>
              <div className="actions">
                <button className="btn primary" onClick={() => detail(hero.d)}>
                  <ClipboardList />
                  训练详情
                </button>
                <button
                  className="btn glass"
                  onClick={() => (day > home ? detail(day) : open("session"))}
                >
                  <Plus />
                  {day > home
                    ? "当日计划"
                    : log.session
                      ? "修改训练"
                      : "训练打卡"}
                </button>
              </div>
            </section>
            {level > 0 && (
              <Box
                tone="warning"
                icon={HeartPulse}
                title={level === 2 ? "暂停训练" : "今日减量"}
              >
                <p>{msg}</p>
              </Box>
            )}
            {showStats}
            <div className="grid">
              {videoCard}
              {foodCard}
            </div>
            <Section
              icon={Activity}
              title="当日状态"
              action={
                <button className="plain muted" onClick={() => open("body")}>
                  记录状态
                  <Pencil />
                </button>
              }
            >
              <div className="daily">
                <button onClick={() => detail(day)}>
                  <b>
                    {log.session ? types[log.session.k] + " · 已记录" : c.title}
                  </b>
                  <small>
                    {log.session
                      ? log.session.min + " 分钟 · RPE " + log.session.rpe
                      : c.tip}
                  </small>
                </button>
                <div>
                  <small>精力</small>
                  <b>{a.energy ?? "—"} / 10</b>
                </div>
                <div>
                  <small>体重</small>
                  <b>{a.weight ?? "—"} kg</b>
                </div>
              </div>
              <p className="summary">{advice}</p>
            </Section>
          </>
        )}
        {tab === 1 && (
          <>
            <Section
              icon={CalendarDays}
              title={md(week[0].d) + " – " + md(week[6].d)}
              action={
                <div className="weekbuttons">
                  <button onClick={() => D(add(day, -7))}>上周</button>
                  <button onClick={() => D(add(day, 7))}>下周</button>
                </div>
              }
            >
              <small>
                本周计划 {week.filter((x) => x.boxing).length} 次泰拳、
                {week.filter((x) => x.lift).length} 次力量 · 已记{" "}
                {week.reduce((x, r) => x + (+logs[r.d]?.session?.min || 0), 0)}{" "}
                分钟
              </small>
              <div className="week">
                {week.map((x) => (
                  <button
                    className={day === x.d ? "chosen" : ""}
                    key={x.d}
                    onClick={() => detail(x.d)}
                  >
                    <span>
                      {x.d.slice(5).replace("-", "/")}
                      <small>{home === x.d ? "今天" : wd(x.d)}</small>
                    </span>
                    <span className={"badge " + x.k}>{types[x.k]}</span>
                    <span>
                      <b>{x.title}</b>
                      <small>
                        {x.rest
                          ? "不补练"
                          : x.time + " · " + x.min + " 分钟 · RPE " + x.rpe}
                      </small>
                    </span>
                    {logs[x.d]?.session && <CircleCheck className="ok" />}
                    <ChevronRight />
                  </button>
                ))}
              </div>
            </Section>
            <Section
              icon={NotebookText}
              title="训练周期"
              action={
                <button className="plain" onClick={() => open("settings")}>
                  调整计划
                </button>
              }
            >
              <p>
                从 {md(p.start, true)} 起，每 7
                天为一周。前两周安排两次泰拳和两次全身力量。第 3–5
                周增加一堂轻技术课，力量 A 减量。第 6 周留出补课时间，第 7
                周减量。
              </p>
              <p>
                {p.cycle === "boxing"
                  ? "此后每周两堂拳课、两次力量和一次可选快走。"
                  : "第 8–12 周每周三次力量，之后恢复两拳两力量。"}
                课表为建议，实际时间请与教练确认。
              </p>
            </Section>
          </>
        )}
        {tab === 2 && (
          <div className={reviews.length ? "grid rv-grid" : "grid"}>
            {videoCard}
            {reviews.length ? (
              <Section title="本组复盘" icon={NotebookPen}>
                <ReviewBoard
                  clips={reviews}
                  onJump={(v, t, compare = false) =>
                    open("clip", { clip: v, seek: t, compare })
                  }
                />
              </Section>
            ) : (
              <Section title="复盘提示" icon={NotebookPen}>
                <small>左右直拳与右中扫踢</small>
                <Box title="值得保留" icon={Check} tone="positive">
                  <p>
                    左直拳接右直拳时，留意另一只手有没有停在脸侧。记下最稳定的一组。
                  </p>
                </Box>
                <Box title="下一组先看回位">
                  <p>先放慢，看看扫踢落地后，能不能不多垫一步就接下一拳。</p>
                </Box>
              </Section>
            )}
          </div>
        )}
        {tab === 3 && (
          <>
            {showStats}
            <div className="grid">
              {foodCard}
              <Section title="饮食目标" icon={SlidersHorizontal}>
                <p>
                  默认目标仅为示例，可在设置中调整。参考量随训练强度变化。外食用油和酱料会影响估算。
                </p>
                {["休息或轻松快走", "力量或轻技术课", "高负荷训练"].map(
                  (n, i) => (
                    <div className="row goal" key={n}>
                      <span>{n}</span>
                      <b>{fmt(p[["rest", "light", "hard"][i]])} kcal</b>
                    </div>
                  ),
                )}
                <button
                  className="btn outline wide"
                  onClick={() => open("body")}
                >
                  调整当天强度
                </button>
                <p>
                  蛋白质参考 {p.protein} g /
                  天。观察两周，再按体重、胃口和训练表现调整。
                </p>
              </Section>
            </div>
          </>
        )}
        {tab !== 2 && tomorrow}
        {tab > 1 && history.length > 0 && (
          <Section title="其他日期" icon={CalendarClock}>
            {history.map((d) => (
              <button
                key={d}
                className="row past"
                onClick={() => {
                  D(d);
                  window.scrollTo(0, 0);
                }}
              >
                {md(d, true)}
                <small>
                  {tab === 2
                    ? logs[d].clips.length + " 段视频"
                    : fmt(stats(logs[d], p, course(d)).kcal) + " kcal"}
                </small>
              </button>
            ))}
          </Section>
        )}
        <footer className="row sitefoot">
          <span>
            本机存储 · 可配对同步 &nbsp; · &nbsp;{" "}
            <a
              href="https://github.com/cliftonguo-bot/clifton_guo.github.io/tree/main/static/ringside"
              target="_blank"
              rel="noreferrer"
            >
              GitHub 源码 ↗
            </a>
          </span>
          <button className="plain" onClick={() => open("help")}>
            <CircleHelp />
            数据与使用说明
          </button>
        </footer>
      </main>
      {modal?.kind === "import" ? (
        <Dialog
          title="导入训练复盘"
          sub="视频、时间标记与下次训练重点"
          {...{ close, busy, error }}
        >
          <ReviewImport
            {...{ logs, save, busy }}
            view={(d) => {
              close();
              D(d);
              nav(2);
            }}
          />
        </Dialog>
      ) : (
        modal && (
          <Popup
            key={modal.kind + modal.d}
            {...{ modal, p, home, logs, open, save, close, busy, error, D }}
          />
        )
      )}
      {toast && (
        <div role="status" className="toast">
          <CircleCheck />
          {toast}
        </div>
      )}
    </>
  );
}

function Popup({ modal, p, home, logs, open, save, close, busy, error, D }) {
  const { kind, d, index } = modal,
    log = logs[d] || {},
    c = plan(d, p, logs),
    [level, tip] = recommendation(c, logs);
  const prev = Object.keys(logs)
    .sort()
    .reverse()
    .find((x) => x < d && logs[x].clips?.length && diff(d, x) <= 14);
  const recent = logs[prev]?.clips?.at(-1);
  const cue = recent?.focus || recent?.report?.watch?.[0]?.[1];
  const init = {
    body: { ...log.body, load: log.load },
    settings: p,
    plan: log.plan || { k: c.k, time: c.time || "18:30", min: c.min || 60 },
    session: log.session || {
      k: c.k,
      min: c.min,
      rpe: c.rest ? 0 : c.walk ? 2 : 5,
    },
  };
  const [v, V] = state(init[kind] || {}),
    on = (k) => (val) => V((t) => ({ ...t, [k]: val }));
  const field = (
    k,
    name,
    suffix,
    min,
    max,
    required = false,
    step = 1,
    type = "number",
  ) => (
    <Field
      key={k}
      {...{ name, suffix, min, max, required, step, type, v: v[k], on: on(k) }}
    />
  );
  const label = {
    body: "记录身体状态",
    settings: "个人设置",
    plan: "调整当天计划",
    session: "训练打卡",
    detail: c.title,
    meal: meals[index] + "打卡",
    clip:
      modal.clip?.review?.title || (modal.clip ? "视频复盘" : "添加训练视频"),
    tips: "拍摄建议",
    help: "数据与使用说明",
  }[kind];
  function send(e) {
    e.preventDefault();
    if (kind === "settings") {
      if (!v.name.trim()) return;
      return save("profile", {
        ...v,
        name: v.name.trim().slice(0, 18),
        rest: +v.rest,
        light: +v.light,
        hard: +v.hard,
        protein: +v.protein,
        steps: +v.steps,
        sleep: +v.sleep,
      });
    }
    if (kind === "body") {
      const { load, ...a } = v;
      return save(d, {
        load,
        body: Object.fromEntries(
          Object.entries(a)
            .filter(([, x]) => x !== "" && x != null)
            .map(([k, x]) => [k, k === "issue" ? x : +x]),
        ),
      });
    }
    save(d, { [kind]: v });
  }
  return (
    <Dialog
      {...{
        title: label,
        busy,
        close,
        error,
        sub: ["settings", "tips", "help"].includes(kind)
          ? ""
          : md(d, true) + " · " + wd(d),
      }}
    >
      {kind === "meal" ? (
        <Meal {...{ d, log, index, save, busy, logs }} />
      ) : kind === "clip" ? (
        <Clip {...{ d, log, modal, save, busy }} />
      ) : kind === "detail" ? (
        <>
          <div className="pad stack">
            <div className="chips">
              <span className={"badge " + c.k}>{types[c.k]}</span>
              {!c.rest && (
                <>
                  <span>{c.time}</span>
                  <span>{c.min} 分钟</span>
                  <span>RPE {c.rpe}</span>
                </>
              )}
            </div>
            <Box
              title={level === 2 ? "暂停训练" : level ? "建议减量" : "本次重点"}
              tone={level ? "warning" : ""}
            >
              <p>{tip}</p>
            </Box>
            {cue && c.boxing && level !== 2 && (
              <Box title={md(prev) + " 复盘提醒"} icon={NotebookPen}>
                <p>{cue}</p>
              </Box>
            )}
            {details(c, level).map(([n, t, m]) => (
              <div key={n} className="row drill">
                <div>
                  <b>{n}</b>
                  <small>{t}</small>
                </div>
                <span>{m}</span>
              </div>
            ))}
            {level !== 2 && (
              <small>
                {c.lift
                  ? "每组留 " +
                    (c.w === 1 ? "4–5" : c.easy || c.w < 4 ? "3–4" : "2–3") +
                    " 次余力。同重量连续两次轻松做到次数上限，再加最小一档。"
                  : c.boxing
                    ? "请与教练确认时间和动作。以技术练习为主，恢复期不安排实战或头部接触。"
                    : "步数只作参考，不必补齐。"}
              </small>
            )}
            {log.session && (
              <Box title={"已记录 · " + types[log.session.k]} icon={Check}>
                <p>
                  {log.session.min} 分钟 · RPE {log.session.rpe}
                </p>
                <p>{log.session.note}</p>
              </Box>
            )}
          </div>
          <footer>
            <button className="plain" onClick={() => open("plan", {}, d)}>
              <Pencil />
              调整计划
            </button>
            <button
              className="btn primary"
              onClick={() =>
                d <= home ? open("session", {}, d) : (D(d), close())
              }
            >
              {d <= home ? (log.session ? "编辑记录" : "训练打卡") : "查看当日"}
            </button>
          </footer>
        </>
      ) : kind === "tips" || kind === "help" ? (
        <div className="pad stack">
          {kind === "tips" ? (
            <>
              <b>让双脚和拳套都在画面里</b>
              <p>
                固定机位，从前侧方拍摄单人全身，避免逆光和沙袋遮挡。每次拍一种组合，连续重复
                3–5 次，保留起势和回位。
              </p>
              <b>建议用 10–20 秒的 MP4</b>
              <p>
                较长的视频可以拖动到想看的位置，再分析接下来的 20
                秒。点复盘结果的时间即可跳转。
              </p>
            </>
          ) : (
            <>
              <b>隐私与数据</b>
              <p>
                按北京时间分日。记录默认存于本机浏览器，识别在本机完成。点击顶部「设备同步」可配对另一台设备。同步包含餐照和视频，两端需同时在线，未配对时不会传输。清除站点数据、退出无痕模式或存储空间不足可能导致记录丢失，请保留原始文件。共用设备上的其他使用者也可能看到记录。点开记录可改动或删除。请先征得画面内其他人的同意。
              </p>
              <b>训练与恢复</b>
              <p>
                RPE 表示整课用力感，0 为休息，10 为极限。睡眠少于 6
                小时、精力不高于 4 分、酸痛影响动作、前一天用力感达到 7
                分或力量日前步数达到 15,000
                步时，会建议减量。阈值仅供排课参考。锐痛、头晕、发热或伤口未闭合时暂停训练，必要时就医。
              </p>
              <b>视频与餐照</b>
              <p>
                视频按每秒约 6
                帧估算手腕相对肩线的高度、单臂前伸和抬腿前后的躯干位置。机位和遮挡会影响判断，无法测量真实发力。餐照在本机与内置菜品匹配，再按常见食材克数估算。范围按估值的
                83% 至 122%
                取整，仅示意份量误差，并非统计置信区间。模型不能称重或直接测出油量，请核对菜名与实际食量。
              </p>
              <div className="chips">
                {[
                  ["USDA 食物成分", "https://fdc.nal.usda.gov/"],
                  [
                    "ISSN 蛋白质建议",
                    "https://pubmed.ncbi.nlm.nih.gov/28642676/",
                  ],
                  [
                    "ACSM 力量训练",
                    "https://acsm.org/resistance-training-guidelines-update-2026/",
                  ],
                  [
                    "MediaPipe 姿态识别",
                    "https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker",
                  ],
                ].map(([n, h]) => (
                  <a key={n} href={h} target="_blank" rel="noreferrer">
                    {n}
                  </a>
                ))}
              </div>
            </>
          )}
        </div>
      ) : (
        <form onSubmit={send}>
          <div className="pad stack">
            {kind === "body" ? (
              <>
                <div className="fields">
                  {field("steps", "今日步数", "步", 0, 150000)}
                  {field("sleep", "昨晚睡眠", "小时", 0, 24, false, 0.1)}
                  {field("energy", "精力", "/ 10", 1, 10)}
                  {field("weight", "晨起体重", "kg", 20, 350, false, 0.1)}
                </div>
                <Field
                  name="身体感受"
                  v={v.issue}
                  on={on("issue")}
                  options={{
                    "": "未记录",
                    fine: "状态正常",
                    sore: "肌肉酸痛，动作受影响",
                    stop: "有锐痛、头晕、发热或伤口未闭合",
                  }}
                />
                <Field
                  name="当天饮食目标"
                  v={v.load}
                  on={on("load")}
                  options={{
                    "": "跟随实际训练和计划",
                    rest: "休息或轻松快走",
                    light: "力量或轻技术课",
                    hard: "高负荷训练",
                  }}
                />
                <small>
                  不填的项目保持空白。步数用于判断活动量，不直接从热量摄入中扣除。
                </small>
              </>
            ) : kind === "settings" ? (
              <>
                {field("name", "称呼", "", 0, 18, true, 1, "text")}
                {field(
                  "start",
                  "训练周期起始日",
                  "",
                  "2020-01-01",
                  "2099-12-01",
                  true,
                  1,
                  "date",
                )}
                <Field
                  name="第 8–12 周"
                  v={v.cycle}
                  on={on("cycle")}
                  options={{
                    boxing: "泰拳为主 · 每周两拳两力量",
                    strength: "力量为主 · 每周三次力量",
                  }}
                />
                <small>
                  原计划以周六为一周的开始。变更后保留原有打卡和单日调整。
                </small>
                <b>每日参考值</b>
                <div className="fields">
                  {field("rest", "休息日", "kcal", 1, 10000, true)}
                  {field("light", "力量或轻技术课", "kcal", 1, 10000, true)}
                  {field("hard", "高负荷训练", "kcal", 1, 10000, true)}
                  {field("protein", "蛋白质", "g", 1, 500, true)}
                  {field("steps", "步数参考", "步", 1, 150000, true)}
                  {field("sleep", "睡眠", "小时", 1, 24, true, 0.1)}
                </div>
                <small>
                  热量和蛋白质默认值为示例，请按个人需要调整。休息日不用补步数。
                </small>
              </>
            ) : (
              <>
                <Field
                  name={kind === "plan" ? "训练类型" : "实际训练"}
                  v={v.k}
                  options={types}
                  on={(k) =>
                    V({
                      ...v,
                      k,
                      min:
                        k === "boxing"
                          ? 60
                          : k === "rest"
                            ? 0
                            : k === "walk"
                              ? 25
                              : 40,
                      rpe: k === "rest" ? 0 : k === "walk" ? 2 : 5,
                      time: k === "boxing" ? "18:30" : "17:30",
                      title: "",
                    })
                  }
                />
                {v.k !== "rest" && (
                  <div className="fields">
                    {field(
                      "min",
                      "训练时长",
                      "分钟",
                      kind === "plan" ? 10 : 1,
                      600,
                      true,
                    )}
                    {kind === "plan"
                      ? field(
                          "time",
                          "开始时间",
                          "",
                          "00:00",
                          "23:59",
                          true,
                          1,
                          "time",
                        )
                      : field("rpe", "用力感", "/ 10", 0, 10, true)}
                  </div>
                )}
                {kind === "plan" ? (
                  <>
                    {v.k !== "rest" &&
                      field(
                        "title",
                        "主题（可选）",
                        "",
                        0,
                        80,
                        false,
                        1,
                        "text",
                      )}
                    <small>
                      只改这一天。改期时请将原日期改为休息，再到新日期添加训练。
                    </small>
                  </>
                ) : (
                  <>
                    {["A", "B"].includes(v.k) &&
                      field(
                        "kg",
                        "主项重量（哑铃按单只）",
                        "kg",
                        0,
                        600,
                        false,
                        0.1,
                      )}
                    <label>
                      训练笔记
                      <textarea
                        value={v.note || ""}
                        onChange={(e) => on("note")(e.target.value)}
                        maxLength={1200}
                        placeholder="教练的提醒、主项次数、余力或恢复状态…"
                      />
                    </label>
                    <small>
                      整课用力感从 0 到 10，0 为休息，10
                      为极限。保存后会更新次日安排。
                    </small>
                  </>
                )}
              </>
            )}
          </div>
          <End
            busy={busy}
            remove={
              log[kind]
                ? () =>
                    save(
                      d,
                      kind === "body"
                        ? { body: null, load: null }
                        : { [kind]: null },
                    )
                : null
            }
          />
        </form>
      )}
    </Dialog>
  );
}
function Meal({ d, log, save, index, busy, logs }) {
  const old = log.meals?.[index],
    m = old || {},
    [items, I] = state(m.items || []),
    [manual, A] = state(!!m.manual),
    [kc, K] = state(m.kcal ?? ""),
    [pr, P] = state(m.protein ?? ""),
    [note, N] = state(m.note || ""),
    [q, Q] = state(""),
    [src, S] = useAsset(m.image),
    [blob, F] = state(null),
    [msg, W] = state(""),
    [choices, C] = state([]),
    [guess, G] = state(m.guess || null),
    [baseItems, U] = state(m.items || []),
    [err, E] = state(""),
    [loading, B] = state(false);
  const input = useRef(),
    counter = useRef(0);
  const result = manual
    ? { kcal: +kc, protein: pr === "" ? null : +pr }
    : sums(items);
  const last = Object.keys(logs)
    .filter((x) => x < d && logs[x].meals?.[index]?.items?.length)
    .sort()
    .pop();

  const addFoods = (arr) => {
    I([...items, ...arr.map((n) => [n, food[n][2]])]);
    Q("");
    E("");
    A(false);
  };

  useEffect(
    () => () => {
      counter.current++;
    },
    [],
  );
  function apply(result) {
    const next = portions(result.names);
    if (!next.length) return;
    G(result);
    I(next);
    U(next);
    A(false);
    E("");
    C([]);
  }
  function adjust(ratio, onlyRice = false) {
    I(
      items.map(([key, g]) => {
        const original = baseItems.find((x) => x[0] === key)?.[1];
        return [
          key,
          (!onlyRice || key === "米饭") && original
            ? Math.max(1, Math.round(original * ratio))
            : g,
        ];
      }),
    );
  }
  async function select(f) {
    if (!f) return;
    const n = ++counter.current;
    B(true);
    W("正在处理照片…");
    C([]);
    E("");
    const stale = () => n !== counter.current;
    try {
      const { cv, blob } = await photo(f);
      if (stale()) return;
      F(blob);
      S(URL.createObjectURL(blob));
      G(null);
      const report = (text) => {
        if (!stale()) W(text);
      };
      report("正在本机识别，首次加载约 100 MB…");
      let objects = [];
      try {
        objects = await recognize(cv);
      } catch {}
      if (stale()) return;
      let result;
      try {
        result = await estimate(cv, objects, report, stale);
      } catch {
        if (
          objects.length &&
          objects.every((x) => !["西兰花", "胡萝卜"].includes(x))
        ) {
          result = {
            names: objects,
            alternatives: [],
            uncertain: true,
            partial: true,
          };
        }
      }
      if (stale()) return;
      if (result?.names.length) {
        if ((!items.length || (guess && !guess.sample)) && !manual) {
          apply(result);
          W(
            result.partial
              ? "仅识别出部分食物，请补充其他菜品。"
              : result.uncertain
                ? "有几道菜看起来相似，请核对菜名。"
                : "请核对食材、份量与用油。",
          );
        } else {
          C([
            result,
            ...result.alternatives.map((name) => ({
              names: [name],
              alternatives: [],
              uncertain: true,
            })),
          ]);
          W("已保留原有记录。点击菜名可替换食材和份量。");
        }
      } else {
        const possible = [
          ...new Set([...(result?.alternatives || []), ...objects]),
        ];
        C(
          possible.map((name) => ({
            names: [name],
            alternatives: [],
            uncertain: true,
          })),
        );
        W(
          result
            ? "无法确认整餐，请选菜品或手填热量。"
            : "模型未能加载。可更换网络重试，或用下方菜品估算。",
        );
      }
    } catch {
      if (!stale()) W("请使用可读取的 JPG、PNG 或 WebP 图片。");
    } finally {
      if (!stale()) B(false);
    }
  }
  const update = (value) => {
    const arr = [...(log.meals || [])];
    arr[index] = value;
    return { meals: arr };
  };
  function submit(e) {
    e.preventDefault();
    if (!manual && !items.length) {
      E("请先选择食物，或切换到手动填写。");
      return;
    }
    save(
      d,
      (id) =>
        update({
          ...result,
          manual,
          items: manual ? [] : items,
          guess: manual ? null : guess,
          note,
          desc:
            note.trim() ||
            (manual ? "手动记录" : items.map((x) => x[0]).join("、")),
          image: id || (src !== "" ? m.image : null),
        }),
      blob,
      blob || src === "" ? m.image : null,
    );
  }
  return (
    <form onSubmit={submit}>
      <div className="pad stack">
        <input
          ref={input}
          type="file"
          hidden
          accept="image/*"
          onChange={(e) => {
            select(e.target.files[0]);
            e.target.value = "";
          }}
        />
        {src ? (
          <div className="photo">
            <img src={src} alt={meals[index]} />
            <button
              type="button"
              className="btn outline"
              onClick={() => input.current.click()}
            >
              <Camera />
              更换
            </button>
            <button
              type="button"
              aria-label="移除照片"
              className="icon"
              onClick={() => {
                counter.current++;
                S("");
                F(null);
                C([]);
                W("");
                B(false);
              }}
            >
              <X />
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="addphoto"
            onClick={() => input.current.click()}
          >
            <ImagePlus />
            拍照或添加餐照
            <small>自动估算热量 · 本机识别 · 首次下载约 100 MB</small>
          </button>
        )}
        {msg && <small role="status">{msg}</small>}
        {loading && (
          <button
            type="button"
            className="plain"
            onClick={() => {
              counter.current++;
              B(false);
              W("已停止估算，可以手动记录。");
            }}
          >
            跳过识别，手动填写
          </button>
        )}
        {!!choices.length && (
          <div className="chips">
            {choices.map((option) => (
              <button
                type="button"
                key={option.names.join(" ")}
                onClick={() => {
                  apply(option);
                  W("请核对食材和份量。");
                }}
              >
                {option.names.join(" + ")} · {portionKcal(option.names)} kcal
              </button>
            ))}
          </div>
        )}
        {!manual && guess && items.length > 0 && (
          <div className="estimation">
            <small>
              {guess.sample ? "菜品估算" : "照片初判"} ·{" "}
              {guess.names.join(" + ")}
            </small>
            <div className="row">
              <strong>约 {Math.round(result.kcal / 10) * 10} kcal</strong>
              <b>蛋白质 {Math.round(result.protein)} g</b>
            </div>
            <small>
              粗略范围 {range(result.kcal).join("–")} kcal ·
              以常见份量为起点，用油和份量请核对
            </small>
            <div className="chips">
              {items.some((x) => x[0] === "米饭") && (
                <button type="button" onClick={() => adjust(0.5, true)}>
                  米饭吃一半
                </button>
              )}
              {[
                [0.5, "半份"],
                [0.75, "吃了 ¾"],
                [1, "整份"],
              ].map(([r, l]) => (
                <button type="button" key={l} onClick={() => adjust(r)}>
                  {l}
                </button>
              ))}
            </div>
            {!!guess.alternatives?.length && (
              <details>
                <summary>菜名不对？换一个</summary>
                <div className="chips">
                  {guess.alternatives.map((name) => (
                    <button
                      type="button"
                      key={name}
                      onClick={() =>
                        apply({
                          names: [
                            name,
                            ...guess.names.slice(1).filter((v) => v !== name),
                          ],
                          alternatives: [
                            guess.names[0],
                            ...guess.alternatives.filter((v) => v !== name),
                          ],
                          uncertain: true,
                        })
                      }
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </details>
            )}
          </div>
        )}
        <fieldset className="mealinputs" disabled={loading}>
          <div className="seg">
            {["食物估算", "手动填写"].map((n, i) => (
              <button
                key={n}
                type="button"
                className={!!i === manual ? "on" : ""}
                onClick={() => {
                  if (i && !manual && items.length) {
                    K(result.kcal);
                    P(result.protein);
                  }
                  A(!!i);
                  E("");
                }}
              >
                {n}
              </button>
            ))}
          </div>
          {manual ? (
            <div className="fields">
              <Field
                name="热量"
                suffix="kcal"
                v={kc}
                on={K}
                required
                max={15000}
                step={0.1}
              />
              <Field
                name="蛋白质"
                suffix="g"
                v={pr}
                on={P}
                max={500}
                step={0.1}
                hint="可选"
              />
            </div>
          ) : (
            <>
              <div className="chips">
                {last && (
                  <button
                    type="button"
                    onClick={() => {
                      I(logs[last].meals[index].items);
                      G(null);
                      E("");
                    }}
                  >
                    沿用上次
                  </button>
                )}
                {!items.length && (
                  <button
                    type="button"
                    onClick={() => {
                      apply({
                        names: ["肉末茄子饭", "蒜蓉西兰花"],
                        alternatives: [],
                        sample: true,
                      });
                      W("已按常见份量估算，请核对下方克数。");
                    }}
                  >
                    茄子饭配西兰花
                  </button>
                )}
                {Object.keys(presets).map((n) => (
                  <button
                    type="button"
                    key={n}
                    onClick={() => addFoods(presets[n])}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <div>
                <input
                  type="search"
                  placeholder="搜索食物，如米饭、鸡蛋、牛奶"
                  value={q}
                  onChange={(e) => Q(e.target.value)}
                />
                <div className="foodchips">
                  {q.trim() &&
                    menu
                      .filter(
                        ([name, , recipe]) =>
                          recipe &&
                          name.includes(q.trim()) &&
                          !Object.hasOwn(food, name),
                      )
                      .map(([name]) => (
                        <button
                          type="button"
                          key={name}
                          className="plain"
                          onClick={() => {
                            if (!items.length)
                              apply({
                                names: [name],
                                alternatives: [],
                                sample: true,
                              });
                            else I([...items, ...portions([name])]);
                            Q("");
                            E("");
                          }}
                        >
                          <Plus />
                          {name} · {portionKcal([name])} kcal
                        </button>
                      ))}
                  {Object.keys(food)
                    .filter((n) => n.includes(q.trim()))
                    .map((n) => (
                      <button
                        className="plain"
                        key={n}
                        type="button"
                        onClick={() => addFoods([n])}
                      >
                        <Plus />
                        {n}
                      </button>
                    ))}
                  {!Object.keys(food).some((n) => n.includes(q.trim())) &&
                    !menu.some(([n, , r]) => r && n.includes(q.trim())) && (
                      <small>暂无匹配项，可切换到手动填写。</small>
                    )}
                </div>
              </div>
              <div>
                {items.map(([name, g], i) => (
                  <div className="ing" key={i}>
                    <b>{name}</b>
                    <div>
                      <input
                        type="number"
                        required
                        aria-label={name + "份量"}
                        min={1}
                        max={4000}
                        value={g}
                        onChange={(e) =>
                          I(
                            items.map((x, j) =>
                              j === i ? [name, e.target.value] : x,
                            ),
                          )
                        }
                      />
                      {[
                        "牛奶",
                        "拿铁",
                        "豆浆",
                        "奶茶",
                        "果汁",
                        "黑咖啡",
                      ].includes(name)
                        ? "ml"
                        : "g"}
                    </div>
                    <span>{sums([items[i]]).kcal} kcal</span>
                    <button
                      type="button"
                      className="icon"
                      aria-label={"移除" + name}
                      onClick={() => I(items.filter((_, j) => j !== i))}
                    >
                      <X />
                    </button>
                  </div>
                ))}
              </div>
              <small>
                请确认实际份量。米饭、肉和鱼按熟重，燕麦按干重，鸡蛋 1 个约 50
                g。另计烹调油和酱料。
              </small>
            </>
          )}
          <Field
            name="备注"
            v={note}
            type="text"
            on={N}
            hint="餐食名称、做法或饮料"
          />
          <div className="row result">
            <b>{fmt(result.kcal)} kcal</b>
            <small>
              蛋白质{" "}
              {result.protein == null ? "未填" : fmt(result.protein) + " g"}
            </small>
          </div>
        </fieldset>
        {err && <div className="error">{err}</div>}
      </div>
      <End
        busy={busy}
        blocked={loading}
        text={loading ? "处理中…" : "保存餐食"}
        remove={old ? () => save(d, update(null), null, m.image) : null}
      />
    </form>
  );
}

function Clip({ d, log, save, modal, busy }) {
  const old = modal.clip,
    [blob, F] = state(null),
    [src, S] = useAsset(old?.id),
    [mode, M] = state(old?.mode || "拳腿组合"),
    [report, R] = state(old?.report),
    [focus, G] = state(old?.focus || ""),
    [note, N] = state(old?.note || ""),
    [run, U] = state(""),
    [error, E] = state(""),
    [rate, V] = state(modal.seek != null ? 0.5 : 1);
  const input = useRef(),
    video = useRef(),
    abort = useRef();
  useEffect(() => {
    if (modal.file) pick(modal.file);
    return () => abort.current?.abort();
  }, []);

  async function check(f, k, start = 0) {
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    U("加载动作分析…");
    E("");
    R(null);
    try {
      const file = f || (await fetch(src).then((r) => r.blob()));
      const out = await analyze(
        file,
        start,
        k,
        (n) => U("正在抽帧 · " + n + "%"),
        ctrl.signal,
      );
      if (!ctrl.signal.aborted) R(out);
    } catch (e) {
      console.warn("Vision", e.message);
      if (!ctrl.signal.aborted)
        E(
          e.message?.startsWith("请")
            ? e.message
            : "自动分析暂时不可用，请检查网络或视频格式。仍可保存原视频和笔记。",
        );
    } finally {
      if (!ctrl.signal.aborted) U("");
    }
  }
  function pick(f) {
    if (!f) return;
    if (
      !["video/mp4", "video/x-m4v", "video/webm", "video/quicktime"].includes(
        f.type,
      ) ||
      !f.size ||
      f.size > 80 * 1024 * 1024
    ) {
      E("请选择不超过 80 MB 的 MP4、MOV 或 WebM。");
      return;
    }
    F(f);
    S(URL.createObjectURL(f));
    V(1);
    check(f, mode);
  }
  function submit(e) {
    e.preventDefault();
    if (!src) {
      E("请先选择训练视频");
      return;
    }
    save(
      d,
      (id) => {
        const item = { ...old, id: id || old?.id, mode, note, focus, report };
        return {
          clips: old
            ? log.clips.map((v) => (v.id === old.id ? item : v))
            : [...(log.clips || []), item],
        };
      },
      blob,
    );
  }
  return (
    <form onSubmit={submit}>
      <div className="pad stack">
        <Field
          name="本段练习"
          v={mode}
          options={{
            拳腿组合: "拳腿组合",
            左右直拳: "左右直拳",
            右中扫踢: "右中扫踢",
          }}
          on={(m) => {
            M(m);
            if (src) check(blob, m);
          }}
        />
        <input
          type="file"
          ref={input}
          hidden
          accept="video/mp4,video/quicktime,video/webm,video/x-m4v"
          onChange={(e) => {
            pick(e.target.files[0]);
            e.target.value = "";
          }}
        />
        {!src ? (
          <button
            className="drop"
            type="button"
            onClick={() => input.current.click()}
          >
            <CloudUpload />
            <b>选择训练视频</b>
            <small>固定机位，单人全身入镜，建议 10–20 秒</small>
            <small>MP4、MOV、WebM · 最大 80 MB</small>
          </button>
        ) : (
          <>
            <video
              className="movie"
              onLoadedMetadata={(e) => {
                if (modal.seek != null) {
                  e.currentTarget.currentTime = Math.max(0, modal.seek - 1);
                  e.currentTarget.playbackRate = 0.5;
                }
              }}
              ref={video}
              src={src}
              preload="metadata"
              playsInline
              controls
              onError={() => E("无法播放，请换用 H.264 编码的 MP4。")}
            />
            <div className="row">
              <div className="chips">
                {[0.25, 0.5, 1].map((x) => (
                  <button
                    type="button"
                    key={x}
                    className={x === rate ? "sel" : ""}
                    onClick={() => {
                      V(x);
                      video.current.playbackRate = x;
                    }}
                  >
                    {x}×
                  </button>
                ))}
              </div>
              {!old && (
                <button
                  type="button"
                  className="plain"
                  onClick={() => input.current.click()}
                >
                  更换视频
                </button>
              )}
            </div>
            {old?.review && (
              <>
                <Compare
                  src={src}
                  clip={old}
                  main={video}
                  initial={modal.compare}
                />
                <Points
                  clip={old}
                  onJump={(_, t) => {
                    const el = video.current;
                    el.pause();
                    el.playbackRate = 0.5;
                    V(0.5);
                    el.currentTime = Math.max(0, t - 1);
                    el.scrollIntoView({ block: "center" });
                  }}
                />
              </>
            )}
            {run ? (
              <div className="row" role="status">
                <span>{run}</span>
                <button
                  type="button"
                  className="plain"
                  onClick={() => {
                    abort.current?.abort();
                    U("");
                  }}
                >
                  停止分析
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn outline"
                onClick={() => {
                  video.current.pause();
                  check(blob, mode, video.current.currentTime);
                }}
              >
                <ScanLine />
                从当前画面分析，最长 20 秒
              </button>
            )}
            {report && (
              <>
                <small>
                  取样 {sec(report.start)} – {sec(report.end)} · {report.count}{" "}
                  / {report.total} 帧可判断单人姿态
                </small>
                {report.reason && (
                  <Box title="暂不下结论" icon={Eye}>
                    <p>{report.reason}</p>
                  </Box>
                )}
                {["good", "watch"].map(
                  (k) =>
                    report[k].length > 0 && (
                      <Box
                        key={k}
                        icon={k === "good" ? Check : Target}
                        title={k === "good" ? "做得好的地方" : "优先回看"}
                        tone={k === "good" ? "positive" : ""}
                      >
                        {report[k].slice(0, 2).map(([t, s], i) => (
                          <p key={i}>
                            <button
                              type="button"
                              className="stamp"
                              onClick={() => {
                                video.current.pause();
                                video.current.currentTime = t;
                                video.current.scrollIntoView({
                                  block: "nearest",
                                });
                              }}
                            >
                              {sec(t)}
                            </button>
                            {s}
                          </p>
                        ))}
                      </Box>
                    ),
                )}
                {!report.reason && !report.watch.length && (
                  <small>
                    本段没有足够明确的改进线索。建议慢放检查动作衔接和落地稳定性。
                  </small>
                )}
                <small>
                  点时间回看。二维画面无法判断实际发力，注意排除遮挡和扫踢摆臂的影响，技术要点请与教练核对。
                </small>
              </>
            )}
          </>
        )}
        {error && <div className="error">{error}</div>}
        <label>
          做得好的地方
          <textarea
            maxLength={700}
            value={note}
            onChange={(e) => N(e.target.value)}
            placeholder="比如左右直拳衔接比上次流畅"
          />
        </label>
        <label>
          下一次只改一点
          <input
            value={focus}
            onChange={(e) => G(e.target.value)}
            maxLength={150}
            placeholder="比如右中扫踢落地后，先站稳再接拳"
          />
        </label>
        <small>视频在本机分析。配对后，保存的原片也会同步至另一台设备。</small>
      </div>
      <End
        busy={busy}
        blocked={!!run}
        text={run ? "分析中…" : "保存复盘"}
        remove={
          old
            ? () =>
                save(
                  d,
                  { clips: log.clips.filter((x) => x.id !== old.id) },
                  null,
                  old.id,
                )
            : null
        }
      />
    </form>
  );
}

createRoot(document.getElementById("root")).render(<Page />);
