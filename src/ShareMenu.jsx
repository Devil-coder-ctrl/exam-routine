import { useEffect, useRef, useState } from "react";
import {
  buildText,
  copyText,
  shareText,
  buildImage,
  shareFile,
  dayLabel,
} from "./share";
import { examKey } from "./clash";

const icon = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round",
};
const IconShare = () => (
  <svg viewBox="0 0 24 24" {...icon} aria-hidden="true">
    <circle cx="18" cy="5" r="3" />
    <circle cx="6" cy="12" r="3" />
    <circle cx="18" cy="19" r="3" />
    <path d="M8.6 10.6l6.8-4M8.6 13.4l6.8 4" />
  </svg>
);

export default function ShareMenu({ rows, withMap }) {
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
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

  const canShare =
    typeof navigator !== "undefined" && typeof navigator.share === "function";
  const finish = (text = "") => {
    setOpen(false);
    setMsg(text);
  };

  const onWhatsApp = async () => {
    const text = buildText(rows, withMap);
    const url = "https://wa.me/?text=" + encodeURIComponent(text);
    if (url.length <= 1900) {
      window.open(url, "_blank", "noopener");
      finish();
      return;
    }
    // list ta onek lomba, link e dhore na: copy kore WhatsApp khule dei
    const ok = await copyText(text);
    window.open("https://wa.me/", "_blank", "noopener");
    finish(
      ok
        ? "The list is long, so it was copied. Paste it in WhatsApp."
        : "The list is too long for a link. Use Copy text instead.",
    );
  };

  const onShare = async () => {
    try {
      await shareText(buildText(rows, withMap));
      finish();
    } catch {
      finish("Could not open the share sheet. Try Copy text.");
    }
  };

  const onCopy = async () => {
    const ok = await copyText(buildText(rows, withMap));
    finish(
      ok
        ? "Copied. Paste it in any chat."
        : "Could not copy. Try Other apps instead.",
    );
  };

  const onPicture = async () => {
    setOpen(false);
    setBusy(true);
    setMsg("Making your picture...");
    try {
      const blob = await buildImage(rows, withMap);
      const res = await shareFile(blob, "my-exams.png", "My exam routine");
      setMsg(
        res === "downloaded"
          ? "Picture saved. Open it from your downloads and send it."
          : "",
      );
    } catch (err) {
      console.error(err);
      setMsg("Could not make the picture. Try again.");
    }
    setBusy(false);
  };

  const onPrint = () => {
    finish("In the print window, choose Save as PDF to keep a PDF.");
    setTimeout(() => window.print(), 80);
  };

  return (
    <>
      <div className="cal" ref={ref}>
        <button
          type="button"
          className="cal-btn"
          aria-haspopup="menu"
          aria-expanded={open}
          disabled={busy}
          onClick={() => setOpen((o) => !o)}
        >
          <IconShare /> Share
        </button>

        {open && (
          <div className="cal-menu" role="menu">
            <button role="menuitem" type="button" onClick={onWhatsApp}>
              WhatsApp (text)
            </button>
            {canShare && (
              <button role="menuitem" type="button" onClick={onShare}>
                Other apps (text)
              </button>
            )}
            <button role="menuitem" type="button" onClick={onCopy}>
              Copy text
            </button>
            <button role="menuitem" type="button" onClick={onPicture}>
              Picture (PNG)
            </button>
            <button role="menuitem" type="button" onClick={onPrint}>
              Print or save as PDF
            </button>
          </div>
        )}
      </div>
      {msg && <span role="status">{msg}</span>}
    </>
  );
}

/* print korle ei table ta-i chhape, baki page lukiye jay (CSS e @media print) */
export function PrintSheet({ rows, withMap }) {
  const when = new Date().toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return (
    <div className="print-sheet">
      <h1>My exam routine</h1>
      <p>
        {rows.length} upcoming {rows.length === 1 ? "exam" : "exams"}. Printed
        on {when} from {window.location.host}.
      </p>
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Time</th>
            <th>Course</th>
            <th>Title</th>
            <th>Slot or room</th>
            <th>Teacher</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const w = withMap[examKey(r)] || [];
            return (
              <tr
                key={`${examKey(r)}-${i}`}
                className={w.length ? "is-clash" : ""}
              >
                <td>{dayLabel(r)}</td>
                <td>{r.time}</td>
                <td>
                  <b>{r.course}</b>
                  {w.length > 0 && (
                    <div className="pclash">Clashes with {w.join(", ")}</div>
                  )}
                </td>
                <td>{r.title}</td>
                <td>{[r.slot, r.room].filter(Boolean).join(", ")}</td>
                <td>{r.faculty}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
