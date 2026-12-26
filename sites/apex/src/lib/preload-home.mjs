import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** The scripts a module script pulls in, as the browser would find them: its static imports and its dynamic ones (the bundler's
 *  `import("./x.js")` and the lists `__vite__mapDeps` names), followed on down. Only files in /_astro/. */
export function chunksOf(entry, read) {
  const seen = new Set();
  const walk = (name) => {
    if (seen.has(name)) return;
    seen.add(name);
    const text = read(name);
    if (text === undefined) return;
    for (const m of text.matchAll(/(?:from\s*|import\s*\(\s*)[`"']\.\/([\w.-]+\.js)[`"']/g)) walk(m[1]);
    for (const m of text.matchAll(/"_astro\/([\w.-]+\.js)"/g)) walk(m[1]);
  };
  walk(entry);
  seen.delete(entry);
  return [...seen];
}

/** Puts `<link rel="modulepreload">` for home's module scripts and every script they will pull in (render, the preload helper, the stage's chunk) at the top of its
 *  head. Without them the browser finds each only after the one before has arrived and run, and on a slow phone each then waits in the queue
 *  behind the pictures: the scene's script came at 4.2 s of a 4.4 s load. With them all are asked for at the first look at the page.
 *  @param {string} html @param {(name: string) => string | undefined} read */
export function withPreloads(html, read) {
  const entries = [...html.matchAll(/<script[^>]*type="module"[^>]*src="\/_astro\/([\w.-]+\.js)"/g)].map((m) => m[1]);
  const own = new Set(entries);
  const all = [...entries, ...new Set(entries.flatMap((e) => chunksOf(e, read)))].filter((c, i, a) => a.indexOf(c) === i && (i < entries.length || !own.has(c)));
  if (all.length === entries.length) return html;
  // at the top of the head (after the charset and the viewport), ahead of the pictures and the styles' own requests: the scripts are 20 KB in all
  const links = all.map((c) => `<link rel="modulepreload" href="/_astro/${c}">`).join("");
  return /<meta name="viewport"[^>]*>/.test(html) ? html.replace(/<meta name="viewport"[^>]*>/, (m) => m + links) : html.replace("<head>", `<head>${links}`);
}

/** An Astro integration: home's built page gets its scripts' preloads (withPreloads).
 *  @returns {import("astro").AstroIntegration} */
export function preloadHomeIntegration() {
  return {
    name: "preload-home",
    hooks: {
      "astro:build:done": ({ dir }) => {
        const root = fileURLToPath(dir);
        const file = join(root, "index.html");
        if (!existsSync(file)) return;
        const read = (name) => (existsSync(join(root, "_astro", name)) ? readFileSync(join(root, "_astro", name), "utf8") : undefined);
        writeFileSync(file, withPreloads(readFileSync(file, "utf8"), read));
      },
    },
  };
}
