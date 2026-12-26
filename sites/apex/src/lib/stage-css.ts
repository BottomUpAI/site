// The stage's positions as a stylesheet (served as /stage-boards.css): the page is checked to carry no style attribute, so where every
// board stands is written here, from the same tables the mover uses (lib/stage.ts). Units: calc(var(--su) * n).
import { lightVars } from "./depth-light.ts";
import { BODY_W, CLOUDS, COAST, cloudShare, EYES, FAR_SHIPS, FAR_SHIP_Y, GULL_PIN, GULL_Y, LAMPS, PARTS, PLANES, PORT, RING, ROWS, SIGN, ROW_COPIES, ROW_LEFT, ROW_PITCH, ROW_W, HANG, type Anchor, SET_H, TAB, TILE_PITCH } from "./stage.ts";

type Man = Record<string, { w: number; h: number; bottom?: string }>;
const U = (n: number) => `calc(var(--su) * ${+n.toFixed(3)})`;
/** x (u on a stage 100 u wide) kept from the left edge, the middle or the right edge of the opening (the board's box is the opening: 100% is its width). */
const X = (x: number, ax: Anchor = "c") => (ax === "l" ? U(x) : ax === "c" ? `calc(50% + var(--su) * ${+(x - 50).toFixed(3)})` : `calc(100% - var(--su) * ${+(100 - x).toFixed(3)})`);

export function stageCss(man: Man, urls: { tab: string; ply: string; cream: string }): string {
  const h = (art: string, w: number) => (w * man[art]!.h) / man[art]!.w;
  // (the light's first values are the afternoon's; the clock writes the hour's, scripts/stage.ts)
  const out: string[] = [`.scene{--tab:url(${urls.tab});--ply:url(${urls.ply});--cream:url(${urls.cream});${Object.entries(lightVars(20, false)).map(([k, v]) => `${k}:${v}`).join(";")}}`];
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
  // the battens: each wave row carries its own, as its ::after (so it is drawn with the row, in the same layer, and moves with it: no more layers to paint over the moving sea). It lights its row: a band from a little over the row's crest down to a little under the next row's crest, fading out at both ends (so no edge shows across the sky, and the row in front is lit by its own batten and not by the one behind)
  out.push(`.bt.k{z-index:1;inset:0;background:var(--l-dome)}`);
  out.push(`.bt.s{z-index:9;inset:0;background:linear-gradient(to top,var(--l-sky) ${U(52)},transparent ${U(112)})}`);
  out.push(`.row::after{content:"";position:absolute;left:-20em;right:-20em;top:-1em;font-size:var(--su);pointer-events:none}`); // em is a u here
  ROWS.forEach((r, i) => {
    const lo = i < ROWS.length - 1 ? Math.max(0, ROWS[i + 1]!.top - 7) : 0;
    const base = `var(--l${i})`;
    out.push(`#r-${r.id}::after{height:${r.top + 1 - lo}em;background:linear-gradient(to top,${lo ? `transparent,${base} 6em` : base},${base} ${Math.max(6, r.top - 6.5 - lo)}em,${i <= 4 ? `var(--c${i})` : base} ${r.top - 1 - lo}em,transparent ${r.top + 1 - lo}em)}`);
  });
  out.push(`.bt{left:0;right:0;pointer-events:none}`);
  const sh2 = h(ship.art, ship.w);
  out.push(`#b-ship::before{content:"";position:absolute;left:${U(-ship.pin[0] * ship.w - 5)};top:${U(-ship.pin[1] * sh2 - 4)};width:${U(ship.w + 10)};height:${U(sh2 + 8)};background:radial-gradient(closest-side,var(--halo),transparent)}`);
  out.push(`#coast{z-index:${COAST.z};left:${U(COAST.x)};bottom:${U(COAST.y)};width:${U(COAST.w)}${COAST.mirror ? ";transform:scaleX(-1)" : ""}}`);
  FAR_SHIPS.forEach((f, i) => out.push(`.far-ship.f${i}{z-index:9;left:calc(${f.x * 100}% - var(--su) * ${f.w / 2});bottom:${U(FAR_SHIP_Y)};width:${U(f.w)}${f.flip ? ";transform:scaleX(-1)" : ""}}`));
  // the hung boards: each in its own plane (a fixed order), with its wire and ring as its own children at the same depth
  out.push(`#sun{z-index:${PLANES.sun};width:${U(BODY_W.sun)}}#moon{z-index:${PLANES.moon};width:${U(BODY_W.moon)}}#gull{z-index:${PLANES.gull};width:${U(BODY_W.gull)};top:${U(SET_H - GULL_Y)}}`);
  CLOUDS.forEach((c, i) => out.push(`#cloud${i}{z-index:${PLANES[`cloud${i}` as "cloud0"]};left:calc((100% - var(--su) * ${c.w}) * ${+cloudShare(c).toFixed(4)});top:${U(SET_H - c.y)};width:${U(c.w)}}`));
  const ringH = (RING.w * man["ring"]!.h) / man["ring"]!.w;
  const pin = (id: string, p: readonly [number, number]) => `#${id}>.rig{left:${+(p[0] * 100).toFixed(2)}%;top:${+(p[1] * 100).toFixed(2)}%}`;
  out.push(pin("sun", HANG.sun), pin("moon", HANG.moon), pin("gull", GULL_PIN), ...CLOUDS.map((c, i) => pin(`cloud${i}`, c.pin)));
  out.push(`.rig .ring{width:${U(RING.w)};left:${U(-RING.w / 2)};bottom:${U(-RING.sink * ringH)}}.rig .wire{height:${U(SET_H + 20)};bottom:${U(ringH * (1 - RING.hole[1] - RING.sink))}}`);
  // the curtains stand at the set's edge (the window's, on a window narrower than the set); outside them the house is dark
  const edge = `calc(50% - var(--op) / 2 + var(--su) * ${TAB.left})`;
  out.push(`.tab{width:${U(TAB.w)};height:${U(TAB.h)};top:${U(TAB.top)}}.tab.l{left:${edge}}.tab.r{right:${edge}}.wing{width:calc(50% - var(--op) / 2)}`);
  // the sign hangs from the stage's top edge (behind the valance): the box is the whole hang, wires and picture, so it swings about the wires' tops
  const signH = (SIGN.w * man[SIGN.art]!.h) / man[SIGN.art]!.w;
  out.push(`.sign{z-index:${SIGN.z};left:50%;top:0;width:${U(SIGN.w)};margin-left:${U(-SIGN.w / 2)};height:${U(SIGN.top + signH)}}.sign>img{top:${U(SIGN.top)}}`);
  SIGN.ring.forEach((r, i) => out.push(`.sign .wire.${i ? "r" : "l"}{left:calc(${+(r[0] * 100).toFixed(2)}% - 0.5px);height:${U(SIGN.top + r[1] * signH)}}`));
  [-2, -1, 0, 1, 2].forEach((k, j) => LAMPS.forEach((x, i) => out.push(`.glow i:nth-child(${j * LAMPS.length + i + 1}){left:${U(x + k * TILE_PITCH)}}`)));
  [-3, -2, -1, 0, 1, 2, 3].forEach((k, i) => out.push(`.tiles img:nth-child(${i + 1}){left:${U(k * TILE_PITCH)}}`));
  return out.join("\n") + "\n";
}
