// Lights the ship's general arrangement on /council/ (LOOK=chart) from the feeds the page already read: a lamp in an office's rooms
// for a turn it filed today (New York), a ring while one of its hands is at work now, a bar for its open queue, a flag for an open
// incident. Only attributes and custom properties change, never a size, so nothing moves. A feed that is missing or old lights
// nothing: no attribute is set from an old reading (the page's own panels say "stale").
import { isStale, todayIn, HOME_ZONE } from "@bottomuplabs/ui/live/core";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const rows = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter(isObj) : []);
const fresh = (s: unknown, now: Date): s is Obj => isObj(s) && typeof s["at"] === "string" && !isStale(s["at"], now);

export function lightDeck(doc: Document, snaps: { council?: unknown; activity?: unknown; incidents?: unknown }, now: Date): void {
  const items = [...doc.querySelectorAll<HTMLElement>(".council-agents li[data-office]")];
  if (items.length === 0) return;
  const today = new Set<string>(), working = new Set<string>(), open = new Set<string>();
  const queue = new Map<string, number>();
  const { council, activity, incidents } = snaps;
  if (fresh(council, now)) for (const t of rows(council["today"])) if (typeof t["by"] === "string" && typeof t["at"] === "string" && !Number.isNaN(Date.parse(t["at"])) && todayIn(HOME_ZONE, new Date(t["at"])) === todayIn(HOME_ZONE, now)) today.add(t["by"]);
  // the panels judge the inner readings by their own times, so the lamps do too
  const inner = (o: unknown): boolean => !isObj(o) || typeof o["at"] !== "string" || !isStale(o["at"], now);
  if (fresh(activity, now)) {
    const roles = inner(activity["now"]) && isObj(activity["now"]) && isObj(activity["now"]["roles"]) ? activity["now"]["roles"] : {};
    for (const [k, v] of Object.entries(roles)) if (typeof v === "number" && v > 0) working.add(k);
    const q = inner(activity["queue"]) && isObj(activity["queue"]) && isObj(activity["queue"]["offices"]) ? activity["queue"]["offices"] : {};
    for (const [k, v] of Object.entries(q)) if (isObj(v) && typeof v["open"] === "number" && v["open"] >= 0) queue.set(k, v["open"]);
  }
  if (fresh(incidents, now)) for (const i of rows(incidents["items"])) if (i["closed"] == null && typeof i["by"] === "string") open.add(i["by"]);
  const most = Math.max(1, ...queue.values());
  for (const li of items) {
    const o = li.dataset["office"]!;
    li.toggleAttribute("data-lit", today.has(o));
    li.toggleAttribute("data-now", working.has(o));
    li.toggleAttribute("data-incident", open.has(o));
    if (queue.has(o)) li.style.setProperty("--open", String(Math.round((queue.get(o)! / most) * 100) / 100));
  }
}
