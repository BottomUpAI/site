// Types for journals.mjs.
export const TYPE: string;
export interface Entry { handle: string; rkey: string; title: string; body: string; /** UTC, as filed */ at: string; /** New York day, YYYY-MM-DD */ day: string; tags: string[]; kind: string; links: string[] }
export function nyDay(iso: string): string;
export function readEntry(text: string, handle: string, rkey: string): Entry;
export function readCleared(dir: string): Set<string>;
export function readRoster(dir: string): string[];
export function loadJournals(dir: string): { roster: string[]; entries: Entry[] };
export function syncJournals(from: string, to: string, write?: boolean): { added: string[]; removed: string[]; same: number; waiting: number };
