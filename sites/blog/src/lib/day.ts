// A day's record: the JSON file a post may have beside it, written by
// Nathan's boot-camp tooling, never by hand and never into a post's prose.
// The site shows it as data (src/components/DayRecord.astro) and republishes
// all of it at /days.json.
//
// The shape is strict, so the exporter and the blog can't drift apart
// silently: an unknown key is a problem. Changing the shape is a change here
// and a new `version`.

export type DayItem = { kind: string; title: string; href?: string; detail?: string; done?: boolean };
export type Day = { version: 1; date: string; focus?: number | null; energy?: number | null; items: DayItem[] };

const SLUG = /^[a-z0-9][a-z0-9-]*$/;
const DAY_KEYS = new Set(["version", "date", "focus", "energy", "items"]);
const ITEM_KEYS = new Set(["kind", "title", "href", "detail", "done"]);

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Whether text is a real calendar date written YYYY-MM-DD. */
export function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isHttps(value: unknown): value is string {
  if (typeof value !== "string" || !/^https:\/\/\S+$/.test(value)) return false;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Reads a day-data file.
 * @returns the day, or every problem with it, each "<where>: <key>: <what>".
 */
export function parseDay(json: string, where: string): { day: Day } | { problems: string[] } {
  const problems: string[] = [];
  const problem = (message: string) => problems.push(`${where}: ${message}`);

  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return { problems: [`${where}: not valid JSON`] };
  }
  if (!isObject(data)) return { problems: [`${where}: must be an object`] };

  if (data["version"] !== 1) problem("version: must be 1");
  if (!isDate(data["date"])) problem("date: must be a date like 2026-12-05");
  for (const key of ["focus", "energy"] as const) {
    const value = data[key];
    if (value !== undefined && value !== null && (typeof value !== "number" || !Number.isFinite(value))) problem(`${key}: must be a number or null`);
  }

  const items = data["items"];
  if (!Array.isArray(items)) problem("items: must be a list");
  else {
    for (const [index, item] of items.entries()) {
      const at = `items.${index}`;
      if (!isObject(item)) {
        problem(`${at}: must be an object`);
        continue;
      }
      if (typeof item["kind"] !== "string" || !SLUG.test(item["kind"])) problem(`${at}.kind: must be a slug (a-z, 0-9, -)`);
      if (typeof item["title"] !== "string" || item["title"].trim() === "") problem(`${at}.title: required`);
      if (item["href"] !== undefined && !isHttps(item["href"])) problem(`${at}.href: must be an https:// address`);
      if (item["detail"] !== undefined && typeof item["detail"] !== "string") problem(`${at}.detail: must be text`);
      if (item["done"] !== undefined && typeof item["done"] !== "boolean") problem(`${at}.done: must be true or false`);
      for (const key of Object.keys(item)) if (!ITEM_KEYS.has(key)) problem(`${at}: unknown key "${key}"`);
    }
  }
  for (const key of Object.keys(data)) if (!DAY_KEYS.has(key)) problem(`unknown key "${key}"`);

  return problems.length > 0 ? { problems } : { day: data as Day };
}

/** Items grouped by kind: kinds in the order they first appear, items in file order. */
export function groupByKind(items: DayItem[]): { kind: string; items: DayItem[] }[] {
  const groups = new Map<string, DayItem[]>();
  for (const item of items) groups.set(item.kind, [...(groups.get(item.kind) ?? []), item]);
  return [...groups].map(([kind, grouped]) => ({ kind, items: grouped }));
}
