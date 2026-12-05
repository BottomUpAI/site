/** One link in a site's navigation. `href` is a path on the same site
 *  ("/about/") or a full address on another ("https://blog.bottomuplabs.ai/"). */
export type NavItem = { label: string; href: string };

/** Whether a navigation item is where the reader is: "page" for the page
 *  itself, "true" for a page beneath it, undefined otherwise. A link to another
 *  site is never current. */
export function currentState(href: string, pathname: string): "page" | "true" | undefined {
  if (!href.startsWith("/")) return undefined;
  if (pathname === href) return "page";
  return pathname.startsWith(href) ? "true" : undefined;
}
