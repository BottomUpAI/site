// usage: node tools/tune-rows.mts means.json : finds each sea row's brightness tweak (BOARDS tw) so that every crest keeps a step of colour from the row behind, at day, sunset and night
import { readFileSync } from "node:fs";
import { BOARDS, hourOf, matrixFor } from "../src/lib/depth-light.ts";
import { skyAt } from "../src/lib/sky.ts";
import { oklab } from "../tests/e2e/stage-light-lib.ts";
const means = JSON.parse(readFileSync(process.argv[2]!, "utf8")) as Record<string, { up: number[]; dn: number[] }[]>;
const ROWS = ["far-a", "swell", "chop-c", "ship-swell", "far-b", "chop-b", "breaker-a", "breaker-b", "foam"];
const edges = Object.keys(means).slice(1); // sky / far-a is the sky's
const hours = ["08:00", "12:00", "15:31", "16:20", "17:00", "22:00"].map((t) => { const [h, m] = t.split(":").map(Number) as [number, number]; return hourOf(skyAt(new Date(Date.UTC(2026, 11, 25, h + 5, m)))); });
const tw: Record<string, number> = Object.fromEntries(ROWS.map((r) => [r, 1]));
const apply = (m: number[], c: number[]) => [0, 1, 2].map((r) => Math.max(0, Math.min(255, 255 * (m[r * 5]! * c[0]! / 255 + m[r * 5 + 1]! * c[1]! / 255 + m[r * 5 + 2]! * c[2]! / 255 + m[r * 5 + 4]!))));
const score = () => {
  let worst = 99; const per: number[] = [];
  edges.forEach((name, k) => {
    let mn = 99;
    for (const h of hours) {
      const sum = (key: "up" | "dn") => [0, 1, 2].map((c) => (means[name]![0]![key][c]! + means[name]![1]![key][c]!) / 2);
      for (const B of BOARDS) if (tw[B.id] !== undefined) (B as { tw?: number }).tw = tw[B.id]!;
      const up = apply(matrixFor(ROWS[k]!, h), sum("up")), dn = apply(matrixFor(ROWS[k + 1]!, h), sum("dn"));
      const a = oklab(...(up as [number, number, number])), b = oklab(...(dn as [number, number, number]));
      mn = Math.min(mn, 100 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
    }
    per.push(mn); worst = Math.min(worst, mn);
  });
  return { worst, per };
};
let best = score();
for (let pass = 0; pass < 6; pass++) for (const r of ROWS.slice(1)) for (const d of [-0.02, 0.02, -0.01, 0.01]) {
  const old = tw[r]!; tw[r] = Math.max(0.9, Math.min(1.1, old + d));
  const s = score();
  if (s.worst > best.worst + 1e-6 || (Math.abs(s.worst - best.worst) < 1e-6 && s.per.reduce((p, c) => p + c, 0) > best.per.reduce((p, c) => p + c, 0) + 0.01)) best = s; else tw[r] = old;
}
console.log(JSON.stringify(tw), "worst", best.worst.toFixed(2), "per", best.per.map((v) => v.toFixed(1)).join(" "));
