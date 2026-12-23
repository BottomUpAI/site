// roving.ts: one Tab stop per row of marks, arrows inside it. The module has no
// page of its own, so these rows are small hand-made ones; render.test.ts and
// the e2e suite check it on home's real slots.
import { Window } from "happy-dom";
import { describe, expect, test } from "vitest";
import { arrowTarget, enableRoving, MARK, settleRoving } from "../../src/scripts/roving";

function page(html: string): Document {
  const window = new Window();
  window.document.body.innerHTML = html;
  return window.document as unknown as Document;
}
const el = (doc: Document, sel: string) => doc.querySelector<HTMLElement>(sel)!;
const stops = (doc: Document, root = "body") => [...doc.querySelectorAll<HTMLElement>(`${root} [tabindex="0"]`)].map((m) => m.id);

const ROW = `
  <div id="r" data-row data-flat>
    <span id="a" class="cell" tabindex="0"></span><span class="card"></span>
    <span id="b" class="dot" tabindex="0"></span>
    <a id="c" class="cell" href="/x"></a>
    <span id="d" class="m" tabindex="0"></span>
  </div>`;

describe("MARK", () => {
  test("names every kind of mark home and the council page draw", () => {
    for (const sel of [".cell", ".dot", ".light", ".nb", ".rail", ".check-mark", ".m"]) expect(MARK.split(",").map((s) => s.trim()), sel).toContain(sel);
  });
});

describe("settleRoving", () => {
  test("gives a row its first mark and takes the stop from the rest", () => {
    const doc = page(ROW);
    settleRoving(doc);
    expect(stops(doc)).toEqual(["a"]);
    expect(el(doc, "#c").getAttribute("tabindex")).toBe("-1");
    // Not a mark: untouched.
    expect(el(doc, ".card").hasAttribute("tabindex")).toBe(false);
  });

  test("keeps the stop where it is, and repairs a row with two or none", () => {
    const doc = page(ROW);
    settleRoving(doc);
    el(doc, "#a").setAttribute("tabindex", "-1");
    el(doc, "#c").setAttribute("tabindex", "0");
    settleRoving(doc);
    expect(stops(doc)).toEqual(["c"]);
    el(doc, "#c").setAttribute("tabindex", "0");
    el(doc, "#d").setAttribute("tabindex", "0");
    settleRoving(doc);
    expect(stops(doc)).toEqual(["c"]);
    for (const m of doc.querySelectorAll("#r > *")) m.setAttribute("tabindex", "-1");
    settleRoving(doc);
    expect(stops(doc)).toEqual(["a"]);
  });

  test("settles the row it is given as well as the rows inside it", () => {
    const doc = page(ROW);
    settleRoving(el(doc, "#r"));
    expect(stops(doc)).toEqual(["a"]);
  });

  test("skips marks in a hidden row part, and a hidden row has no stop", () => {
    const doc = page(ROW);
    el(doc, "#a").hidden = true;
    settleRoving(doc);
    expect(stops(doc)).toEqual(["b"]);
    const gone = page(`<div id="r" data-row hidden><span id="a" class="cell"></span></div>`);
    settleRoving(gone);
    expect(stops(gone)).toEqual([]);
  });

  test("a mark inside a [hidden] ancestor is skipped", () => {
    const doc = page(`<div data-row><span hidden><i id="a" class="cell"></i></span><i id="b" class="cell"></i></div>`);
    settleRoving(doc);
    expect(stops(doc)).toEqual(["b"]);
  });

  test("rows are independent", () => {
    const doc = page(`${ROW}<div id="r2" data-row><span id="e" class="light"></span><span id="f" class="light"></span></div>`);
    settleRoving(doc);
    expect(stops(doc)).toEqual(["a", "e"]);
  });

  test("marks outside any row are left alone", () => {
    const doc = page(`<span id="x" class="cell" tabindex="0"></span>${ROW}`);
    settleRoving(doc);
    expect(stops(doc)).toEqual(["x", "a"]);
  });
});

describe("arrowTarget", () => {
  const doc = page(ROW);
  settleRoving(doc);
  const at = (id: string, key: string) => arrowTarget(el(doc, `#${id}`), key)?.id;

  test("Right and Left step along the row's marks, not its cards", () => {
    expect(at("a", "ArrowRight")).toBe("b");
    expect(at("b", "ArrowRight")).toBe("c");
    expect(at("c", "ArrowLeft")).toBe("b");
    expect(at("b", "ArrowLeft")).toBe("a");
  });
  test("a flat row also steps with Down and Up", () => {
    expect(at("a", "ArrowDown")).toBe("b");
    expect(at("c", "ArrowUp")).toBe("b");
  });
  test("Home and End go to the ends", () => {
    expect(at("c", "Home")).toBe("a");
    expect(at("b", "End")).toBe("d");
  });
  test("the ends of a row go nowhere", () => {
    expect(at("a", "ArrowLeft")).toBeUndefined();
    expect(at("d", "ArrowRight")).toBeUndefined();
  });
  test("other keys, and an element outside a row, give nothing", () => {
    expect(at("a", "a")).toBeUndefined();
    expect(at("a", "PageDown")).toBeUndefined();
    const lone = page(`<span id="x" class="cell"></span>`);
    expect(arrowTarget(lone.getElementById("x")!, "ArrowRight")).toBeUndefined();
  });
  test("a hidden mark is stepped over", () => {
    const d = page(ROW);
    el(d, "#b").hidden = true;
    expect(arrowTarget(el(d, "#a"), "ArrowRight")?.id).toBe("c");
    expect(arrowTarget(el(d, "#d"), "Home")?.id).toBe("a");
  });

  test("a row that is not flat leaves Up and Down alone, and in a grid they go by data-x", () => {
    const d = page(`
      <div data-grid>
        <div data-row><i id="a1" class="m" data-x="0"></i><i id="a2" class="m" data-x="0.5"></i><i id="a3" class="m" data-x="1"></i></div>
        <div data-row></div>
        <div data-row><i id="b1" class="m" data-x="0.1"></i><i id="b2" class="m" data-x="0.9"></i></div>
      </div>
      <div data-row><i id="o" class="m"></i></div>`);
    expect(arrowTarget(el(d, "#a2"), "ArrowDown")?.id).toBe("b1");
    expect(arrowTarget(el(d, "#a3"), "ArrowDown")?.id).toBe("b2");
    expect(arrowTarget(el(d, "#b1"), "ArrowUp")?.id).toBe("a1");
    expect(arrowTarget(el(d, "#a1"), "ArrowUp")).toBeUndefined();
    expect(arrowTarget(el(d, "#b2"), "ArrowDown")).toBeUndefined();
    expect(arrowTarget(el(d, "#o"), "ArrowDown")).toBeUndefined();
  });

  test("a turns row: rails and check marks step in document order", () => {
    const d = page(`
      <div id="s" data-row data-flat>
        <div class="turn"><span id="r1" class="rail"></span><div class="said"><span id="k1" class="check-mark"></span></div></div>
        <div class="turn"><span id="r2" class="rail"></span><div class="said"></div></div>
        <div class="turn"><span id="r3" class="rail"></span><div class="said"><span id="k3" class="check-mark"></span></div></div>
      </div>`);
    const order = [...d.querySelectorAll<HTMLElement>("#s .rail, #s .check-mark")].map((m) => m.id);
    expect(order).toEqual(["r1", "k1", "r2", "r3", "k3"]);
    const walk: string[] = [];
    for (let m: HTMLElement | undefined = el(d, "#r1"); m; m = arrowTarget(m, "ArrowRight")) walk.push(m.id);
    expect(walk).toEqual(order);
    expect(arrowTarget(el(d, "#k3"), "Home")?.id).toBe("r1");
  });
});

describe("enableRoving", () => {
  const press = (doc: Document, target: HTMLElement, key: string, mods: Record<string, boolean> = {}) => {
    const e = new (doc.defaultView as any).KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...mods });
    target.dispatchEvent(e);
    return e as KeyboardEvent;
  };

  test("an arrow moves focus and the stop, and stops the page scrolling", () => {
    const doc = page(ROW);
    enableRoving(doc);
    settleRoving(doc);
    el(doc, "#a").focus();
    const e = press(doc, el(doc, "#a"), "ArrowRight");
    expect(e.defaultPrevented).toBe(true);
    expect(doc.activeElement?.id).toBe("b");
    expect(stops(doc)).toEqual(["b"]);
    press(doc, el(doc, "#b"), "End");
    expect(doc.activeElement?.id).toBe("d");
    expect(stops(doc)).toEqual(["d"]);
  });

  test("the end of a row, a modified key and a key outside a row are left to the browser", () => {
    const doc = page(`${ROW}<span id="x" class="cell" tabindex="0"></span>`);
    enableRoving(doc);
    settleRoving(doc);
    el(doc, "#a").focus();
    expect(press(doc, el(doc, "#a"), "ArrowLeft").defaultPrevented).toBe(false);
    expect(press(doc, el(doc, "#a"), "ArrowRight", { shiftKey: true }).defaultPrevented).toBe(false);
    expect(press(doc, el(doc, "#a"), "ArrowRight", { altKey: true }).defaultPrevented).toBe(false);
    expect(doc.activeElement?.id).toBe("a");
    expect(press(doc, el(doc, "#x"), "ArrowRight").defaultPrevented).toBe(false);
  });

  test("focus (a click, or Shift+Tab back in) makes that mark the row's stop", () => {
    const doc = page(ROW);
    enableRoving(doc);
    settleRoving(doc);
    el(doc, "#c").focus();
    expect(stops(doc)).toEqual(["c"]);
  });
});
