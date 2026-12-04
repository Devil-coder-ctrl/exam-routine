import { courseKey, toDate, startMinutes, endMinutes } from "./utils";

const TIMEZONE = "Asia/Dhaka"; // Google Calendar link e use hoy
const DEFAULT_LENGTH_MIN = 90; // end time na thakle exam 90 minute dhora hoy

const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) =>
  `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
const localStamp = (d) =>
  `${ymd(d)}T${pad(d.getHours())}${pad(d.getMinutes())}00`;

const at = (day, mins) =>
  new Date(
    day.getFullYear(),
    day.getMonth(),
    day.getDate(),
    Math.floor(mins / 60),
    mins % 60,
  );

// exam er start ar end. Date thik na hole null
export const slotOf = (r) => {
  const day = toDate(r.date);
  if (!day) return null;

  const s = startMinutes(r.time);
  if (s === null) {
    // shomoy nai: sharadin er event
    return {
      allDay: true,
      start: day,
      end: new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1),
    };
  }
  const start = at(day, s);
  const e = endMinutes(r.time);
  const end =
    e !== null && e > s
      ? at(day, e)
      : new Date(start.getTime() + DEFAULT_LENGTH_MIN * 60000);
  return { allDay: false, start, end };
};

const titleOf = (r) => `Exam: ${r.course}${r.title ? " - " + r.title : ""}`;

const detailsOf = (r) =>
  [
    r.title,
    r.faculty && `Teacher: ${r.faculty}`,
    r.slot,
    "Added from Exam Routine",
  ]
    .filter(Boolean)
    .join("\n");

/* ---------- Google Calendar link ---------- */
export const googleUrl = (r) => {
  const t = slotOf(r);
  if (!t) return "";
  const p = new URLSearchParams({
    action: "TEMPLATE",
    text: titleOf(r),
    dates: t.allDay
      ? `${ymd(t.start)}/${ymd(t.end)}`
      : `${localStamp(t.start)}/${localStamp(t.end)}`,
    details: detailsOf(r),
    ctz: TIMEZONE,
  });
  if (r.room) p.set("location", r.room);
  return "https://calendar.google.com/calendar/render?" + p.toString();
};

/* ---------- .ics file ---------- */
const esc = (s) =>
  String(s ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");

// iCalendar er niyom: ek line 75 akkhor er beshi hobe na
const fold = (line) => {
  const out = [];
  let l = line;
  while (l.length > 75) {
    out.push(l.slice(0, 75));
    l = " " + l.slice(75);
  }
  out.push(l);
  return out.join("\r\n");
};

const vevent = (r, stamp) => {
  const t = slotOf(r);
  if (!t) return "";

  const lines = [
    "BEGIN:VEVENT",
    `UID:${courseKey(r.course)}-${r.date}-${courseKey(r.time) || "day"}@exam-routine`,
    `DTSTAMP:${stamp}`,
    t.allDay
      ? `DTSTART;VALUE=DATE:${ymd(t.start)}`
      : `DTSTART:${localStamp(t.start)}`,
    t.allDay ? `DTEND;VALUE=DATE:${ymd(t.end)}` : `DTEND:${localStamp(t.end)}`,
    `SUMMARY:${esc(titleOf(r))}`,
  ];
  if (r.room) lines.push(`LOCATION:${esc(r.room)}`);
  lines.push(`DESCRIPTION:${esc(detailsOf(r))}`);

  // reminder 1: 1 din age
  lines.push(
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${esc("Exam tomorrow: " + r.course)}`,
    "TRIGGER:-P1D",
    "END:VALARM",
  );
  // reminder 2: 2 ghonta age (shomoy thakle)
  if (!t.allDay) {
    lines.push(
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${esc("Exam in 2 hours: " + r.course)}`,
      "TRIGGER:-PT2H",
      "END:VALARM",
    );
  }
  lines.push("END:VEVENT");
  return lines.map(fold).join("\r\n");
};

export const buildIcs = (rows) => {
  const n = new Date();
  const stamp =
    `${n.getUTCFullYear()}${pad(n.getUTCMonth() + 1)}${pad(n.getUTCDate())}` +
    `T${pad(n.getUTCHours())}${pad(n.getUTCMinutes())}${pad(n.getUTCSeconds())}Z`;

  const events = rows.map((r) => vevent(r, stamp)).filter(Boolean);
  if (!events.length) return "";

  return (
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Exam Routine//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      ...events,
      "END:VCALENDAR",
    ].join("\r\n") + "\r\n"
  );
};

// .ics file download kore (iPhone e share sheet khole, jekhane Calendar select kora jay)
export async function saveIcs(rows, name = "exam-routine") {
  const ics = buildIcs(rows);
  if (!ics) return false;

  const safe = String(name).replace(/[^A-Za-z0-9._-]+/g, "_") || "exam-routine";
  const file = new File([ics], `${safe}.ics`, { type: "text/calendar" });

  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (ios && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "Exam reminders" });
      return true;
    } catch (err) {
      if (err && err.name === "AbortError") return true; // user nijei bondho korechhe
    }
  }

  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return true;
}
