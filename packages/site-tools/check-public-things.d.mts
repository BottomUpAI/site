import type { Thing } from "./public-things.mjs";

export type Address = { key: string; host: string; file?: string; own: boolean };
export function links(html: string): string[];
export function normalise(href: string, base: string, sites: Map<string, string>): Address | undefined;
export function reach(
  start: string,
  sites: Map<string, string>,
): { start: Address | undefined; parent: Map<string, string | null>; pages: Set<string> };
export function checkOffline(
  things: Thing[],
  sites: Map<string, string>,
  options?: { start?: string; today?: string; expired?: "fail" | "warn" },
): { failures: string[]; notes: string[]; reached: number; held: number; paths: string[] };
type Outcome = { id: string; url: string; outcome: string };
export function checkLive(
  things: Thing[],
  options?: {
    fetch?: (url: string, init?: Record<string, unknown>) => Promise<{ status: number; headers?: { get(name: string): string | null }; body?: { cancel(): unknown } | null }>;
    sleep?: (ms: number) => Promise<void>;
    concurrency?: number;
  },
): Promise<{ dead: Outcome[]; heldDead: Outcome[]; alive: number }>;

export function holdProblems(thing: Thing, today: string, options?: { expired?: boolean }): string[];
