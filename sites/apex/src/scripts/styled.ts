// Used by the opening alone (open-home.ts): shared with another entry it would be a file of its own, and one more thing to wait for.
/** When every stylesheet the page links is in (or has failed, or `ms` have passed). WebKit runs a module script while a stylesheet is still on its way:
 *  what it measured then would be the bare page, and an opening played then would be over before anything was drawn (filmed Dec 28, 2026). */
export function styled(doc: Document, ms = 10_000): Promise<void> {
  const late = [...doc.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].filter((l) => !l.sheet);
  if (late.length === 0) return Promise.resolve();
  const all = Promise.all(late.map((l) => new Promise<void>((done) => (l.addEventListener("load", () => done(), { once: true }), l.addEventListener("error", () => done(), { once: true })))));
  return Promise.race([all, new Promise((r) => setTimeout(r, ms))]).then(() => undefined);
}
