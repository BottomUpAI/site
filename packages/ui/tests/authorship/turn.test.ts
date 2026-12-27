import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { Window } from "happy-dom";
import rehypeStringify from "rehype-stringify";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { expect, test } from "vitest";
import Turn from "../../src/authorship/Turn.astro";
import { remarkAuthorship } from "../../src/authorship/remark-authorship";

const STORE = new URL("fixtures/remark-store", import.meta.url).pathname;

const remark = (markdown: string): string =>
  String(
    unified()
      .use(remarkParse)
      .use(remarkAuthorship, { storeDir: STORE })
      .use(remarkRehype, { allowDangerousHtml: true })
      .use(rehypeStringify, { allowDangerousHtml: true })
      .processSync({ value: markdown, path: "posts/hello.md" }),
  );

async function component(props: Record<string, unknown>, said: string): Promise<string> {
  const container = await AstroContainer.create();
  return container.renderToString(Turn, { props, slots: { default: said } });
}

const turns = (html: string): Element[] => {
  const document = new Window().document as unknown as Document;
  document.body.innerHTML = html;
  return [...document.body.querySelectorAll(".turn")];
};

/** Element structure and attributes, ids and id references left out. */
type Shape = { tag: string; attributes: Record<string, string>; text?: string; children: Shape[] };
const IDS = new Set(["id", "aria-describedby"]);
const shape = (element: Element, textOf: Set<string>): Shape => {
  const attributes: Record<string, string> = {};
  for (const attribute of [...element.attributes]) if (!IDS.has(attribute.name)) attributes[attribute.name] = attribute.value;
  const cls = element.getAttribute("class") ?? "";
  return {
    tag: element.tagName.toLowerCase(),
    attributes,
    ...(textOf.has(cls) ? { text: element.textContent ?? "" } : {}),
    children: [...element.children].map((child) => shape(child, textOf)),
  };
};
const TEXT = new Set(["label", "card"]);

test("Turn markup matches the remark plugin's turn", async () => {
  const fromRemark = turns(remark('<!-- quote by="Claude" from="the record": First. -->\n\n<!-- quote by="Claude" from="the record": Second. -->\n'));
  const fromTurn = turns(
    (await component({ voice: "agent", by: "Claude", card: "Claude · the record", idPrefix: "a" }, "<p>First.</p>")) +
      (await component({ voice: "agent", by: "Claude", card: "Claude · the record", idPrefix: "b", continues: true }, "<p>Second.</p>")),
  );
  expect(fromRemark).toHaveLength(2);
  expect(fromTurn).toHaveLength(2);
  for (const i of [0, 1]) expect(shape(fromTurn[i]!, TEXT)).toEqual(shape(fromRemark[i]!, TEXT));
  expect(fromTurn[1]!.hasAttribute("data-continues")).toBe(true);
});

test("Turn ties its rail to its card by id", async () => {
  const [turn] = turns(await component({ voice: "agent", by: "Claude", card: "Claude", idPrefix: "tl-x" }, "<p>x</p>"));
  const rail = turn!.querySelector(":scope > .rail")!;
  const card = turn!.querySelector(":scope > .card")!;
  expect(card.id).not.toBe("");
  expect(rail.getAttribute("aria-describedby")).toBe(card.id);
  expect(card.id.startsWith("tl-x")).toBe(true);
});

test("a me turn is labeled with his name and green-reserved voice", async () => {
  const [turn] = turns(await component({ voice: "me", by: "Nathan", card: "Nathan", idPrefix: "m" }, "<p>Mine.</p>"));
  expect(turn!.getAttribute("data-voice")).toBe("me");
  expect(turn!.querySelector(".label")?.textContent).toBe("✎ NATHAN");
  expect(turn!.hasAttribute("data-continues")).toBe(false);
});
