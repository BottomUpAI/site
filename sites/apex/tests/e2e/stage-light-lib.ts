// Shared by the stage's light tests: home opened at an hour of Dec 25 in New York, the stage held still.
import type { Page } from "@playwright/test";
import { serveLive, snapshots } from "./live-fixtures.ts";

export const HOURS = ["08:00", "12:00", "15:31", "16:20", "16:40", "17:00", "22:00"];

/** Home at `hhmm` New York time on Dec 25, 2026, the stage held still; `hide` (a selector list) is taken off the picture. */
export async function openAt(page: Page, base: string, width: number, hhmm: string, incident = false, hide = ".frame,.sign,.pause,.hang,.windows"): Promise<void> {
  const [hh, mm] = hhmm.split(":").map(Number) as [number, number];
  const now = new Date(Date.UTC(2026, 11, 25, hh + 5, mm));
  await page.clock.setFixedTime(now);
  await page.addInitScript(() => localStorage.setItem("stage-paused", "1"));
  await serveLive(page, now);
  const snap = { ...(snapshots(now)["incidents"] as Record<string, unknown>), open: incident ? 1 : 0, at: new Date(+now - 300000).toISOString() };
  await page.route("**/live/v1/incidents.json", (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify(snap) }));
  await page.setViewportSize({ width, height: 900 });
  await page.goto(base + "/", { waitUntil: "networkidle" });
  await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>("#stage img")].filter((i) => !i.hasAttribute("data-srcset") && i.src !== "").every((i) => i.complete));
  await page.waitForTimeout(incident ? 400 : 100);
  await page.addStyleTag({ content: `#stage *,#stage{transition:none!important;animation:none!important}${hide}{visibility:hidden!important}` });
  await page.waitForTimeout(100);
}
