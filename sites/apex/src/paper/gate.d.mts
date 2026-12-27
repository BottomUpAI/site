import type { Edition } from "./render";
export interface Entry { date: string; ed: Edition; pressed: boolean }
export const PORTRAIT: string;
export const PORTRAIT_ALT: string;
export const FORMS: string[];
export const SLOTS: string[];
export function isUrl(u: unknown): boolean;
export function realDate(d: unknown): boolean;
export function paperDir(): string;
export function problems(ed: unknown, stem: string, cutNames: string[]): string[];
export function cutNames(dir?: string): string[];
export function survey(dir?: string): Entry[];
/** The pressed editions, newest first. */
export function editions(dir?: string): Entry[];
export function paperOpen(dir?: string): boolean;
