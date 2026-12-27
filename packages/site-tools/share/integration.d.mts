import type { AstroIntegration } from "astro";
export function shareSite(dir: string, origin: string): Promise<{ pages: number; pictures: number; bytes: number }>;
export function nameOf(html: string): string;
export function shareTags(p: { url: string; alt: string; type?: string }): string;
export function shareCards(): AstroIntegration;
