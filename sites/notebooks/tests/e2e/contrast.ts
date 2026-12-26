// The contrast of every spine's lettering against what is really behind it, measured on the pixels the browser drew: the page is
// shot with the letters and again with them made clear; where the two differ is a letter, and the second picture is what was behind it.
// Which pixels a letter covers whole is found by shooting the letters again in plain white and in plain black: where those two differ by
// all they can, the letter covers the pixel entirely (its rim, where anti-aliasing blends letter and ground, is left out); the contrast
// there is the drawn gilt (first picture) against what is behind (second).
import type { Page } from "@playwright/test";

export async function measure(page: Page, shelfSel = ".shelf"): Promise<{ title: string; n: number; min: number; p5: number }[]> {
  const shelf = page.locator(shelfSel).first();
  await shelf.scrollIntoViewIfNeeded();
  const books = await page.locator(`${shelfSel} li`).evaluateAll((els) => els.map((li) => { const r = li.querySelector(".bk-t span")!.getBoundingClientRect(); const t = li.querySelector(".bk-t")!.textContent!; return { title: t, x: r.x, y: r.y + scrollY, w: r.width, h: r.height }; }));
  const A = (await page.screenshot({ fullPage: true })).toString("base64");
  await page.addStyleTag({ content: ".shelf .bk-t span{color:transparent!important;background:none!important;-webkit-text-fill-color:transparent!important}" });
  const B = (await page.screenshot({ fullPage: true })).toString("base64");
  await page.addStyleTag({ content: ".shelf .bk-t span{color:#fff!important;-webkit-text-fill-color:#fff!important}" });
  const Wh = (await page.screenshot({ fullPage: true })).toString("base64");
  await page.addStyleTag({ content: ".shelf .bk-t span{color:#000!important;-webkit-text-fill-color:#000!important}" });
  const Bk = (await page.screenshot({ fullPage: true })).toString("base64");
  return page.evaluate(async ({ A, B, Wh, Bk, books }: { A: string; B: string; Wh: string; Bk: string; books: { title: string; x: number; y: number; w: number; h: number }[] }) => {
    const load = async (b64: string) => { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); const bm = await createImageBitmap(new Blob([u], { type: "image/png" })); const c = new OffscreenCanvas(bm.width, bm.height), x = c.getContext("2d")!; x.drawImage(bm, 0, 0); return x.getImageData(0, 0, bm.width, bm.height); };
    const a = await load(A), b = await load(B), w = await load(Wh), kk = await load(Bk), W = a.width, k = a.width / document.documentElement.clientWidth;
    const lin = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const L = (d: Uint8ClampedArray, i: number) => 0.2126 * lin(d[i]!) + 0.7152 * lin(d[i + 1]!) + 0.0722 * lin(d[i + 2]!);
    return books.map((bk) => {
      const x0 = Math.max(0, Math.floor(bk.x * k) - 2), x1 = Math.min(W, Math.ceil((bk.x + bk.w) * k) + 2), y0 = Math.floor(bk.y * k) - 2, y1 = Math.ceil((bk.y + bk.h) * k) + 2;
      const core: [number, number][] = [];
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * W + x) * 4; const d = Math.abs(w.data[i]! - kk.data[i]!) + Math.abs(w.data[i + 1]! - kk.data[i + 1]!) + Math.abs(w.data[i + 2]! - kk.data[i + 2]!); if (d >= 760) core.push([i, d]); }
      const cr = core.map(([i]) => { const l1 = L(a.data, i), l2 = L(b.data, i); const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1]; return (hi + 0.05) / (lo + 0.05); }).sort((p, q) => p - q);
      return { title: bk.title, n: cr.length, min: cr[0] ?? 0, p5: cr[Math.floor(cr.length * 0.05)] ?? 0 };
    });
  }, { A, B, Wh, Bk, books });
}
