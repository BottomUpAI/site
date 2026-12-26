// usage: node sum.mjs <cap.json> : request order and weights
import { readFileSync } from "node:fs";
const d = JSON.parse(readFileSync(process.argv[2], "utf8")); const rs = d.requests.filter((r) => r.end !== undefined);
const by = {}; for (const r of d.requests) { const k = r.type; by[k] = by[k] || { n: 0, kb: 0 }; by[k].n++; by[k].kb += (r.wire || 0) / 1024; }
console.log("totals", Object.entries(by).map(([k, v]) => `${k} ${v.n} / ${v.kb.toFixed(0)}KB`).join(" | "));
if (process.argv[3] !== "-q") for (const r of d.requests.sort((a, b) => a.start - b.start)) console.log(String(r.start).padStart(5), String(r.resp ?? "").padStart(5), String(r.end ?? "").padStart(5), (r.prio || "").padEnd9?.call?.(r.prio || "") ?? r.prio, r.type.padEnd(10), ((r.wire || 0) / 1024).toFixed(1).padStart(6) + "K", r.url.slice(0, 60));
console.log("stage classes", JSON.stringify(d.cl));
console.log("marks", JSON.stringify(d.marks), "nav", JSON.stringify(d.nav), "docH", d.docH, "CLS", d.ls.reduce((s, x) => s + x.v, 0).toFixed(4), JSON.stringify(d.ls.slice(0, 6)));
