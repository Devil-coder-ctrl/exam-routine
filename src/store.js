const fileKey = (uid) => `er_file_${uid}`;
const coursesKey = (uid) => `er_courses_${uid}`;

const read = (k) => {
  try {
    return JSON.parse(localStorage.getItem(k));
  } catch {
    return null;
  }
};
const write = (k, v) => {
  try {
    if (v == null) localStorage.removeItem(k);
    else localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* storage full or blocked */
  }
};

// user er upload kora routine file (shudhu oi user er device e)
export const loadFile = (uid) => {
  const v = read(fileKey(uid));
  return v && Array.isArray(v.rows) && v.rows.length ? v : null;
};
export const saveFile = (uid, v) => write(fileKey(uid), v);

// user er nijer course list
export const loadCourses = (uid) => {
  const v = read(coursesKey(uid));
  return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
};
export const saveCourses = (uid, list) =>
  write(coursesKey(uid), list.length ? list : null);
