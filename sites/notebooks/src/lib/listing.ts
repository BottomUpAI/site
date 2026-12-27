// What the pages show about a notebook, and the orderings they show it in.
import type { Author, NotebookEntry } from "./catalog.ts";
import type { Cell } from "./notebook.ts";

/** A notebook as lists show it. */
export type Listed = Pick<NotebookEntry, "subject" | "name" | "status" | "by" | "started" | "updated" | "order"> & {
  completed?: string | undefined;
  /** The day it was blanked to be worked through again: it is in no list, and its page shows no cells. */
  reset?: string | undefined;
  description?: string | undefined;
  /** "<subject>/<name>": its URL is /<id>/. */
  id: string;
  subjectTitle: string;
  subjectDescription?: string | undefined;
  /** The subject's position on the site (most recently updated first). */
  subjectOrder: number;
  /** Plain text, and with its inline formatting. */
  title: string;
  titleHtml: string;
  /** Its first paragraph, for lists when there's no description. */
  summary: string;
};

/** A notebook as its own page shows it. */
export type Notebook = Listed & {
  /** The .ipynb, relative to the notebooks repo. */
  file: string;
  cells: Cell[];
  /** Its image files' names, and the directory the build keeps them in. */
  images: string[];
  imageDir: string;
  /** Third-party only. */
  source?: string | undefined;
  licenceText?: string | undefined;
};

export const BY_LABEL: Record<Author, string> = {
  nathan: "Nathan Douglas",
  "nathan-and-claude": "Nathan Douglas with Claude",
  claude: "Claude",
  "third-party": "Third-party",
};

/** Detent keeps the notebooks (the Citadel's repository); the byline above is who wrote each one, and is not changed. */
export const KEEPER = { name: "Detent", href: "https://bottomuplabs.ai/agents/detent/" };

export const STATUS_LABEL: Record<Listed["status"], string> = { "in-progress": "In progress", complete: "Complete" };

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/** At most 200 characters, cut at a word. */
export const fit = (s: string, max = 200) => (s.length > max ? `${s.slice(0, max - 1).replace(/\s+\S*$/, "")}…` : s);

/** A notebook page's description: its own (index.yaml), else its first paragraph, else a sentence made from its data. Never its title. */
export function describe(n: Listed): string {
  const own = (n.description ?? n.summary).replace(/\s+/g, " ").trim();
  if (own !== "" && plain(own) !== plain(n.title)) return fit(own);
  return fit(`${n.title}: a lesson notebook in ${n.subjectTitle}, ${n.status === "complete" ? "finished" : "in progress"}, shown as saved with its outputs.`);
}

/** A subject page's description: its own, else its notebooks in order. */
export function describeSubject(s: SubjectGroup<Listed>): string {
  if (s.description !== undefined && plain(s.description) !== plain(s.title)) return fit(s.description);
  const n = s.notebooks.length;
  return fit(`${n} ${n === 1 ? "lesson notebook" : "lesson notebooks"} on ${s.title}, in order: ${s.notebooks.map((b) => b.title).join("; ")}.`);
}

export const REPOSITORY = "https://github.com/BottomUpAI/notebooks";

export type SubjectGroup<T> = { id: string; title: string; description?: string | undefined; notebooks: T[] };

/** Notebooks grouped by subject: subjects in site order, notebooks in index order. */
export function subjects<T extends Listed>(notebooks: T[]): SubjectGroup<T>[] {
  const groups = new Map<string, SubjectGroup<T> & { order: number }>();
  for (const notebook of notebooks) {
    const group = groups.get(notebook.subject) ?? {
      id: notebook.subject,
      title: notebook.subjectTitle,
      description: notebook.subjectDescription,
      order: notebook.subjectOrder,
      notebooks: [],
    };
    group.notebooks.push(notebook);
    groups.set(notebook.subject, group);
  }
  return [...groups.values()]
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    .map(({ order: _, ...group }) => ({ ...group, notebooks: group.notebooks.sort((a, b) => a.order - b.order) }));
}

/** Complete notebooks, most recently completed first. Those completed on the
 *  same day keep their subject together and run backwards through its index,
 *  so a series reads 3, 2, 1 down the page like the dates do. */
export function recentlyCompleted<T extends Listed>(notebooks: T[], limit = 20): T[] {
  return notebooks
    .filter((notebook) => notebook.status === "complete")
    .sort(
      (a, b) =>
        (b.completed ?? "").localeCompare(a.completed ?? "") ||
        a.subjectOrder - b.subjectOrder ||
        a.subject.localeCompare(b.subject) ||
        b.order - a.order,
    )
    .slice(0, limit);
}

/** The notebooks before and after one, within its subject. */
export function neighbours<T extends Listed>(notebooks: T[], notebook: T): { previous: T | undefined; next: T | undefined } {
  const siblings = notebooks.filter((other) => other.subject === notebook.subject).sort((a, b) => a.order - b.order);
  const at = siblings.findIndex((other) => other.id === notebook.id);
  return { previous: siblings[at - 1], next: siblings[at + 1] };
}

/** The dates a notebook's page states: started; completed, when it is; and
 *  updated, when it has changed since. A reset notebook states only its reset. */
export function dateLine(notebook: Listed): { label: string; date: string }[] {
  if (notebook.reset !== undefined) return [{ label: "Reset", date: notebook.reset }];
  const line = [{ label: "Started", date: notebook.started }];
  if (notebook.completed !== undefined) line.push({ label: "Completed", date: notebook.completed });
  if (notebook.updated > (notebook.completed ?? notebook.started)) line.push({ label: "Updated", date: notebook.updated });
  return line;
}
