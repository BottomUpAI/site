// Types for serve.mjs, for the TypeScript tests that import it.
export const PRODUCTION_CSP: string;
export const SECURITY_HEADERS: Record<string, string>;
/** The headers one browser is served: WebKit, over plain http, without upgrade-insecure-requests. */
export function headersFor(userAgent?: string): Record<string, string>;
/** The file under ./dist a request path is served from, or null if the path
 *  climbs out of it. */
export function resolve(pathname: string): string | null;
