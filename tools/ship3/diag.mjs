// node diag.mjs webkit /builds/ 320 light|dark : which elements stick out sideways / fail contrast
import { chromium, firefox, webkit } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const [bn, path, w, scheme] = process.argv.slice(2);
const b = await { chromium, firefox, webkit }[bn].launch();
const ctx = await b.newContext({ viewport: { width: +w, height: 800 }, colorScheme: scheme });
const p = await ctx.newPage();
await p.goto(`http://localhost:4431${path}`, { waitUntil: "networkidle" });
console.log(await p.evaluate(() => { const W = innerWidth, o = []; for (const e of document.querySelectorAll("body *")) { const r = e.getBoundingClientRect(); if (r.right > W + 1 && r.width > 0) o.push(`${e.tagName}.${e.className && e.className.baseVal === undefined ? e.className : ""} right=${Math.round(r.right)}`); } return o.slice(0, 12).join("\n") + `\nscrollW=${document.documentElement.scrollWidth} W=${W}`; }));
const v = (await new AxeBuilder({ page: p }).withRules(["color-contrast"]).analyze()).violations;
for (const x of v) for (const n of x.nodes.slice(0, 5)) console.log(n.target.join(" "), n.any[0]?.message?.slice(0, 120));
await b.close();
