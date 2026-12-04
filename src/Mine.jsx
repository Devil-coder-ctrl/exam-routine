import { useEffect, useState } from "react";
import { db } from "./firebase";
import { collection, query, where, getDocs, limit } from "firebase/firestore";
import { courseKey } from "./utils";
import { loadCourses, saveCourses } from "./store";
import { saveIcs } from "./calendar";
import { findClashes, examKey } from "./clash";
import { dayLabel } from "./share";
import ShareMenu, { PrintSheet } from "./ShareMenu";
import {
  ExamCard,
  IconSearch,
  IconCalPlus,
  startAt,
  stateOf,
  leftText,
} from "./ExamCards";

// "CSE263.2" (section shoho) = exact match. "CSE263" = oi course er shob section
const matches = (r, c) => {
  const k = courseKey(c);
  const rk = courseKey(r.course);
  return k.includes(".") ? rk === k : rk.startsWith(k);
};

const fetchFor = async (c) => {
  const k = courseKey(c);
  const q = k.includes(".")
    ? query(collection(db, "routines"), where("courseKey", "==", k), limit(20))
    : query(
        collection(db, "routines"),
        where("courseKey", ">=", k),
        where("courseKey", "<=", k + "\uf8ff"),
        limit(40),
      );
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data());
};

export default function Mine({ uid, local }) {
  const [courses, setCourses] = useState(() => loadCourses(uid));
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [loadErr, setLoadErr] = useState("");
  const [calMsg, setCalMsg] = useState("");

  useEffect(() => {
    let alive = true;
    if (courses.length === 0) {
      setRows([]);
      setBusy(false);
      return undefined;
    }
    (async () => {
      setBusy(true);
      setLoadErr("");
      try {
        let found;
        if (local) {
          found = local.rows.filter((r) => courses.some((c) => matches(r, c)));
        } else {
          found = (await Promise.all(courses.map(fetchFor))).flat();
        }
        const seen = new Set();
        found = found.filter((r) => {
          const k = examKey(r);
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        });
        found.sort(
          (a, b) => (startAt(a)?.getTime() ?? 0) - (startAt(b)?.getTime() ?? 0),
        );
        if (alive) setRows(found);
      } catch {
        if (alive)
          setLoadErr(
            "Could not load your exams. Check your internet and try again.",
          );
      }
      if (alive) setBusy(false);
    })();
    return () => {
      alive = false;
    };
  }, [courses, local]);

  const add = (e) => {
    e.preventDefault();
    const parts = text
      .split(/[,;\n]+/)
      .map((s) => s.trim().toUpperCase().replace(/\s+/g, ""))
      .filter(Boolean);
    if (!parts.length) return;
    if (parts.some((p) => courseKey(p).length < 5)) {
      setErr("Type the full course code with its section, like CSE263.2.");
      return;
    }
    const next = [...courses];
    for (const p of parts) {
      if (!next.some((c) => courseKey(c) === courseKey(p))) next.push(p);
    }
    setCourses(next);
    saveCourses(uid, next);
    setText("");
    setErr("");
    setCalMsg("");
  };

  const remove = (c) => {
    const next = courses.filter((x) => x !== c);
    setCourses(next);
    saveCourses(uid, next);
    setCalMsg("");
  };

  const missing =
    busy || loadErr
      ? []
      : courses.filter((c) => !rows.some((r) => matches(r, c)));
  const nextIndex = rows.findIndex((r) => stateOf(r) === "upcoming");
  const next = nextIndex >= 0 ? rows[nextIndex] : null;
  const upcoming = rows.filter((r) => stateOf(r) !== "past");
  const clash = findClashes(rows);

  const addAll = async () => {
    await saveIcs(upcoming, "my-exams");
    setCalMsg(
      "Calendar file ready. Open it to add all your exams with reminders.",
    );
  };

  return (
    <section className="mine">
      <h3>My exams</h3>
      <p className="sub">
        Add the courses you take, with the section (CSE263.2). Your exams show
        here in date order. The list stays on this device.
      </p>

      <form className="mine-add" onSubmit={add}>
        <div className="searchbox">
          <IconSearch />
          <input
            placeholder="Add a course, like CSE263.2"
            value={text}
            aria-label="Add a course"
            autoCapitalize="characters"
            autoComplete="off"
            onChange={(e) => {
              setText(e.target.value);
              setErr("");
            }}
          />
        </div>
        <button className="btn-go" type="submit">
          Add
        </button>
      </form>

      {err && (
        <p className="error" role="alert" style={{ marginTop: 12 }}>
          {err}
        </p>
      )}

      {courses.length > 0 && (
        <div className="mine-chips">
          {courses.map((c) => (
            <span className="chip-x" key={c}>
              {c}
              <button
                type="button"
                aria-label={`Remove ${c}`}
                onClick={() => remove(c)}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      {courses.length === 0 && (
        <div className="empty" style={{ marginTop: 16 }}>
          <h3>Your list is empty</h3>
          <p>
            Add one or more courses, separated by commas, and see all your exam
            dates in one place.
          </p>
        </div>
      )}

      {loadErr && (
        <p className="error" role="alert">
          {loadErr}
        </p>
      )}

      {busy && (
        <div className="cards" aria-hidden="true">
          {courses.slice(0, 3).map((c) => (
            <div className="skel" key={c} />
          ))}
        </div>
      )}

      {missing.length > 0 && (
        <p className="missing">
          No exam found for {missing.join(", ")}. Check the course code and
          section.
        </p>
      )}

      {!busy && rows.length > 0 && (
        <>
          <div className="summary">
            <span>
              {rows.length} {rows.length === 1 ? "exam" : "exams"} in your list
            </span>
            {next ? (
              <span className="pill pill-next">
                Next: {next.course}, {leftText(next).toLowerCase()}
              </span>
            ) : (
              <span className="pill pill-done">All finished</span>
            )}
          </div>

          {clash.pairs.length > 0 && (
            <div className="clash-banner" role="status">
              <b>
                {clash.pairs.length} exam{" "}
                {clash.pairs.length === 1 ? "clash" : "clashes"}
              </b>
              <ul>
                {clash.pairs.slice(0, 5).map((p, i) => (
                  <li key={i}>
                    {dayLabel(p.a)}: {p.a.course} ({p.a.time}) and {p.b.course}{" "}
                    ({p.b.time})
                  </li>
                ))}
              </ul>
              {clash.pairs.length > 5 && (
                <p>and {clash.pairs.length - 5} more.</p>
              )}
              <p>
                You cannot sit both. Tell your department as early as you can.
              </p>
            </div>
          )}

          {upcoming.length > 0 && (
            <div className="cal-all">
              <button type="button" className="cal-btn" onClick={addAll}>
                <IconCalPlus /> Add {upcoming.length} upcoming{" "}
                {upcoming.length === 1 ? "exam" : "exams"} to calendar
              </button>
              <ShareMenu rows={upcoming} withMap={clash.withMap} />
              {calMsg && <span role="status">{calMsg}</span>}
            </div>
          )}

          <div className="cards">
            {rows.map((r, i) => (
              <ExamCard
                r={r}
                isNext={i === nextIndex}
                clashWith={clash.withMap[examKey(r)] || []}
                key={`${examKey(r)}-${i}`}
              />
            ))}
          </div>
        </>
      )}

      {upcoming.length > 0 && (
        <PrintSheet rows={upcoming} withMap={clash.withMap} />
      )}
    </section>
  );
}
