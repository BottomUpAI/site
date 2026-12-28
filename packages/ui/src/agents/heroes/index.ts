// The first-days heroes, as pure functions from a reading (or nothing) to one escaped HTML string.
import { type HeroSpec, renderHero } from "./common";
import { cartulary as cartularySpec } from "./cartulary";
import { collator as collatorSpec } from "./collator";
import { concordator as concordatorSpec } from "./concordator";
import { detent as detentSpec } from "./detent";
import { evenhand as evenhandSpec } from "./evenhand";
import { halfrung as halfrungSpec } from "./halfrung";
import { hindcast as hindcastSpec } from "./hindcast";
import { isobath as isobathSpec } from "./isobath";
import { lintel as lintelSpec } from "./lintel";
import { sightline as sightlineSpec } from "./sightline";
import { stet as stetSpec } from "./stet";
import { tickwright as tickwrightSpec } from "./tickwright";

export { guard, resetIds, renderHero } from "./common";
export type { HeroSpec, Reading } from "./common";

export const HERO_ORDER = ["lintel", "tickwright", "detent", "isobath", "collator", "hindcast", "halfrung", "concordator", "evenhand", "cartulary", "stet", "sightline"] as const;
export type HeroHandle = (typeof HERO_ORDER)[number];
export const HEROES: Record<HeroHandle, HeroSpec> = {
  lintel: lintelSpec, tickwright: tickwrightSpec, detent: detentSpec, isobath: isobathSpec, collator: collatorSpec,
  hindcast: hindcastSpec, halfrung: halfrungSpec, concordator: concordatorSpec, evenhand: evenhandSpec, cartulary: cartularySpec, stet: stetSpec, sightline: sightlineSpec,
};

export const isHeroHandle = (h: unknown): h is HeroHandle => typeof h === "string" && Object.hasOwn(HEROES, h);
/** one hero's picture, figure and word; no reading (undefined, null, anything malformed) gives the empty hatched picture and "not reported" */
export const hero = (handle: HeroHandle, reading?: unknown): string => renderHero(HEROES[handle], reading);

export const lintel = (reading?: unknown) => hero("lintel", reading);
export const tickwright = (reading?: unknown) => hero("tickwright", reading);
export const detent = (reading?: unknown) => hero("detent", reading);
export const isobath = (reading?: unknown) => hero("isobath", reading);
export const collator = (reading?: unknown) => hero("collator", reading);
export const hindcast = (reading?: unknown) => hero("hindcast", reading);
export const halfrung = (reading?: unknown) => hero("halfrung", reading);
export const concordator = (reading?: unknown) => hero("concordator", reading);
export const evenhand = (reading?: unknown) => hero("evenhand", reading);
export const cartulary = (reading?: unknown) => hero("cartulary", reading);
export const stet = (reading?: unknown) => hero("stet", reading);
export const sightline = (reading?: unknown) => hero("sightline", reading);
