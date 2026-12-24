// The contrast of a colour against a stack of linear gradients, at every point down the stack. Used on hindcast's dusk
// stage (a ground made of gradients, which axe does not measure): by the e2e spec on the browser's computed
// background-image, and by a unit test on the declared CSS, so the arithmetic is checked where it can run.
// Accepts #rrggbb, rgb() and rgba(); stops with a % position or none (spread evenly, as CSS does); a leading direction
// or angle, first, is skipped (these gradients run top to bottom); any other part it cannot read throws. Layers are
// listed top first, as in CSS; the last must be opaque.
import { contrast } from "../../../../packages/ui/src/contrast";

type Rgba = [number, number, number, number];
type Stop = { c: Rgba; at: number };

/** split at the commas that are not inside parentheses */
const split = (s: string): string[] => {
  const out: string[] = [];
  let depth = 0, from = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "(") depth++;
    else if (s[i] === ")") depth--;
    else if (s[i] === "," && depth === 0) {
      out.push(s.slice(from, i).trim());
      from = i + 1;
    }
  }
  out.push(s.slice(from).trim());
  return out;
};

export function parseColour(s: string): Rgba | null {
  const t = s.trim();
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(t);
  if (hex) return [parseInt(hex[1]!, 16), parseInt(hex[2]!, 16), parseInt(hex[3]!, 16), 1];
  const fn = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(t);
  if (fn) return [Number(fn[1]), Number(fn[2]), Number(fn[3]), fn[4] === undefined ? 1 : Number(fn[4])];
  return null;
}

function stopsOf(gradient: string): Stop[] {
  const inner = /^linear-gradient\(([\s\S]*)\)$/.exec(gradient.trim())?.[1];
  if (inner === undefined) throw new Error(`not a linear gradient: ${gradient}`);
  // only the first part may be a direction or an angle; any other part that is not a stop we can read is an error, never
  // dropped (a dropped stop would measure the words against a ground the page does not have)
  const raw = split(inner).flatMap((part, i): Stop[] => {
    if (i === 0 && /^(?:to(?:\s+(?:top|bottom|left|right)){1,2}|-?[\d.]+(?:deg|grad|rad|turn))$/i.test(part)) return [];
    const m = /^(#[0-9a-f]{6}|rgba?\([^)]*\))\s*(?:([\d.]+)%)?$/i.exec(part);
    const c = m ? parseColour(m[1]!) : null;
    if (!m || !c) throw new Error(`a gradient part that is not a colour stop this reads: "${part}" in ${gradient}`);
    return [{ c, at: m[2] === undefined ? NaN : Number(m[2]) }];
  });
  if (raw.length < 2) throw new Error(`fewer than two colour stops: ${gradient}`);
  if (Number.isNaN(raw[0]!.at)) raw[0]!.at = 0;
  if (Number.isNaN(raw[raw.length - 1]!.at)) raw[raw.length - 1]!.at = 100;
  for (let i = 1; i < raw.length - 1; i++) {
    if (!Number.isNaN(raw[i]!.at)) continue;
    let j = i;
    while (Number.isNaN(raw[j]!.at)) j++;
    const a = raw[i - 1]!.at, b = raw[j]!.at;
    for (let k = i; k < j; k++) raw[k]!.at = a + ((b - a) * (k - i + 1)) / (j - i + 1);
  }
  return raw;
}

/** the colour of one gradient at p (0 to 100), interpolated in premultiplied alpha as browsers do */
function at(stops: Stop[], p: number): Rgba {
  if (p <= stops[0]!.at) return stops[0]!.c;
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1]!, b = stops[i]!;
    if (p > b.at) continue;
    const t = b.at === a.at ? 1 : (p - a.at) / (b.at - a.at);
    const alpha = a.c[3] + (b.c[3] - a.c[3]) * t;
    if (alpha === 0) return [0, 0, 0, 0];
    const ch = (k: number) => (a.c[k]! * a.c[3] + (b.c[k]! * b.c[3] - a.c[k]! * a.c[3]) * t) / alpha;
    return [ch(0), ch(1), ch(2), alpha];
  }
  return stops[stops.length - 1]!.c;
}

const hex = (c: number[]) => `#${c.slice(0, 3).map((x) => Math.round(x).toString(16).padStart(2, "0")).join("")}`;

/** the opaque colour of the whole stack at p */
export function groundAt(backgroundImage: string, p: number): string {
  const layers = split(backgroundImage).map(stopsOf).reverse();
  let c = at(layers[0]!, p);
  if (c[3] < 1) throw new Error("the bottom gradient is not opaque");
  for (const l of layers.slice(1)) {
    const top = at(l, p);
    c = [0, 1, 2].map((k) => top[k]! * top[3] + c[k]! * (1 - top[3])).concat(1) as Rgba;
  }
  return hex(c);
}

/** the lowest contrast of `fg` against the stack, from top to bottom, and where it falls */
export function worstContrast(backgroundImage: string, fg: string): { ratio: number; at: number; ground: string } {
  const ink = parseColour(fg);
  if (!ink || ink[3] !== 1) throw new Error(`not an opaque colour: ${fg}`);
  let worst = { ratio: Infinity, at: 0, ground: "" };
  for (let p = 0; p <= 100; p++) {
    const ground = groundAt(backgroundImage, p);
    const ratio = contrast(hex(ink), ground);
    if (ratio < worst.ratio) worst = { ratio, at: p, ground };
  }
  return worst;
}
