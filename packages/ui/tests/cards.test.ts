// The cards script: Escape closes the open card by a flag on the root, and the
// flag clears when the reader moves on. What the card looks like and how it is
// shown is CSS; sites/apex/tests/e2e/cards.spec.ts checks that in a browser.
import { Window } from "happy-dom";
import { afterEach, describe, expect, test } from "vitest";
import { CLOSED, enableCards, goesAbove, leftUnder } from "../src/cards";

function page() {
  const win = new Window();
  const doc = win.document as unknown as Document;
  doc.body.innerHTML = `<span id="a" class="dot" tabindex="0" aria-describedby="ca"></span><span class="card" id="ca">A</span>
    <span id="b" class="dot" tabindex="0" aria-describedby="cb"></span><span class="card" id="cb">B</span><p id="text">text</p>`;
  const press = (key: string) => doc.dispatchEvent(new win.KeyboardEvent("keydown", { key, bubbles: true }) as unknown as Event);
  const over = (id: string) => doc.getElementById(id)!.dispatchEvent(new win.Event("pointerover", { bubbles: true }) as unknown as Event);
  const focus = (id: string) => doc.getElementById(id)!.dispatchEvent(new win.Event("focusin", { bubbles: true }) as unknown as Event);
  const down = (id: string, pointerType: string) =>
    doc.getElementById(id)!.dispatchEvent(Object.assign(new win.Event("pointerdown", { bubbles: true }), { pointerType }) as unknown as Event);
  const closed = () => doc.documentElement.hasAttribute(CLOSED);
  return { doc, press, over, focus, down, closed };
}

let off: (() => void) | undefined;
afterEach(() => off?.());

describe("enableCards", () => {
  test("Escape sets the flag; other keys do not", () => {
    const p = page();
    off = enableCards(p.doc);
    p.press("Enter");
    expect(p.closed()).toBe(false);
    p.press("Escape");
    expect(p.closed()).toBe(true);
  });

  test.each([
    ["touch", "text", true],
    ["touch", "a", false],
    ["touch", "ca", false],
    ["mouse", "text", false],
  ])("a %s press on #%s closes the open card: %s", (pointerType, id, shut) => {
    const p = page();
    off = enableCards(p.doc);
    p.over("a");
    p.down(id, pointerType);
    expect(p.closed()).toBe(shut);
  });

  test("after a tap elsewhere, a tap on the same mark opens its card again", () => {
    const p = page();
    off = enableCards(p.doc);
    p.over("a");
    p.down("text", "touch");
    p.over("a");
    expect(p.closed()).toBe(false);
  });

  test("the flag stays while the pointer stays on the mark, and clears on another mark", () => {
    const p = page();
    off = enableCards(p.doc);
    p.over("a");
    p.press("Escape");
    p.over("a");
    expect(p.closed()).toBe(true);
    p.over("b");
    expect(p.closed()).toBe(false);
  });

  test("the flag clears when the pointer leaves the mark, so coming back opens it", () => {
    const p = page();
    off = enableCards(p.doc);
    p.over("a");
    p.press("Escape");
    p.over("text");
    expect(p.closed()).toBe(false);
  });

  test("the flag clears when focus moves", () => {
    const p = page();
    off = enableCards(p.doc);
    p.press("Escape");
    p.focus("b");
    expect(p.closed()).toBe(false);
  });

  test("Escape with the keyboard only (no pointer yet) holds until focus or a mark under the pointer", () => {
    const p = page();
    off = enableCards(p.doc);
    p.focus("a");
    p.press("Escape");
    p.over("text");
    expect(p.closed()).toBe(true);
    p.over("b");
    expect(p.closed()).toBe(false);
  });

  test("it writes no name, no description and no text", () => {
    const p = page();
    off = enableCards(p.doc);
    const before = p.doc.body.innerHTML;
    p.over("a");
    p.focus("b");
    p.press("Escape");
    expect(p.doc.body.innerHTML).toBe(before);
  });

  test("a second call does nothing new; the returned function removes it all", () => {
    const p = page();
    off = enableCards(p.doc);
    expect(enableCards(p.doc)).toBe(off);
    p.press("Escape");
    expect(p.closed()).toBe(true);
    off();
    expect(p.closed()).toBe(false);
    p.press("Escape");
    expect(p.closed()).toBe(false);
  });
});

describe("leftUnder", () => {
  test("under the mark's left edge when the card fits", () => {
    expect(leftUnder(40, 100, 342)).toBe(40);
  });
  test("pulled back inside the box on the right", () => {
    expect(leftUnder(300, 100, 342)).toBe(242);
  });
  test("never left of the box, even when the card is wider than it", () => {
    expect(leftUnder(10, 400, 342)).toBe(0);
  });
  test("a box inset from the window and narrower than its card still ends inside the window", () => {
    // A 342px card at 390px, in a 290px row that starts 49px in: it runs from 48 to 390, not 49 to 391.
    expect(leftUnder(10, 342, 290, 49, 390)).toBe(-1);
    expect(leftUnder(10, 500, 290, 49, 390)).toBe(-49); // wider than the window: flush left
  });
});

describe("goesAbove", () => {
  test("below when it fits", () => {
    expect(goesAbove(100, 124, 60, 800)).toBe(false);
  });
  test("above when it would run off the window and fits above", () => {
    expect(goesAbove(700, 724, 90, 800)).toBe(true);
  });
  test("below when it fits neither way (the page scrolls)", () => {
    expect(goesAbove(40, 64, 90, 100)).toBe(false);
  });
  test("a label flush under its square has no gap", () => {
    expect(goesAbove(760, 784, 20, 800, 0)).toBe(true);
    expect(goesAbove(700, 724, 20, 800, 0)).toBe(false);
  });
});
