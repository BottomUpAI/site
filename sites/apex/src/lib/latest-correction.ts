import { HOME_ZONE, todayIn } from "@bottomuplabs/ui/live/core";
import { editions } from "../paper/gate.mjs";
import { ageDays, showsOn } from "./correction-age.ts";

export type Correction = { date: string; head: string; href: string };

/** The newest correction The Fog Bell has printed (an article in the `correction` slot of a pressed edition), while it is under a week old in New York; else nothing. */
export function latestCorrection(now: Date = new Date(), dir?: string): Correction | undefined {
  const today = todayIn(HOME_ZONE, now);
  for (const { date, ed } of editions(dir)) {
    const a = ed.articles.find((x) => x.slot === "correction" && x.headline);
    if (!a || ageDays(date, today) < 0) continue; // an edition dated ahead is not printed yet: the one before it is still the newest
    return showsOn(date, today) ? { date, head: a.headline!, href: `/paper/${date}/${/^[\w-]+$/.test(a.id) ? `#a-${a.id}` : ""}` } : undefined;
  }
  return undefined;
}
