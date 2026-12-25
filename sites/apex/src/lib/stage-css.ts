// The stage's positions as a stylesheet (served as /stage-boards.css): the page is checked to carry no style attribute, so where every
// board stands is written here, from the same tables the mover uses (lib/stage.ts). Units: calc(var(--su) * n).
import { BODY_W, CLOUDS, COAST, EYES, FAR_SHIPS, FAR_SHIP_Y, GULL_PIN, GULL_Y, LAMPS, PARTS, PLANES, PORT, RING, ROWS, ROW_LEFT, ROW_PITCH, ROW_W, HANG, SET_H, TAB, TILE_PITCH } from "./stage.ts";

type Man = Record<string, { w: number; h: number; bottom?: string }>;
const U = (n: number) => `calc(var(--su) * ${+n.toFixed(3)})`;

export function stageCss(man: Man, urls: { tab: string; ply: string; cream: string }): string {
  const h = (art: string, w: number) => (w * man[art]!.h) / man[art]!.w;
  const out: string[] = [`.scene{--tab:url(${urls.tab});--ply:url(${urls.ply});--cream:url(${urls.cream})}`];
  for (const p of [...PARTS, EYES]) {
    const ph = h(p.art, p.w);
    out.push(`#b-${p.id}{left:${U(p.at[0])};bottom:${U(p.at[1])};z-index:${p.z}}#b-${p.id}>.pi{width:${U(p.w)};left:${U(-p.pin[0] * p.w)};top:${U(-p.pin[1] * ph)}}`);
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
  out.push(`.rw{width:${U(ROW_W)}}.rw.c0{left:${U(ROW_LEFT - ROW_PITCH)}}.rw.c1{left:${U(ROW_LEFT)}}.rw.c2{left:${U(ROW_LEFT + ROW_PITCH)}}.rw.fl{transform:scaleX(-1)}`);
  out.push(`.fill{height:100%}`);
  out.push(`#coast{z-index:${COAST.z};left:${U(COAST.x)};bottom:${U(COAST.y)};width:${U(COAST.w)}${COAST.mirror ? ";transform:scaleX(-1)" : ""}}`);
  FAR_SHIPS.forEach((f, i) => out.push(`.far-ship.f${i}{z-index:9;left:${U(f.x)};bottom:${U(FAR_SHIP_Y)};width:${U(f.w)}${f.flip ? ";transform:scaleX(-1)" : ""}}`));
  // the hung boards: each in its own plane (a fixed order), with its wire and ring as its own children at the same depth
  out.push(`#sun{z-index:${PLANES.sun};width:${U(BODY_W.sun)}}#moon{z-index:${PLANES.moon};width:${U(BODY_W.moon)}}#gull{z-index:${PLANES.gull};width:${U(BODY_W.gull)};top:${U(SET_H - GULL_Y)}}`);
  CLOUDS.forEach((c, i) => out.push(`#cloud${i}{z-index:${PLANES[`cloud${i}` as "cloud0"]};left:${U(c.x)};top:${U(SET_H - c.y)};width:${U(c.w)}}`));
  const ringH = (RING.w * man["ring"]!.h) / man["ring"]!.w;
  const pin = (id: string, p: readonly [number, number]) => `#${id}>.rig{left:${+(p[0] * 100).toFixed(2)}%;top:${+(p[1] * 100).toFixed(2)}%}`;
  out.push(pin("sun", HANG.sun), pin("moon", HANG.moon), pin("gull", GULL_PIN), ...CLOUDS.map((c, i) => pin(`cloud${i}`, c.pin)));
  out.push(`.rig .ring{width:${U(RING.w)};left:${U(-RING.w / 2)};bottom:${U(-RING.sink * ringH)}}.rig .wire{height:${U(SET_H + 20)};bottom:${U(ringH * (1 - RING.hole[1] - RING.sink))}}`);
  // the curtains stand at the set's edge (the window's, on a window narrower than the set); outside them the house is dark
  const edge = `max(${U(TAB.left)},calc(50% - var(--su) * ${50 - TAB.left}))`;
  out.push(`.tab{width:${U(TAB.w)};height:${U(TAB.h)};top:${U(TAB.top)}}.tab.l{left:${edge}}.tab.r{right:${edge}}.wing{width:max(0px,calc(50% - var(--su) * ${50 - TAB.left}))}`);
  [-2, -1, 0, 1, 2].forEach((k, j) => LAMPS.forEach((x, i) => out.push(`.glow i:nth-child(${j * LAMPS.length + i + 1}){left:${U(x + k * 100)}}`)));
  [-3, -2, -1, 0, 1, 2, 3].forEach((k, i) => out.push(`.tiles img:nth-child(${i + 1}){left:${U(k * TILE_PITCH)}}`));
  return out.join("\n") + "\n";
}
