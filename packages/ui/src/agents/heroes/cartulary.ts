// CARTULARY (the Historical Society): an open register on a desk. Each ruled line is an entry: solid when it has been
// read against its source and signed, a dashed outline when it has not. The lines fill the left page, then the right.
import { type HeroSpec, type Kit, type Reading, num, units } from "./common";

function draw(K: Kit, r: Reading) {
  const { n, lit } = units(r, 10, 14);
  const half = Math.ceil(n / 2), sp = 30, y0 = 214;
  let rows = "";
  for (let i = 0; i < n; i++) {
    const left = i < half, row = left ? i : i - half;
    const y = y0 + row * sp + (left ? 0 : -6), x = left ? 104 : 312, w = 150 - ((i * 37) % 5) * 9;
    // the last lines are the ones not yet signed
    rows += i < lit
      ? `<rect x="${x}" y="${num(y - 6)}" width="${w}" height="12" rx="6" class="hf-carve"/>`
      : `<rect x="${x + 1.5}" y="${num(y - 4.5)}" width="${w - 3}" height="9" rx="4.5" class="h-unchecked"/>`;
  }
  const paper = K.lin([[0, "sky-top"], [1, "sky-bot"]], 'x1="0.1" y1="0" x2="0.4" y2="1"');
  const wood = K.lin([[0, "o-hi"], [0.4, "o-mid"], [1, "o-lo"]]);
  const brass = K.lin([[0, "a-hi"], [0.5, "a-mid"], [1, "a-lo"]]);
  const body = `<path d="M60 470h480l24 60H36Z" fill="${wood}" class="hk-o-edge" stroke-width="3"/>
<path d="M300 150C250 120 150 120 86 150L70 470C140 450 240 450 300 480C360 450 460 450 530 470L514 150C450 120 350 120 300 150Z" class="h-cast" transform="translate(0 10)"/>
<path d="M300 150C250 120 150 120 86 150L70 470C140 450 240 450 300 480C360 450 460 450 530 470L514 150C450 120 350 120 300 150Z" fill="${paper}" class="hk-o-lo" stroke-width="2.5"/>
<path d="M300 150V480" class="hk-m-lo" stroke-width="3" fill="none"/>
<path d="M300 150C316 120 340 84 372 62l18 6c-30 40-56 80-90 112Z" fill="${brass}" class="hk-a-edge" stroke-width="2.5"/>
${rows}`;
  const left = (r.of ?? 0) - (r.value ?? 0);
  const word = left === 0 ? "all signed" : r.value === 0 ? "none signed yet" : `${left} not yet signed`;
  return { body, word };
}

export const cartulary: HeroSpec = {
  handle: "cartulary", name: "Cartulary", office: "the Historical Society", caption: "Entries signed", label: "ENTRIES",
  means: "Each line in the register is an entry. A solid line has been read against its source and signed; a dashed outline has not.",
  cap: 14, dflt: 10, draw,
};
