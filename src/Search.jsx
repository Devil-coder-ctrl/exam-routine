import { useEffect, useState } from "react";
import { db } from "./firebase";
import { collection, query, where, getDocs, limit } from "firebase/firestore";
import { courseKey } from "./utils";
import { ExamCard, IconSearch, startAt, stateOf, leftText } from "./ExamCards";

const RECENT_KEY = "er_recent";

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
            Remove this file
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
            {list.map((r, i) => (
              <ExamCard
                r={r}
                isNext={i === nextIndex}
                key={`${r.course}-${r.date}-${r.time}-${i}`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
