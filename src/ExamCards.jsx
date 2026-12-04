import { useEffect, useRef, useState } from "react";
import { toDate, startMinutes, endMinutes } from "./utils";
import { googleUrl, saveIcs } from "./calendar";

const WINDOW_MIN = 14 * 24 * 60; // ring fills up over the last 14 days

export const startAt = (r) => {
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
export const stateOf = (r) => {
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

export const leftText = (r) => {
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

/* ---------- pieces ---------- */
export const Defs = () => (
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
export const IconCalPlus = () => (
  <svg viewBox="0 0 24 24" {...icon} aria-hidden="true">
    <rect x="3" y="4" width="18" height="17" rx="3" />
    <path d="M8 2v4M16 2v4M3 10h18M12 13v5M9.5 15.5h5" />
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
export const IconSearch = () => (
  <svg viewBox="0 0 24 24" {...icon} aria-hidden="true">
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

/* "Add to calendar" button with a small menu */
function CalMenu({ r }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const url = googleUrl(r);
  if (!url) return null; // date thik na thakle button dekhabe na

  return (
    <div className="cal" ref={ref}>
      <button
        type="button"
        className="cal-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <IconCalPlus /> Add to calendar
      </button>

      {open && (
        <div className="cal-menu" role="menu">
          <a
            role="menuitem"
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
          >
            Google Calendar
          </a>
          <button
            role="menuitem"
            type="button"
            onClick={async () => {
              await saveIcs([r], r.course);
              setOpen(false);
            }}
          >
            Apple, Outlook, phone (.ics)
          </button>
          <p>
            The .ics file adds reminders 1 day and 2 hours before. Google
            Calendar uses your own default reminder.
          </p>
        </div>
      )}
    </div>
  );
}

const IconWarn = () => (
  <svg viewBox="0 0 24 24" {...icon} aria-hidden="true">
    <path d="M12 3l10 18H2L12 3z" />
    <path d="M12 10v5M12 18.5v.01" />
  </svg>
);

export function ExamCard({ r, isNext = false, clashWith = [] }) {
  const d = toDate(r.date);
  const info = countdown(r);
  const past = stateOf(r) === "past";
  const clash = clashWith.length > 0;
  const weekday = d ? d.toLocaleDateString("en-GB", { weekday: "long" }) : "";

  return (
    <article
      className={
        "card" +
        (isNext ? " is-next" : "") +
        (past ? " is-past" : "") +
        (clash ? " has-clash" : "")
      }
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
        {clash && (
          <p className="clash-tag">
            <IconWarn />
            Clashes with {clashWith.join(", ")}
          </p>
        )}
        {!past && <CalMenu r={r} />}
      </div>

      <CountRing info={info} />
    </article>
  );
}
