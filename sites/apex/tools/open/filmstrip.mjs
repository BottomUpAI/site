// usage: node cap.mjs <url> <out-prefix> [--cpu 4] [--wk] [--w 390] [--secs 9] ; Chromium, slow 4G (1.6 Mbps down, 150 ms), CPU throttled.
// Writes <out>.json {requests:[{url,type,prio,start,resp,end,bytes,wire}], frames:[{t,file}], marks} and <out>-f<ms>.jpg frames at 0.5 s steps.
import { chromium, devices } from "/home/council/work/home-open/site/node_modules/playwright/index.mjs";
import { writeFileSync } from "node:fs";
const a = process.argv.slice(2); const url = a[0], out = a[1];
const opt = (k, d) => { const i = a.indexOf(k); return i < 0 ? d : a[i + 1]; };
const cpu = +opt("--cpu", 4), W = +opt("--w", 390), secs = +opt("--secs", 9), net = opt("--net", "4g"), dsf = +opt("--dsf", 3);
const NET = { "4g": [150, 1.6e6 / 8], "fast": [20, 20e6 / 8] }[net];
const browser = await chromium.launch({ args: ["--ignore-certificate-errors"] });
const ctx = await browser.newContext({ ...devices["Pixel 5"], viewport: { width: W, height: 844 }, screen: { width: W, height: 844 }, deviceScaleFactor: dsf, timezoneId: "Asia/Tokyo", ignoreHTTPSErrors: true, reducedMotion: opt("--rm", "no-preference"), javaScriptEnabled: opt("--nojs") ? false : true });
const page = await ctx.newPage();
await page.addInitScript(`(()=>{const RD=Date,base=RD.parse("2026-12-21T14:10:00Z"),t0=performance.now();const now=()=>base+(performance.now()-t0);class D extends RD{constructor(...a){a.length?super(...a):super(now())}static now(){return now()}}window.Date=D})()`);
await page.addInitScript(`window.__lt=[];try{new PerformanceObserver(l=>{for(const e of l.getEntries())window.__lt.push([Math.round(e.startTime),Math.round(e.duration)])}).observe({type:"longtask",buffered:true})}catch(e){}window.__ls=[];window.__marks={};try{new PerformanceObserver(l=>{for(const e of l.getEntries())window.__ls.push({t:Math.round(e.startTime),v:+e.value.toFixed(4),n:(e.sources||[]).map(s=>s.node&&(s.node.id||s.node.className||s.node.nodeName))})}).observe({type:"layout-shift",buffered:true})}catch(e){}
try{new PerformanceObserver(l=>{for(const e of l.getEntries())window.__marks[e.name]=Math.round(e.startTime)}).observe({type:"paint",buffered:true})}catch(e){}
try{new PerformanceObserver(l=>{for(const e of l.getEntries())window.__marks.lcp=Math.round(e.startTime)}).observe({type:"largest-contentful-paint",buffered:true})}catch(e){}`);
await page.addInitScript(`window.__cl=[];document.addEventListener("DOMContentLoaded",()=>{const st=document.getElementById("stage");if(!st)return;const rec=()=>window.__cl.push([Math.round(performance.now()),st.className]);rec();new MutationObserver(rec).observe(st,{attributes:true,attributeFilter:["class"]})})`);
const cdp = await ctx.newCDPSession(page);
await cdp.send("Network.enable"); await cdp.send("Page.enable");
const R = new Map(); let t0wall = null, t0mono = null;
cdp.on("Network.requestWillBeSent", (e) => { if (t0mono === null) { t0mono = e.timestamp; t0wall = e.wallTime; } R.set(e.requestId, { url: e.request.url.replace(/^https?:\/\/[^/]+/, ""), type: e.type, prio: e.request.initialPriority, start: Math.round((e.timestamp - t0mono) * 1000), init: e.initiator.type, frm: e.initiator.url ? e.initiator.url.split("/").pop() : "" }); });
cdp.on("Network.responseReceived", (e) => { const r = R.get(e.requestId); if (r) { r.resp = Math.round((e.timestamp - t0mono) * 1000); r.status = e.response.status; r.proto = e.response.protocol; } });
cdp.on("Network.loadingFinished", (e) => { const r = R.get(e.requestId); if (r) { r.end = Math.round((e.timestamp - t0mono) * 1000); r.wire = e.encodedDataLength; } });
const frames = [];
cdp.on("Page.screencastFrame", (e) => { frames.push({ wall: e.metadata.timestamp, data: e.data }); cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {}); });
if (cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
if (NET) await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: NET[0], downloadThroughput: NET[1], uploadThroughput: 750e3 / 8 });
await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 85, maxWidth: W * dsf, maxHeight: 844 * dsf, everyNthFrame: 1 });
page.goto(url, { waitUntil: "commit" }).catch(() => {});
await new Promise((r) => setTimeout(r, secs * 1000));
await cdp.send("Page.stopScreencast");
const info = await page.evaluate(() => ({ ls: window.__ls, marks: window.__marks, cl: window.__cl, lt: window.__lt, docH: document.documentElement.scrollHeight, nav: (() => { const n = performance.getEntriesByType("navigation")[0]; return n ? { dcl: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd) } : null; })() })).catch((e) => ({ err: String(e) }));
const origin = (t0wall - 0) ;
const fr = []; const { writeFileSync: wf } = await import("node:fs");
// the navigation start in wall time is the first request's wallTime (document request)
for (const f of frames) fr.push({ t: Math.round((f.wall - origin) * 1000), data: f.data });
// 0.5 s steps: the last frame at or before each step
const STEP = +opt("--step", 0.5); const steps = []; for (let s = STEP; s <= secs - 0.5 + 1e-9; s += STEP) { const c = fr.filter((f) => f.t <= s * 1000).at(-1); if (c) { const file = `${out}-f${String(Math.round(s * 1000)).padStart(5, "0")}.jpg`; wf(file, Buffer.from(c.data, "base64")); steps.push({ s, file, at: c.t }); } }
writeFileSync(out + ".json", JSON.stringify({ requests: [...R.values()], steps, ...info, frameTimes: fr.map((f) => f.t) }, null, 1));
await browser.close();
