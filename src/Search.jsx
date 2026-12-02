import { useEffect, useState } from "react";
import { db } from "./firebase";
import { collection, query, where, getDocs, limit } from "firebase/firestore";
import { courseKey, toDate, startMinutes, endMinutes } from "./utils";

const WINDOW_MIN = 14 * 24 * 60; // ring fills up over the last 14 days
const RECENT_KEY = "er_recent";

const startAt = (r) => {
  const d = toDate(r.date);
  if (!d) return null;
  const m = startMinutes(r.time);
  if (m !== null) d.setHours(Math.floor(m / 60), m % 60, 0, 0);
  return d;
};

const dayDiff = (r) => {
  const d = toDate(r.date);
  if (!d) return null;
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  return Math.round((d - t) / 86400000);
};

// "upcoming", "started" ba "past"
const stateOf = (r) => {
  const n = dayDiff(r);
  if (n === null) return "upcoming";
  if (n < 0) return "past";
  const start = startMinutes(r.time);
  if (n === 0 && start !== null) {
    const now = new Date();
    const mins = now.getHours() * 60 + now.getMinutes();
    const end = endMinutes(r.time);
    if (end !== null && mins >= end) return "past";
    if (mins >= start) return "started";
  }
  return "upcoming";
};

// soon = 3 din er moddhe, later = pore, past = shesh
const toneOf = (r) => {
  if (stateOf(r) === "past") return "past";
  const n = dayDiff(r);
  return n !== null && n <= 3 ? "soon" : "later";
};

const leftText = (r) => {
  const st = stateOf(r);
  if (st === "past") return "Finished";
  if (st === "started")
    return endMinutes(r.time) !== null ? "In progress" : "Started today";

  const n = dayDiff(r);
  const s = startAt(r);
  if (s && startMinutes(r.time) !== null) {
    const diff = s - new Date();
    const days = Math.floor(diff / 86400000);
    const hours = Math.floor((diff % 86400000) / 3600000);
    const mins = Math.floor((diff % 3600000) / 60000);
    if (days > 0)
      return `${days} ${days === 1 ? "day" : "days"} ${hours} h left`;
    if (hours > 0) return `${hours} h ${mins} min left`;
    return `${mins} min left`;
  }
  if (n === 0) return "Today";
  return `${n} ${n === 1 ? "day" : "days"} left`;
};

// numbers shown inside the countdown ring
const countdown = (r) => {
  const st = stateOf(r);
  const tone = toneOf(r);
  if (st === "past") return { big: "Done", small: "", frac: 1, tone };
  if (st === "started") return { big: "Now", small: "", frac: 1, tone: "soon" };

  const n = dayDiff(r);
  if (n === null) return { big: "-", small: "", frac: 0.05, tone };

  const s = startAt(r);
  const hasTime = startMinutes(r.time) !== null;
  const minsLeft =
    hasTime && s ? Math.max(0, Math.round((s - new Date()) / 60000)) : n * 1440;
  const frac = Math.min(1, Math.max(0.05, 1 - minsLeft / WINDOW_MIN));

  if (!hasTime) {
    if (n === 0) return { big: "Today", small: "", frac: 1, tone };
    return { big: String(n), small: n === 1 ? "day" : "days", frac, tone };
  }
  if (minsLeft < 1440) {
    const h = Math.floor(minsLeft / 60);
    return h > 0
      ? { big: `${h}h`, small: "left", frac, tone }
      : { big: `${minsLeft % 60}m`, small: "left", frac, tone };
  }
  const d = Math.floor(minsLeft / 1440);
  return { big: String(d), small: d === 1 ? "day" : "days", frac, tone };
};

/* ---------- small pieces ---------- */
const Defs = () => (
  <svg
    width="0"
    height="0"
    style={{ position: "absolute" }}
    aria-hidden="true"
    focusable="false"
  >
    <defs>
      <linearGradient id="grad-hot" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#ff5d73" />
        <stop offset="1" stopColor="#ff9a3d" />
      </linearGradient>
      <linearGradient id="grad-cool" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#19f0ff" />
        <stop offset="1" stopColor="#7a5cff" />
      </linearGradient>
    </defs>
  </svg>
);

function CountRing({ info }) {
  return (
    <div
      className={`cr tone-${info.tone}`}
      role="img"
      aria-label={`${info.big} ${info.small}`.trim()}
    >
      <svg viewBox="0 0 68 68" aria-hidden="true">
        <circle className="track" cx="34" cy="34" r="29" />
        <circle
          className="arc"
          cx="34"
          cy="34"
          r="29"
          pathLength="1"
          style={{ "--off": (1 - info.frac).toFixed(3) }}
        />
      </svg>
      <div className="num">
        <b>{info.big}</b>
        {info.small && <small>{info.small}</small>}
      </div>
    </div>
  );
}

const icon = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
};
const IconCal = () => (
  <svg viewBox="0 0 24 24" {...icon} aria-hidden="true">
    <rect x="3" y="4" width="18" height="17" rx="3" />
    <path d="M8 2v4M16 2v4M3 10h18" />
  </svg>
);
const IconClock = () => (
  <svg viewBox="0 0 24 24" {...icon} aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);
const IconPin = () => (
  <svg viewBox="0 0 24 24" {...icon} aria-hidden="true">
    <path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z" />
    <circle cx="12" cy="10" r="2.5" />
  </svg>
);
const IconUser = () => (
  <svg viewBox="0 0 24 24" {...icon} aria-hidden="true">
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
  </svg>
);
const IconSearch = () => (
  <svg viewBox="0 0 24 24" {...icon} aria-hidden="true">
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

const loadRecent = () => {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY));
    return Array.isArray(v) ? v.slice(0, 5) : [];
  } catch {
    return [];
  }
};

export default function Search({ local, clearLocal }) {
  const [code, setCode] = useState("");
  const [list, setList] = useState([]);
  const [shown, setShown] = useState("");
  const [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [recent, setRecent] = useState(loadRecent);

  useEffect(() => {
    setList([]);
    setSearched(false);
  }, [local]);

  const remember = (c) => {
    const next = [c, ...recent.filter((x) => x !== c)].slice(0, 5);
    setRecent(next);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  };

  const runSearch = async (raw) => {
    const key = courseKey(raw);
    if (!key) return;
    if (!local && key.length < 3) {
      setError(
        "Type at least 3 characters of the course code, for example CSE.",
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      let rows;
      if (local) {
        rows = local.rows.filter((r) => courseKey(r.course).startsWith(key));
      } else {
        const q = query(
          collection(db, "routines"),
          where("courseKey", ">=", key),
          where("courseKey", "<=", key + "\uf8ff"),
          limit(100),
        );
        const snap = await getDocs(q);
        rows = snap.docs.map((d) => d.data());
      }
      rows = [...rows].sort(
        (a, b) => (startAt(a)?.getTime() ?? 0) - (startAt(b)?.getTime() ?? 0),
      );
      const label = raw.trim().toUpperCase();
      setList(rows);
      setShown(label);
      setSearched(true);
      if (rows.length) remember(label);
    } catch {
      setError(
        "Could not load the routine. Check your internet and try again.",
      );
    }
    setBusy(false);
  };

  const onSubmit = (e) => {
    e.preventDefault();
    runSearch(code);
  };

  const nextIndex = list.findIndex((r) => stateOf(r) === "upcoming");
  const next = nextIndex >= 0 ? list[nextIndex] : null;

  return (
    <div>
      <Defs />

      <section className="hero">
        <h2>Find your exam</h2>
        <p className="sub">
          Type a course code like CSE263.2 to see the date, time, and how long
          is left.
        </p>

        <form className="search" onSubmit={onSubmit}>
          <div className="searchbox">
            <IconSearch />
            <input
              placeholder="Course code"
              value={code}
              aria-label="Course code"
              autoCapitalize="characters"
              autoComplete="off"
              onChange={(e) => setCode(e.target.value)}
            />
          </div>
          <button className="btn-go" type="submit" disabled={busy}>
            {busy ? "Searching..." : "Search"}
          </button>
        </form>

        {recent.length > 0 && (
          <div className="recent">
            <span>Recent</span>
            {recent.map((c) => (
              <button
                type="button"
                key={c}
                className="chip-btn"
                onClick={() => {
                  setCode(c);
                  runSearch(c);
                }}
              >
                {c}
              </button>
            ))}
          </div>
        )}
      </section>

      {local && (
        <p className="filechip">
          <span>
            Searching in <strong>{local.name}</strong> ({local.rows.length}{" "}
            exams)
          </span>
          <button type="button" onClick={clearLocal}>
            Use the website routine
          </button>
        </p>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      {busy && (
        <div className="cards" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div className="skel" key={i} />
          ))}
        </div>
      )}

      {!busy && searched && list.length === 0 && (
        <div className="empty">
          <h3>No exam found for {shown}</h3>
          <p>
            Check the course code. The section number is part of it, like
            CSE263.2. Try CSE263 to see every section.
          </p>
        </div>
      )}

      {!busy && list.length > 0 && (
        <>
          <div className="summary">
            <span>
              {list.length} {list.length === 1 ? "exam" : "exams"} for{" "}
              <strong>{shown}</strong>
            </span>
            {next ? (
              <span className="pill pill-next">
                Next: {next.course}, {leftText(next).toLowerCase()}
              </span>
            ) : (
              <span className="pill pill-done">All finished</span>
            )}
          </div>

          {!local && list.length >= 100 && (
            <p className="note">
              Showing the first 100 results. Type more of the course code to
              narrow it down.
            </p>
          )}

          <div className="cards">
            {list.map((r, i) => {
              const d = toDate(r.date);
              const info = countdown(r);
              const past = stateOf(r) === "past";
              const weekday = d
                ? d.toLocaleDateString("en-GB", { weekday: "long" })
                : "";
              return (
                <article
                  className={
                    "card" +
                    (i === nextIndex ? " is-next" : "") +
                    (past ? " is-past" : "")
                  }
                  key={`${r.course}-${r.date}-${i}`}
                >
                  <div className="when-date">
                    {d ? (
                      <>
                        <span className="d">{d.getDate()}</span>
                        <span className="m">
                          {d.toLocaleDateString("en-GB", { month: "short" })}{" "}
                          {d.getFullYear()}
                        </span>
                      </>
                    ) : (
                      <span className="m">{r.date || "No date"}</span>
                    )}
                  </div>

                  <div className="body">
                    <h3 className="code">{r.course}</h3>
                    {r.title && <p className="ctitle">{r.title}</p>}
                    <div className="meta">
                      {weekday && (
                        <span>
                          <IconCal />
                          {weekday}
                        </span>
                      )}
                      {r.time && (
                        <span>
                          <IconClock />
                          {r.time}
                        </span>
                      )}
                      {r.room && (
                        <span>
                          <IconPin />
                          {r.room}
                        </span>
                      )}
                      {r.slot && <span>{r.slot}</span>}
                      {r.faculty && (
                        <span>
                          <IconUser />
                          {r.faculty}
                        </span>
                      )}
                    </div>
                  </div>

                  <CountRing info={info} />
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
