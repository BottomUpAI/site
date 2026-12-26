// usage: node serve.mjs <distdir> <port> [liveDir]   static server with gzip (as CloudFront does), the live feeds from liveDir, counts nothing
import http from "node:http"; import http2 from "node:http2"; import { readFileSync, statSync, existsSync } from "node:fs"; import { join, extname } from "node:path"; import zlib from "node:zlib";
const [dist, port = "4500", live = new URL("./live/", import.meta.url).pathname] = process.argv.slice(2);
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".woff2": "font/woff2", ".json": "application/json", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".txt": "text/plain", ".xml": "application/xml", ".ico": "image/x-icon" };
const GZ = new Set([".html", ".js", ".css", ".json", ".svg", ".txt", ".xml"]);
const H2 = process.env.H2 === "1"; const handler = (q, r) => {
  let p = decodeURIComponent(new URL(q.url, "http://x").pathname);
  let f;
  if (p.startsWith("/live/v1/")) f = join(live, p.slice(9));
  else { f = join(dist, p); if (existsSync(f) && statSync(f).isDirectory()) f = join(f, "index.html"); else if (!existsSync(f) && existsSync(f + ".html")) f += ".html"; }
  if (!f.startsWith(dist) && !f.startsWith(live) || !existsSync(f)) { r.writeHead(404); return r.end("no"); }
  const e = extname(f); let b = readFileSync(f); const h = { "content-type": T[e] || "application/octet-stream", "cache-control": p.startsWith("/_astro/") ? "public, max-age=31536000, immutable" : "no-cache" };
  if (GZ.has(e) && /gzip/.test(q.headers["accept-encoding"] || "")) { b = zlib.gzipSync(b, { level: 6 }); h["content-encoding"] = "gzip"; }
  h["content-length"] = b.length; r.writeHead(200, h); r.end(b);
};
const srv = H2 ? http2.createSecureServer({ key: readFileSync(new URL("./cert/k.pem", import.meta.url)), cert: readFileSync(new URL("./cert/c.pem", import.meta.url)), allowHTTP1: true }, handler) : http.createServer(handler);
srv.listen(+port, () => console.log("up", port, H2 ? "h2" : "h1"));
