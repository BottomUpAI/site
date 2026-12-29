import manifest from "../stage/art/manifest.json";
import { stageCss } from "./stage-css.ts";

const ART = import.meta.glob("../stage/art/*.webp", { eager: true, query: "?url", import: "default" }) as Record<string, string>;
const url = (n: string) => ART[`../stage/art/${n}-s.webp`]!;

export const sheet = () => stageCss(manifest, { tab: url("tab"), drape: url("drape"), drawn: [1, 2, 3, 4].map((k) => url(`drape-${k}`)), ply: url("plywood"), cream: url("cream-board") });
