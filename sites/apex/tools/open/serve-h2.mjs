// usage: H2PRIO bandwidth sim: node serve2.mjs <distdir> <port> [kBps=200] [latencyMs=150]
// HTTP/2 over TLS, one connection like a CDN would give; the bytes leave at <kBps> shared out by the request's urgency
// (the `priority: u=N` header Chrome sends: lower u first, equal urgency share evenly), as CloudFront does. Gzip for text. Run the browser with NO network throttle.
import http2 from "node:http2"; import { readFileSync, statSync, existsSync } from "node:fs"; import { join, extname } from "node:path"; import zlib from "node:zlib";
const [dist, port = "4510", kb = "200", lat = "150"] = process.argv.slice(2);
const live = process.env.LIVE || new URL("./live/", import.meta.url).pathname; const RATE = +kb * 1000, LAT = +lat;
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".woff2": "font/woff2", ".json": "application/json", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".txt": "text/plain", ".xml": "application/xml", ".ico": "image/x-icon" };
const GZ = new Set([".html", ".js", ".css", ".json", ".svg", ".txt", ".xml"]);
const queue = new Set(); const TICK = 10; let budget = 0;
setInterval(() => {
  budget += RATE * TICK / 1000; if (budget > RATE * 0.05) budget = RATE * 0.05; // no saving up
  while (budget >= 1 && queue.size) {
    const live_ = [...queue].filter((j) => j.t0 <= Date.now()); if (!live_.length) break; const u = Math.min(...live_.map((j) => j.u)); let grp = live_.filter((j) => j.u === u);
    // RFC 9218: of one urgency, the requests that are not incremental go one at a time in the order asked, before the incremental ones share what is left
    const whole = grp.filter((j) => !j.inc); if (whole.length) grp = [whole[0]];
    const share = Math.max(512, Math.floor(budget / grp.length));
    let sent = 0;
    for (const j of grp) { if (j.t0 > Date.now()) continue; const n = Math.min(share, j.buf.length - j.off); if (n <= 0) continue; j.res.write(j.buf.subarray(j.off, j.off + n)); j.off += n; sent += n; if (j.off >= j.buf.length) { j.res.end(); queue.delete(j); } }
    if (!sent) break; budget -= sent;
  }
}, TICK);
const handler = (q, r) => {
  const p = decodeURIComponent(new URL(q.url, "http://x").pathname); let f;
  if (p.startsWith("/live/v1/")) f = join(live, p.slice(9)); else { f = join(dist, p); if (existsSync(f) && statSync(f).isDirectory()) f = join(f, "index.html"); else if (!existsSync(f) && existsSync(f + ".html")) f += ".html"; }
  if (!existsSync(f) || statSync(f).isDirectory()) { r.writeHead(404); return r.end("no"); }
  const e = extname(f); let b = readFileSync(f); const h = { "content-type": T[e] || "application/octet-stream", "cache-control": p.startsWith("/_astro/") ? "public, max-age=31536000, immutable" : "no-cache" };
  if (GZ.has(e)) { b = zlib.gzipSync(b, { level: 6 }); h["content-encoding"] = "gzip"; }
  h["content-length"] = b.length; r.writeHead(200, h);
  const u = +((/u=(\d)/.exec(q.headers.priority || "") || [])[1] ?? 3); if (process.env.LOGP) console.log(u, q.headers.priority, p.slice(0, 50));
  const inc = /(^|,)\s*i\b/.test(q.headers.priority || ""); queue.add({ res: r, buf: b, off: 0, u, inc, t0: Date.now() + LAT / 2, url: p });
};
http2.createSecureServer({ key: readFileSync(new URL("./cert/k.pem", import.meta.url)), cert: readFileSync(new URL("./cert/c.pem", import.meta.url)) }, handler).listen(+port, () => console.log("up", port, "h2prio", kb, "kB/s", lat, "ms"));
