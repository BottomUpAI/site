// node tour.mjs OUT.webm : a 390 px phone wanders through the pages, under 40 s (feeds as of the evening).
import { chromium } from "@playwright/test";
import { SITES } from "./pages.mjs";
import { serveFull } from "./feeds.mjs";
const out = process.argv[2];
const T = new Date("2026-12-24T22:40:00Z"); // 17:40 in New York
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, colorScheme: "light", recordVideo: { dir: out, size: { width: 390, height: 780 } } });
const p = await ctx.newPage();
await p.clock.setFixedTime(T);
await serveFull(p, T);
const url = (s, path) => `http://localhost:${SITES[s]}${path}`;
const wait = (ms) => p.waitForTimeout(ms);
const glide = async (to, ms = 1400) => { await p.evaluate(([y, ms]) => new Promise((r) => { const y0 = scrollY, t0 = performance.now(); const f = (t) => { const k = Math.min(1, (t - t0) / ms); scrollTo(0, y0 + (y - y0) * (k * k * (3 - 2 * k))); k < 1 ? requestAnimationFrame(f) : r(); }; requestAnimationFrame(f); }), [to, ms]); };
const t0 = Date.now(); const lap = (m) => console.log(m, ((Date.now() - t0) / 1000).toFixed(1));
const goto = async (s, path) => { lap(path); await p.goto(url(s, path), { waitUntil: "load" }); await wait(Math.round(500*0.7)); };
await goto("apex", "/"); await wait(Math.round(2200*0.7));                       // the ship
const wake = p.locator(".scene-wake").first();
if (await wake.count()) { await wake.scrollIntoViewIfNeeded(); const bb = await wake.boundingBox(); if (bb) await p.touchscreen.tap(bb.x + bb.width * 0.7, bb.y + bb.height * 0.6); await wait(Math.round(1500*0.7)); }
await glide(1500); await wait(Math.round(600*0.7));
await goto("apex", "/council/"); await wait(Math.round(1200*0.7)); await glide(500); await wait(Math.round(800*0.7));
await goto("apex", "/agents/akmon/"); await wait(Math.round(1200*0.7));           // a compartment of the ship
await p.locator(".deck-go a[rel=next]").first().click({ timeout: 4000 }); await p.waitForLoadState("load"); await wait(Math.round(1500*0.7));
await p.locator(".deck-go a[rel=next]").first().click({ timeout: 4000 }); await p.waitForLoadState("load"); await wait(Math.round(1500*0.7));
await goto("apex", "/learning/"); await wait(Math.round(500*0.7)); await glide(700); await wait(Math.round(900*0.7));
await goto("apex", "/timeline/"); await wait(Math.round(600*0.7)); await glide(400); await wait(Math.round(800*0.7));
await goto("apex", "/about/"); await wait(Math.round(500*0.7)); await glide(600); await wait(Math.round(800*0.7));
await goto("blog", "/"); await wait(Math.round(1200*0.7));
await goto("wiki", "/"); await wait(Math.round(1000*0.7));
await goto("notebooks", "/"); await wait(Math.round(700*0.7)); await glide(300); await wait(Math.round(900*0.7));
await ctx.close(); await b.close();
