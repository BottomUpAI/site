#!/usr/bin/env node
// Photographs the pieces of the site that are drawn in CSS and SVG (each study's little stage, each notebook's binding) into
// share/art/, small webp files the cards are made from. Run it when a study or a binding is new or changed; the build never needs a browser.
//
//   node packages/site-tools/share/paint.mjs <apex dist> <notebooks dist>
//
// The two dists are built sites (apex: any build with the studies; notebooks: built from the real notebooks, so every subject is on the shelf).
import { mkdirSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const sharp = require("sharp");
const ART = fileURLToPath(new URL("./art/", import.meta.url));
const SERVE = fileURLToPath(new URL("../serve.mjs", import.meta.url));
const [apexDist, nbDist] = process.argv.slice(2);
if (!apexDist || !nbDist) { console.error("usage: paint.mjs <apex dist> <notebooks dist>"); process.exit(2); }

const serve = (dist, port) => spawn("node", [SERVE], { cwd: join(dist, ".."), env: { ...process.env, PORT: String(port) }, stdio: "ignore" });
const servers = [serve(apexDist, 4781), serve(nbDist, 4782)];
await new Promise((r) => setTimeout(r, 1500));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 3 });
  async function paint(url, selector, out, opts = {}) {
    await page.goto(url);
    await page.waitForTimeout(600);
    const png = await page.locator(selector).first().screenshot({ animations: "disabled" });
    await sharp(png).webp({ quality: 88 }).toFile(join(ART, out));
    console.log("painted", out);
  }
  mkdirSync(join(ART, "studies"), { recursive: true });
  mkdirSync(join(ART, "bindings"), { recursive: true });
  for (const slug of readdirSync(join(apexDist, "research"), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)) {
    if (slug === "weather-map") continue;
    await paint(`http://localhost:4781/research/${slug}/`, ".rm-study-model", `studies/${slug}.webp`);
  }
  // Every book on the shelf, named for its notebook's address (subject__notebook).
  await page.goto("http://localhost:4782/");
  const books = await page.locator(".shelf li a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  for (let i = 0; i < books.length; i++) {
    const [subject, notebook] = (books[i] ?? "").split("/").filter(Boolean);
    if (!subject || !notebook) continue;
    const png = await page.locator(".shelf li").nth(i).screenshot({ animations: "disabled" });
    await sharp(png).webp({ quality: 88 }).toFile(join(ART, `bindings/${subject}__${notebook}.webp`));
    console.log("painted", subject, notebook);
  }
} finally {
  await browser.close();
  for (const s of servers) s.kill();
}
