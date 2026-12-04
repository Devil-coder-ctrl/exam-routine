import { toDate } from "./utils";
import { examKey } from "./clash";

export const dayLabel = (r) => {
  const d = toDate(r.date);
  return d
    ? d.toLocaleDateString("en-GB", {
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : r.date || "";
};

export const buildText = (rows, withMap) => {
  const lines = ["*My exam routine*", ""];
  rows.forEach((r, i) => {
    lines.push(`${i + 1}. ${dayLabel(r)}${r.time ? ", " + r.time : ""}`);
    lines.push(`   ${r.course}${r.title ? " - " + r.title : ""}`);
    const extra = [r.slot, r.room, r.faculty].filter(Boolean).join(", ");
    if (extra) lines.push(`   ${extra}`);
    const w = withMap[examKey(r)];
    if (w && w.length) lines.push(`   Clashes with ${w.join(", ")}`);
    lines.push("");
  });
  lines.push(`Made with Exam Routine: ${window.location.origin}`);
  return lines.join("\n");
};

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    /* fall back below */
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

export async function shareText(text) {
  try {
    await navigator.share({ title: "My exam routine", text });
  } catch (err) {
    if (!err || err.name !== "AbortError") throw err;
  }
}

/* ---------- picture (PNG) ---------- */
const DISPLAY = '"Unbounded", "Instrument Sans", system-ui, sans-serif';
const TEXT =
  '"Instrument Sans", system-ui, -apple-system, "Segoe UI", sans-serif';

const rr = (x, px, py, w, h, r) => {
  x.beginPath();
  x.moveTo(px + r, py);
  x.arcTo(px + w, py, px + w, py + h, r);
  x.arcTo(px + w, py + h, px, py + h, r);
  x.arcTo(px, py + h, px, py, r);
  x.arcTo(px, py, px + w, py, r);
  x.closePath();
};

const fit = (x, text, max) => {
  if (x.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && x.measureText(t + "...").width > max)
    t = t.slice(0, -1);
  return t.trimEnd() + "...";
};

export async function buildImage(rows, withMap) {
  try {
    await Promise.all([
      document.fonts.load('600 40px "Unbounded"'),
      document.fonts.load('400 28px "Instrument Sans"'),
      document.fonts.load('700 28px "Instrument Sans"'),
    ]);
  } catch {
    /* system fonts will be used */
  }

  const MAX = 15;
  const list = rows.slice(0, MAX);
  const more = rows.length - list.length;

  const W = 1080;
  const PAD = 56;
  const ROW_H = 190;
  const GAP = 18;
  const HEAD = 250;
  const FOOT = 130;
  const H = HEAD + list.length * (ROW_H + GAP) + (more > 0 ? 64 : 0) + FOOT;

  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const x = c.getContext("2d");

  x.fillStyle = "#05060f";
  x.fillRect(0, 0, W, H);
  let g = x.createRadialGradient(W, 0, 0, W, 0, 760);
  g.addColorStop(0, "rgba(122,92,255,0.35)");
  g.addColorStop(1, "rgba(122,92,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  g = x.createRadialGradient(0, H, 0, 0, H, 760);
  g.addColorStop(0, "rgba(25,240,255,0.22)");
  g.addColorStop(1, "rgba(25,240,255,0)");
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);

  const bar = x.createLinearGradient(PAD, 0, PAD + 96, 0);
  bar.addColorStop(0, "#19f0ff");
  bar.addColorStop(1, "#ff2bd6");
  x.fillStyle = bar;
  rr(x, PAD, PAD, 96, 8, 4);
  x.fill();

  x.textBaseline = "alphabetic";
  x.textAlign = "left";
  x.fillStyle = "#e9f3ff";
  x.font = `600 66px ${DISPLAY}`;
  x.fillText("My exams", PAD, PAD + 110);
  x.fillStyle = "#8e97b8";
  x.font = `400 30px ${TEXT}`;
  x.fillText(
    `${rows.length} upcoming ${rows.length === 1 ? "exam" : "exams"}`,
    PAD,
    PAD + 160,
  );

  list.forEach((r, i) => {
    const y = HEAD + i * (ROW_H + GAP);
    const clash = (withMap[examKey(r)] || []).length > 0;
    const d = toDate(r.date);

    rr(x, PAD, y, W - PAD * 2, ROW_H, 30);
    x.fillStyle = "rgba(255,255,255,0.06)";
    x.fill();
    x.lineWidth = clash ? 3 : 1.5;
    x.strokeStyle = clash ? "#ff5d73" : "rgba(255,255,255,0.12)";
    x.stroke();

    const bx = PAD + 24;
    const by = y + 30;
    const bw = 132;
    const bh = 130;
    rr(x, bx, by, bw, bh, 22);
    x.fillStyle = "rgba(255,255,255,0.08)";
    x.fill();
    x.textAlign = "center";
    x.fillStyle = "#e9f3ff";
    x.font = `600 62px ${DISPLAY}`;
    x.fillText(d ? String(d.getDate()) : "-", bx + bw / 2, by + 74);
    x.fillStyle = "#8e97b8";
    x.font = `700 24px ${TEXT}`;
    x.fillText(
      d
        ? d.toLocaleDateString("en-GB", { month: "short", year: "numeric" })
        : "",
      bx + bw / 2,
      by + 110,
    );

    x.textAlign = "left";
    const tx = bx + bw + 30;
    const full = W - PAD - 28 - tx;

    x.fillStyle = "#e9f3ff";
    x.font = `600 34px ${DISPLAY}`;
    x.fillText(fit(x, r.course, full - (clash ? 96 : 0)), tx, y + 66);

    if (r.title) {
      x.fillStyle = "#8e97b8";
      x.font = `400 27px ${TEXT}`;
      x.fillText(fit(x, r.title, full), tx, y + 104);
    }

    x.fillStyle = "#e9f3ff";
    x.font = `700 27px ${TEXT}`;
    const when = [
      d ? d.toLocaleDateString("en-GB", { weekday: "long" }) : "",
      r.time,
    ]
      .filter(Boolean)
      .join(", ");
    x.fillText(fit(x, when, full), tx, y + 140);

    const extra = [r.slot, r.room, r.faculty].filter(Boolean).join(", ");
    if (extra) {
      x.fillStyle = "#8e97b8";
      x.font = `400 23px ${TEXT}`;
      x.fillText(fit(x, extra, full), tx, y + 172);
    }

    if (clash) {
      x.textAlign = "right";
      x.fillStyle = "#ff5d73";
      x.font = `700 24px ${TEXT}`;
      x.fillText("Clash", W - PAD - 28, y + 62);
    }
  });

  let y = HEAD + list.length * (ROW_H + GAP);
  x.textAlign = "left";
  if (more > 0) {
    x.fillStyle = "#8e97b8";
    x.font = `400 28px ${TEXT}`;
    x.fillText(`and ${more} more`, PAD, y + 30);
    y += 64;
  }
  x.fillStyle = "#8e97b8";
  x.font = `400 24px ${TEXT}`;
  x.fillText(`Made with Exam Routine, ${window.location.host}`, PAD, y + 62);

  return new Promise((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(new Error("image"))), "image/png"),
  );
}

// phone e share sheet khole (WhatsApp ekhan theke), na hole download kore
export async function shareFile(blob, filename, title) {
  const file = new File([blob], filename, { type: blob.type || "image/png" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return "shared";
    } catch (err) {
      if (err && err.name === "AbortError") return "cancelled";
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "downloaded";
}
