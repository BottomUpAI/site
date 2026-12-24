// What home's agents' bands say in words, built only from fields the live feeds
// carry. Pure functions: a feed reading in, a string out; nothing here invents a
// word the feed did not give (a count, an office, a time, a check).
//
// MERGE NOTE: another piece (branch agent-council) adds src/lib/agent-readings.ts
// for the council page, with feed-to-reading adapters of its own. Where the two
// read the same fields (the turn's office, time and check; the agents' count; a
// light's state; an incident's span), keep one adapter and have home import it;
// this file's `sentence`, `span`, `asOfLine` and `figure` are home's own wording.

/** "one" to "nine" in words, a plain digit above. */
const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
export const count = (n: number) => WORDS[n] ?? String(n);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export interface TurnReading {
  by: string;
  /** hh:mm in New York, as the turn's card says it */
  clock: string;
  held: boolean;
}

/** "Three offices took turns today, last turn 15:05, one held for review." The
 *  turns are today's, newest first; no turns, no sentence. */
export function sentence(turns: readonly TurnReading[]): string | undefined {
  const first = turns[0];
  if (first === undefined) return undefined;
  const offices = new Set(turns.map((t) => t.by)).size;
  const held = turns.filter((t) => t.held).length;
  const who = offices === 1 ? "one office took turns" : `${count(offices)} offices took turns`;
  const text = `${who} today, last turn ${first.clock}${held > 0 ? `, ${count(held)} held for review` : ""}.`;
  return cap(text);
}

/** The figure's words: "6 agents working now", or, when the count is old or a
 *  source did not report, what was reported and when. */
export function figure(total: number, o: { clock: string; partial: boolean; silent: boolean }): { n: string; words: string } {
  const unit = total === 1 ? "agent" : "agents";
  if (o.partial || o.silent) return { n: String(total), words: total === 0 ? `none reported working at ${o.clock}` : `${unit} reported working at ${o.clock}` };
  return { n: String(total), words: total === 0 ? "agents working now" : `${unit} working now` };
}

/** "1 d 6 h", "5 h 30 min", "12 min": how long between two instants (ms), whole
 *  minutes; a negative or non-finite span is not said. */
export function span(ms: number): string | undefined {
  if (!Number.isFinite(ms) || ms < 0) return undefined;
  const min = Math.floor(ms / 60_000);
  const d = Math.floor(min / 1440);
  const h = Math.floor((min % 1440) / 60);
  const m = min % 60;
  if (d > 0) return `${d} d ${h} h`;
  if (h > 0) return m > 0 ? `${h} h ${m} min` : `${h} h`;
  return `${m} min`;
}

/** The one source-and-time line of the agents' side: "As of 15:20 ET · source:
 *  council, systems". `at` is the latest time of the feeds drawn, already
 *  written in New York time. */
export function asOfLine(at: string, sources: readonly string[], older: boolean): string {
  return `As of ${at} ET · source: ${sources.join(", ")}${older ? " · older than 20 minutes" : ""}`;
}
