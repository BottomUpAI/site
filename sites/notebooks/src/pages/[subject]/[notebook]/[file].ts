// Serves each notebook's images (its outputs and those its Markdown cells
// show) as files next to its page (/<subject>/<notebook>/<hash>.<ext>), so
// the page's HTML stays small.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { APIRoute, GetStaticPaths } from "astro";
import { allNotebooks } from "../../../lib/content.ts";

export const getStaticPaths = (async () =>
  (await allNotebooks()).flatMap((notebook) =>
    notebook.images.map((file) => ({
      params: { subject: notebook.subject, notebook: notebook.name, file },
      props: { path: join(notebook.imageDir, file) },
    })),
  )) satisfies GetStaticPaths;

const TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
};

export const GET: APIRoute<{ path: string }> = ({ params, props }) => {
  const type = TYPES[String(params["file"]).split(".").pop()!];
  if (type === undefined) throw new Error(`no content type for ${params["file"]}`);
  return new Response(readFileSync(props.path), { headers: { "content-type": type } });
};
