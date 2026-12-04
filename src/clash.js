import { slotOf } from "./calendar";
import { stateOf } from "./ExamCards";

export const examKey = (r) => `${r.course}|${r.date}|${r.time}`;

// Duto exam er shomoy ek-ei shomoye porle clash. Shomoy na thakle (sharadin) dhora hoy na
export function findClashes(rows) {
  const items = rows
    .map((r) => ({ r, t: slotOf(r) }))
    .filter((x) => x.t && !x.t.allDay && stateOf(x.r) !== "past")
    .sort((a, b) => a.t.start - b.t.start);

  const pairs = [];
  const withMap = {};
  const put = (r, other) => {
    const k = examKey(r);
    if (!withMap[k]) withMap[k] = [];
    withMap[k].push(other.course);
  };

  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      if (items[j].t.start >= items[i].t.end) break;
      pairs.push({ a: items[i].r, b: items[j].r });
      put(items[i].r, items[j].r);
      put(items[j].r, items[i].r);
    }
  }
  return { pairs, withMap };
}
