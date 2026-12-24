// Small text helpers shared by the drawing kit and the parts: escaping, Eastern time and "ago".
// Nothing here reads the clock on its own: a page passes `now` (milliseconds), so a drawing is a
// pure function of its inputs and a test can fix the hour.
const ET = "America/New_York";

/** a number as a short svg coordinate: two decimals at most */
export const num = (n: number) => (Math.round(n * 100) / 100).toString();

const ENT: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
/** Escape any value for HTML text or a quoted attribute. A value whose toString throws becomes "". */
export const esc = (s: unknown): string => {
  let t: string;
  try {
    t = String(s);
  } catch {
    return "";
  }
  return t.replace(/[&<>"']/g, (c) => ENT[c] ?? c);
};

const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: ET, hour: "2-digit", minute: "2-digit", hour12: false });
const dayFmt = new Intl.DateTimeFormat("en-US", { timeZone: ET, month: "short", day: "numeric" });
const isValid = (d: Date) => Number.isFinite(d.getTime());
// only a string is an instant: new Date(null) is the epoch, which would print as 19:00 on Dec 31
const dateOf = (iso: unknown) => new Date(typeof iso === "string" ? iso : NaN);
// words whose singular is not `many` less its s: status, glass, series; fixes, patches, boxes, wishes, buzzes
const NO_GUESS = /(?:us|ss|is|(?:x|z|ch|sh|s)es|series|species)$/i;
/** The word for a count of `n`: `many` unless n is 1, then `one` if it is given, else `many` made singular
 *  (entries → entry, turns → turn, lines → line). A word it cannot undo safely (status, glass, series, fixes,
 *  patches) stays as written: pass `one` for those. */
export const unitWord = (n: unknown, many: string, one?: string): string => {
  if (n !== 1) return many;
  if (one) return one;
  if (NO_GUESS.test(many)) return many;
  return /[^aeiou]ies$/i.test(many) ? many.replace(/ies$/i, "y") : /s$/i.test(many) ? many.slice(0, -1) : many;
};
/** "15:20" in Eastern time. Anything but a parseable string gives "". */
export const fmtTime = (iso: unknown): string => {
  const d = dateOf(iso);
  return isValid(d) ? timeFmt.format(d) : "";
};
/** "Dec 23" in Eastern time. Anything but a parseable string gives "". */
export const fmtDay = (iso: unknown): string => {
  const d = dateOf(iso);
  return isValid(d) ? dayFmt.format(d) : "";
};
/** How long before `now` (ms) the instant `iso` was: "just now", "12 min ago", "3 h 5 min ago", "4 d ago". */
export const ago = (iso: unknown, now: number): string => {
  const t = Date.parse(iso as string);
  if (!Number.isFinite(t) || !Number.isFinite(now)) return "";
  const m = Math.round((now - t) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h < 48) return r && h < 6 ? `${h} h ${r} min ago` : `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
};
