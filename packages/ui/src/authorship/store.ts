// The agent store: one Markdown file per piece of agent-written text, sharded
// by the first two characters of its id so no directory grows large.
// Layout: <dir>/<id[0]>/<id[1]>/<id>.md, with YAML front matter and a body.
// Keep this file to erasable TypeScript: plain Node scripts import it directly.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { parse } from "yaml";

export type StoreEntry = {
  id: string;
  by: string;
  model?: string;
  source?: string;
  made?: string;
  body: string;
  file: string;
};

export class StoreError extends Error {}

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

/** Where an entry with this id lives inside the store directory. */
export const storePath = (dir: string, id: string): string => join(dir, id.charAt(0), id.charAt(1), `${id}.md`);

const text = (value: unknown): string | undefined => {
  if (value === undefined || value === null) return undefined;
  // YAML turns an unquoted date into a Date; keep it as the day it was written.
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value);
};

const parseEntry = (dir: string, file: string): StoreEntry => {
  const match = FRONT_MATTER.exec(readFileSync(file, "utf8"));
  if (!match) throw new StoreError(`${file}: missing YAML front matter`);
  let data: unknown;
  try {
    data = parse(match[1] ?? "");
  } catch (error) {
    throw new StoreError(`${file}: bad front matter: ${(error as Error).message}`);
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) throw new StoreError(`${file}: front matter must be a mapping`);
  const fields = data as Record<string, unknown>;
  const id = text(fields.id);
  if (!id || !ID.test(id)) throw new StoreError(`${file}: id must be a lowercase UUID`);
  const by = text(fields.by)?.trim();
  if (!by) throw new StoreError(`${file}: missing "by"`);
  if (resolve(file) !== resolve(storePath(dir, id))) {
    throw new StoreError(`${file}: the file must be at ${id.charAt(0)}/${id.charAt(1)}/${id}.md to match its id`);
  }
  const entry: StoreEntry = { id, by, body: (match[2] ?? "").trim(), file };
  const model = text(fields.model);
  const source = text(fields.source);
  const made = text(fields.made);
  if (model) entry.model = model;
  if (source) entry.source = source;
  if (made) entry.made = made;
  return entry;
};

/** Loads every entry under dir, keyed by id. A missing directory is an empty store. */
export const loadStore = (dir: string): Map<string, StoreEntry> => {
  const entries = new Map<string, StoreEntry>();
  if (!existsSync(dir)) return entries;
  const walk = (current: string) => {
    for (const item of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, item.name);
      if (item.isDirectory()) walk(path);
      else if (item.name.endsWith(".md")) {
        const entry = parseEntry(dir, path);
        // Defensive: the path check in parseEntry already makes ids unique.
        if (entries.has(entry.id)) throw new StoreError(`${path}: duplicate id ${entry.id}`);
        entries.set(entry.id, entry);
      }
    }
  };
  walk(dir);
  return entries;
};
