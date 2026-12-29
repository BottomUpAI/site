// The stage's positions as a stylesheet (served as /stage-boards.css): the page is checked to carry no style attribute, so where every
// board stands is written here, from the same tables the mover uses (lib/stage.ts). Units: calc(var(--su) * n).
import { BODY_W, CLOUDS, COAST, cloudShare, EYES, FAR_SHIPS, FAR_SHIP_Y, GULL_PIN, GULL_Y, LAMPS, PARTS, PLANES, PORT, RING, ROWS, SIGN, ROW_COPIES, ROW_LEFT, ROW_PITCH, ROW_W, HANG, type Anchor, SET_H, TAB, TILE_PITCH } from "./stage.ts";

type Man = Record<string, { w: number; h: number; bottom?: string }>;
const U = (n: number) => `calc(var(--su) * ${+n.toFixed(3)})`;
/** x (u on a stage 100 u wide) kept from the left edge, the middle or the right edge of the opening (the board's box is the opening: 100% is its width). */
const X = (x: number, ax: Anchor = "c") => (ax === "l" ? U(x) : ax === "c" ? `calc(50% + var(--su) * ${+(x - 50).toFixed(3)})` : `calc(100% - var(--su) * ${+(100 - x).toFixed(3)})`);

/** The curtain's painted frames, closed to bunched: `at` when (a share of the drawing's time) it takes over, `lead` how far from the wall its leading edge then is (a share of the drawn half), `reach` where that edge is at the top of the picture (a share of its width). */
export const DRAWN = [
  { at: 0, lead: 1, reach: 1 },
  { at: 0.2, lead: 0.84, reach: 0.98 },
  { at: 0.42, lead: 0.56, reach: 0.823 },
  { at: 0.62, lead: 0.34, reach: 0.835 },
  { at: 0.8, lead: 0.2, reach: 1 },
] as const;

export function stageCss(man: Man, urls: { tab: string; drape: string; drawn: string[]; ply: string; cream: string }): string {
  const h = (art: string, w: number) => (w * man[art]!.h) / man[art]!.w;
  const out: string[] = [`.scene{--tab:url(${urls.tab});--drape:url(${urls.drape});${urls.drawn.map((u, i) => `--drape${i + 1}:url(${u});`).join("")}--ply:url(${urls.ply});--cream:url(${urls.cream})}`];
  for (const p of [...PARTS, EYES]) {
    const ph = h(p.art, p.w);
    out.push(`#b-${p.id}{left:${X(p.at[0], p.ax)};bottom:${U(p.at[1])};z-index:${p.z}}#b-${p.id}>.pi{width:${U(p.w)};left:${U(-p.pin[0] * p.w)};top:${U(-p.pin[1] * ph)}}`);
  }
  const ship = PARTS.find((p) => p.id === "ship")!;
  const sh = h(ship.art, ship.w);
  const d = PORT.d * ship.w;
  out.push(`.port{top:${U((PORT.y - ship.pin[1]) * sh - d / 2)};width:${U(d)};height:${U(d)}}`);
  for (let i = 0; i < PORT.n; i++) out.push(`.port.n${i}{left:${U((PORT.x0 + ((PORT.x1 - PORT.x0) * i) / (PORT.n - 1) - ship.pin[0]) * ship.w - d / 2)}}`);
  for (const r of ROWS) {
    const rh = ROW_W * (man[r.art]!.h / man[r.art]!.w);
    out.push(`#r-${r.id}{z-index:${r.z};height:${U(r.top)}}#r-${r.id} .fill{top:${U(rh - 0.4)};background:${man[r.art]!.bottom ?? "#4a463d"}}`);
  }
  out.push(`.rw{width:${U(ROW_W)}}${Array.from({ length: ROW_COPIES }, (_, k) => `.rw.c${k}{left:${U(ROW_LEFT + (k - 1) * ROW_PITCH)}}`).join("")}.rw.fl{transform:scaleX(-1)}`);
  // on a wide opening each row's boards are slid by its own amount, so the mirror seams of the rows do not line up
  out.push(`@container (min-width: 641px){${ROWS.map((r) => `#r-${r.id} .strip{left:${U(-r.off)}}`).join("")}}`);
  out.push(`.fill{height:100%}`);
  // each wave row is lit by its own colour matrix (lib/depth-light.ts; the filters are in HomeStage.astro)
  // (on the row's body, a child that stays still: the row itself is restyled every frame by the script, and a filter reference re-resolved each time costs style time; it also keeps the footlights' lit copy beside it from being lit twice)
  out.push(ROWS.map((r) => `#r-${r.id}>.body{filter:url(#lf-${r.id})}`).join(""));
  out.push(`#coast{z-index:${COAST.z};left:${U(COAST.x)};bottom:${U(COAST.y)};width:${U(COAST.w)}${COAST.mirror ? ";transform:scaleX(-1)" : ""}}`);
  FAR_SHIPS.forEach((f, i) => out.push(`.far-ship.f${i}{z-index:9;left:calc(${f.x * 100}% - var(--su) * ${f.w / 2});bottom:${U(FAR_SHIP_Y)};width:${U(f.w)}${f.flip ? ";transform:scaleX(-1)" : ""}}`));
  out.push(`.pass{z-index:8;left:0;bottom:0}`);
  // the hung boards: each in its own plane (a fixed order), with its wire and ring as its own children at the same depth
  out.push(`#sun{z-index:${PLANES.sun};width:${U(BODY_W.sun)}}#moon{z-index:${PLANES.moon};width:${U(BODY_W.moon)}}#gull{z-index:${PLANES.gull};width:${U(BODY_W.gull)};top:${U(SET_H - GULL_Y)}}`);
  CLOUDS.forEach((c, i) => out.push(`#cloud${i}{z-index:${PLANES[`cloud${i}` as "cloud0"]};left:calc((100% - var(--su) * ${c.w}) * ${+cloudShare(c).toFixed(4)});top:${U(SET_H - c.y)};width:${U(c.w)}}`));
  const ringH = (RING.w * man["ring"]!.h) / man["ring"]!.w;
  const pin = (id: string, p: readonly [number, number]) => `#${id}>.rig{left:${+(p[0] * 100).toFixed(2)}%;top:${+(p[1] * 100).toFixed(2)}%}`;
  out.push(pin("sun", HANG.sun), pin("moon", HANG.moon), pin("gull", GULL_PIN), ...CLOUDS.map((c, i) => pin(`cloud${i}`, c.pin)));
  out.push(`.rig .ring{width:${U(RING.w)};left:${U(-RING.w / 2)};bottom:${U(-RING.sink * ringH)}}.rig .wire{height:${U(SET_H + 20)};bottom:${U(ringH * (1 - RING.hole[1] - RING.sink))}}`);
  // the curtains stand at the set's edge (the window's, on a window narrower than the set); outside them the house is dark
  const edge = `calc(50% - var(--op) / 2 + var(--su) * ${TAB.left})`;
  // the drawn curtains (.drape): each half of the opening, from its wall to a hand past the middle, as tall as the tab curtains
  out.push(`.tab{width:${U(TAB.w)};height:${U(TAB.h)};top:${U(TAB.top)}}.tab.l{left:${edge}}.tab.r{right:${edge}}
.drape{top:${U(TAB.top)};height:${U(TAB.h)};width:calc(var(--op) / 2 + var(--su) * 1.5)}.drape.l{left:calc(50% - var(--op) / 2 - var(--su))}.drape.r{right:calc(50% - var(--op) / 2 - var(--su))}.wing{width:calc(50% - var(--op) / 2)}`);
  // the curtain drawn open: painted frames of the one cloth, each bunched tighter. A frame stands from its lead (how far its top reaches from the wall, a share of the drawn half) to
  // the next one's, squeezed to the wall all the way, so the edge never jumps where one frame hands over to the next; the last goes off behind the tab curtain
  DRAWN.forEach((f, i) => {
    const next = DRAWN[i + 1], end = next ? next.lead / f.lead : 1, at = f.at * 100, to = next ? next.at * 100 : 100, name = `drawn-${i}`;
    out.push(`.drape>i:nth-child(${i + 1}){width:${+((f.lead / f.reach) * 100).toFixed(2)}%;z-index:${i};background-image:var(--drape${i || ""});animation-name:${name}}`);
    const on = i ? `0%,${at}%{opacity:0;transform:none}${at + 0.01}%{opacity:1;transform:none}` : `0%{opacity:1;transform:none}`;
    out.push(`@keyframes ${name}{${on}${to}%{opacity:${next ? 1 : 0};transform:${next ? `scaleX(${+end.toFixed(3)})` : "translateX(-105%)"}}${next ? `${to + 0.01}%,100%{opacity:0;transform:scaleX(${+end.toFixed(3)})}` : ""}}`);
  });
  // the sign hangs from the stage's top edge (behind the valance): the box is the whole hang, wires and picture, so it swings about the wires' tops
  const signH = (SIGN.w * man[SIGN.art]!.h) / man[SIGN.art]!.w;
  out.push(`.sign{z-index:${SIGN.z};left:50%;top:0;width:${U(SIGN.w)};margin-left:${U(-SIGN.w / 2)};height:${U(SIGN.top + signH)}}.sign>img{top:${U(SIGN.top)}}`);
  SIGN.ring.forEach((r, i) => out.push(`.sign .wire.${i ? "r" : "l"}{left:calc(${+(r[0] * 100).toFixed(2)}% - 0.5px);height:${U(SIGN.top + r[1] * signH)}}`));
  [-1, 0, 1].forEach((k, j) => LAMPS.forEach((x, i) => out.push(`.glow i:nth-child(${j * LAMPS.length + i + 1}){left:${U(x + k * TILE_PITCH)}}`)));
  [-3, -2, -1, 0, 1, 2, 3].forEach((k, i) => out.push(`.tiles img:nth-child(${i + 1}){left:${U(k * TILE_PITCH)}}`));
  return out.join("\n") + "\n";
}
