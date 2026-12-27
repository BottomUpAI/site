#!/usr/bin/env node
// node cli.mjs <dist> <origin>: draws a built site's link-preview pictures (what the integration runs after a build).
import { shareSite } from "./integration.mjs";

const [dir, origin] = process.argv.slice(2);
const t = Date.now();
const r = await shareSite(dir, origin);
for (const f of r.failed) console.warn(`share: no picture for ${f}`);
console.log(`share: ${r.pictures} pictures for ${r.pages} pages, ${(r.bytes / 1024).toFixed(0)} KB, ${((Date.now() - t) / 1000).toFixed(1)} s`);
if (r.failed.length) process.exitCode = 1;
