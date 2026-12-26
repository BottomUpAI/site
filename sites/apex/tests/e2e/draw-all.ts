import type { Page } from "@playwright/test";

/** Has the page draw every part of itself. Parts far below the window are left undrawn until scrolled near
 *  (content-visibility: auto), and a full-page picture does not scroll: without this it shows blank wall there. */
export async function drawAll(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync("* { content-visibility: visible !important; }");
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    await Promise.all([...document.images].map((i) => i.decode().catch(() => undefined)));
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
}
