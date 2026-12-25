export const WIDTHS: number[];
export const EXCEPTIONS: { sel: string; skip: "all" | "right" | "rows" | "inset"; bleed?: boolean; why: string }[];
export function snapshot(exceptions: typeof EXCEPTIONS): unknown;
export function faults(snapshot: any): string[];
