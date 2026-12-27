// Types for wikilinks.mjs, for the sites and the TypeScript tests that import it.
export type Site = "wiki" | "blog" | "apex";
export interface WikiPage { site: "wiki" | "blog"; file: string; names: string[]; title: string; draft: boolean; path: string }
export type LinkPart = { text: string } | { target: string; heading: string | undefined; shown: string; raw: string };
export function readPages(dirs: { wiki?: string | undefined; blog?: string | undefined }): WikiPage[];
export function findPage(target: string, pages: WikiPage[], site: Site): WikiPage | undefined;
export function splitLinks(text: string): LinkPart[];
export function missing(file: string, raw: string): string;
export function problemsIn(file: string, source: string, pages: WikiPage[], site: Site): string[];
export function plainLinks(markdown: string, pages: WikiPage[], site: Site): string;
export function remarkWikiLinks(options: { site: Site; wiki: string; blog: string; lenient?: boolean | undefined }): () => (tree: any, file: any) => void;
export const RETIRED: string[];
export function apostrophes(node: any): void;
