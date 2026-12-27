// What /learning/ says about itself (Dec 27): whose learning it is, who teaches, what the marks mean. The agents' words; no number of his in them.
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { Window } from "happy-dom";
import { expect, test } from "vitest";
import Schoolroom from "../../src/components/learning/Schoolroom.astro";
import { STACK, STATE_LABELS } from "../../src/lib/learning";

async function room(settledDays = 7) {
  const html = await (await AstroContainer.create()).renderToString(Schoolroom, { props: { settledDays } });
  const w = new Window();
  w.document.body.innerHTML = html;
  return w.document as unknown as Document;
}

test("two tutors speak, each in an agent's turn, and the pupil is named in one plain clause", async () => {
  const doc = await room();
  expect([...doc.querySelectorAll(".turn")].map((t) => [t.getAttribute("data-voice"), t.getAttribute("data-by")])).toEqual([["agent", "Halfrung"], ["agent", "Detent"]]);
  const said = doc.body.textContent!.replace(/\s+/g, " ");
  expect(said).toContain("Nathan, who in the harbor paper is Commodore Ambrose Squint, holder of the lease of Quillon Mole and commander of none of it");
  expect(said).toContain("A miss is reconstruction, not failure");
  expect(said).not.toMatch(/bearing up\. *A miss|miss[^.]*bearing up/);
  expect(said).toContain("A detent holds a wheel at one notch until someone means to turn it.");
});

test("every mark the charts use has a definition, in the charts' order, and the rule's number is the feed's", async () => {
  const doc = await room(9);
  expect(doc.getElementById("marks")).not.toBeNull();
  expect([...doc.querySelectorAll(".marks dt")].map((d) => d.textContent)).toEqual(STACK.map((s) => STATE_LABELS[s].toLowerCase()));
  const dd = [...doc.querySelectorAll(".marks dd")].map((d) => d.textContent!);
  expect(dd).toHaveLength(STACK.length);
  expect(dd.join(" ")).toContain("9 or more days");
  expect(dd.join(" ")).toContain("more than 9 days late");
  expect(dd.join(" ")).not.toContain("7");
});

test("the page counts nothing of his: no digit but the feed's rule", async () => {
  const text = (await room(7)).body.textContent!;
  expect(text.replace(/7 or more days|than 7 days late/g, "")).not.toMatch(/\d/);
});
