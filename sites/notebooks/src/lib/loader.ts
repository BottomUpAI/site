// Content loader: every published notebook in a checkout of the notebooks repo,
// rendered. The checkout is NOTEBOOKS_DIR; without it, the fixture notebooks
// the tests use, so the site builds on its own.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Loader } from "astro/loaders";
import { loadCatalog } from "./catalog.ts";
import { gitDates, gitIgnored } from "./git-dates.ts";
import type { Notebook } from "./listing.ts";
import { readFrom, renderNotebook } from "./notebook.ts";

export function notebooksLoader(): Loader {
  return {
    name: "notebooks",
    load: async ({ config, store, generateDigest, watcher, logger }) => {
      const site = fileURLToPath(config.root);
      const given = process.env["NOTEBOOKS_DIR"];
      const fixtures = given === undefined || given === "";
      const root = fixtures ? join(site, "tests/fixtures/notebooks") : resolve(given);
      // Images are written here and served from here, not kept in the content
      // store: a notebook's figures run to megabytes.
      const imageRoot = join(site, ".astro/notebook-images");

      async function loadAll() {
        logger.info(`reading ${fixtures ? relative(site, root) : root}${fixtures ? " (fixtures: NOTEBOOKS_DIR is not set)" : ""}`);
        // The fixtures' dates are the ones written in them, so pages built from
        // them don't change with this repository's history.
        const catalog = loadCatalog(root, fixtures ? undefined : gitDates(root), fixtures ? undefined : gitIgnored(root));
        store.clear();
        rmSync(imageRoot, { recursive: true, force: true });

        const published = catalog.subjects.reduce((sum, subject) => sum + subject.notebooks.length, 0);
        const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
        logger.info(
          `${count(catalog.subjects.length, "subject")}, ${published - catalog.resets.length} published, ${count(catalog.drafts.length, "draft")}, ${catalog.resets.length} reset, ${catalog.unlisted.length} unlisted`,
        );
        for (const draft of catalog.drafts) logger.info(`draft: ${draft}`);
        for (const reset of catalog.resets) logger.info(`reset: ${reset}`);
        for (const path of catalog.unlisted) logger.info(`unlisted: ${path}`);

        for (const [subjectOrder, subject] of catalog.subjects.entries()) {
          for (const entry of subject.notebooks) {
            const id = `${entry.subject}/${entry.name}`;
            const json = readFileSync(join(root, entry.file), "utf8");
            const rendered = await renderNotebook(json, entry.file, {
              base: `/${id}/`,
              readFile: readFrom(join(root, entry.dir)),
              title: entry.title,
              fallbackTitle: entry.name,
            });
            // A reset notebook keeps its page and its title, and nothing else.
            const shown = entry.reset === undefined;
            if (shown) for (const warning of rendered.warnings) logger.warn(warning);
            const images = shown ? rendered.images : [];

            const imageDir = join(imageRoot, id);
            mkdirSync(imageDir, { recursive: true });
            for (const image of images) writeFileSync(join(imageDir, image.file), Buffer.from(image.base64, "base64"));

            const licenceText = entry.licence === undefined ? undefined : readFileSync(join(root, entry.dir, entry.licence), "utf8").trim();
            const data: Notebook = {
              id,
              subject: entry.subject,
              name: entry.name,
              status: entry.status,
              by: entry.by,
              started: entry.started,
              completed: entry.completed,
              reset: entry.reset,
              updated: entry.updated,
              description: entry.description,
              order: entry.order,
              subjectTitle: subject.title,
              subjectDescription: subject.description,
              subjectOrder,
              title: rendered.title,
              titleHtml: rendered.titleHtml,
              summary: shown ? rendered.summary : "",
              file: entry.file,
              cells: shown ? rendered.cells : [],
              images: images.map((image) => image.file),
              imageDir,
              source: entry.source,
              licenceText,
            };
            // JSON drops undefined values, which is what the store keeps.
            const stored = JSON.parse(JSON.stringify(data)) as Record<string, unknown>;
            store.set({ id, data: stored, digest: generateDigest(JSON.stringify(stored)) });
          }
        }
      }

      await loadAll();

      watcher?.add(root);
      const reload = (changed: string) => {
        if (!changed.startsWith(root)) return;
        loadAll().catch((error: unknown) => logger.error(String(error)));
      };
      watcher?.on("change", reload);
      watcher?.on("add", reload);
      watcher?.on("unlink", reload);
    },
  };
}
