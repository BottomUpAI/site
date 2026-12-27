// The remark plugin that shows who is talking. It groups a Markdown body's
// top-level blocks into speaker turns: unmarked blocks are the site owner's
// ("me"), and the authorship tags (see tags.ts) bring in agent and human text.
// Each turn renders as
//
//   <div class="turn" data-voice="me|agent|human" data-by="Claude" data-continues>
//     <span class="rail" tabindex="0" aria-describedby="said-3"><span class="label">◆ CLAUDE</span></span>
//     <span class="card" role="tooltip" id="said-3">Claude · model · source · made</span>
//     <div class="said">…the blocks…</div>
//   </div>
//
// and a one-liner tag inside a paragraph or list renders as an inline quote:
//   <q class="said-inline" data-voice="agent" data-by="Claude" tabindex="0" aria-describedby="said-7">…</q>
// followed by its card. A problem (unknown id, malformed or misplaced tag)
// fails the build with file:line; with `lenient` (the dev server) it renders
// as an error block in place instead.
//
// Turns are built as mdast nodes carrying data.hName/hProperties/hChildren,
// which remark-rehype turns into the elements above. Keep this file to
// erasable TypeScript.
import { existsSync, readFileSync } from "node:fs";
import type { Html, Nodes, Parent, PhrasingContent, Root, RootContent } from "mdast";
import type { Processor } from "unified";
import { voiceOf } from "./agents";
import { loadStore, type StoreEntry } from "./store";
import { parseTag, type Tag } from "./tags";

export type AuthorshipOptions = {
  /** The agent store directory (see store.ts). */
  storeDir: string;
  /** Render problems as error blocks instead of failing (the dev server). */
  lenient?: boolean;
  /** The site owner's display name, whose voice unmarked blocks are. */
  me?: string;
  /** What a timeline says about where it came from (its JSON's `note`), shown
   *  on its card. Without one, the card reads "Kept by Cartulary". */
  timelineNote?: (name: string) => string | undefined;
};

/** A misplaced or broken authorship tag. The message starts with file:line. */
export class AuthorshipError extends Error {}

type Voice = "me" | "agent" | "human";
type Credit = { by: string; model?: string | undefined; from?: string | undefined; made?: string | undefined };
type HastProperties = Record<string, string | number | boolean | string[]>;
type HastChild = { type: "text"; value: string } | { type: "element"; tagName: string; properties: HastProperties; children: HastChild[] };

// mdast nodes standing in for elements. remark-rehype renders a blockquote's
// children one per line, which keeps the HTML inside a turn the same as
// without the plugin; data.hName then renames it to a div.
const box = (className: string, children: RootContent[], properties: HastProperties = {}): RootContent => ({
  type: "blockquote",
  children: children as never,
  data: { hName: "div", hProperties: { className: [className], ...properties } },
});
// A leaf element whose contents are given as HTML (hast) directly.
const leaf = (tagName: string, properties: HastProperties, children: HastChild[]): PhrasingContent => ({
  type: "emphasis",
  children: [],
  data: { hName: tagName, hProperties: properties, hChildren: children as never },
});
const text = (value: string): HastChild => ({ type: "text", value });

const GLYPH: Record<Voice, string> = { me: "✎", agent: "◆", human: "❝" };
const card = (id: string, content: string): PhrasingContent => leaf("span", { className: ["card"], role: "tooltip", id }, [text(content)]);
const cardText = (credit: Credit) => [credit.by, credit.model, credit.from, credit.made].filter((part) => part).join(" · ");

// Blocks that render nothing where they stand. They neither start a turn nor
// end one; definitions are kept at the end, where they still resolve links.
const DEFINITIONS = new Set(["definition", "footnoteDefinition", "yaml", "toml"]);
// Link and footnote definitions resolve across the whole page, so quoted text
// can't carry them: they could change the owner's links or render an agent's
// footnote as his. Quoted text writes its links inline.
const LINK_DEFINITIONS = new Set(["definition", "footnoteDefinition"]);
const hasDefinition = (nodes: RootContent[]): boolean =>
  nodes.some((node) => LINK_DEFINITIONS.has(node.type) || ("children" in node && hasDefinition(node.children as RootContent[])));
const NO_DEFINITIONS = "quoted text can't hold link or footnote definitions ([x]: … or [^x]: …); write its links inline";
const COMMENTS_ONLY = /^\s*(?:<!--[\s\S]*?-->\s*)+$/;
const ANY_COMMENT = /<!--[\s\S]*?-->/g;

/** Lines in the file above the text being rendered. Astro renders a post's
 *  body without its front matter, so a line in the body is that many lines
 *  further down in the file. Zero when the file can't be read. */
const linesBefore = (file: { path?: string | undefined; value?: unknown }): number => {
  if (!file.path || typeof file.value !== "string" || !existsSync(file.path)) return 0;
  const source = readFileSync(file.path, "utf8");
  const at = source.indexOf(file.value);
  return at <= 0 ? 0 : source.slice(0, at).split("\n").length - 1;
};

export function remarkAuthorship(this: Processor, options: AuthorshipOptions) {
  const processor = this;
  const { storeDir, lenient = false, me = "Nate", timelineNote } = options;
  // Loaded once per plugin instance, and again only when an id is missing,
  // so a quote added while the dev server runs is found.
  let store: Map<string, StoreEntry> | undefined;
  const lookup = (id: string): StoreEntry | undefined => {
    store ??= loadStore(storeDir);
    if (!store.has(id)) store = loadStore(storeDir);
    return store.get(id);
  };
  const parseMarkdown = (markdown: string): RootContent[] => (processor.parse(markdown) as Root).children;

  return (tree: Root, file: { path?: string | undefined; value?: unknown }) => {
    const path = file.path || "<markdown>";
    const by = (file as { data?: { astro?: { frontmatter?: { by?: unknown } } } }).data?.astro?.frontmatter?.by;
    const writer = typeof by === "string" && by !== "" ? by : undefined;
    const problems: string[] = [];
    // `by:` claims the page for an agent; a name that is not a known agent (or his) is an error, never a voice.
    if (writer !== undefined && voiceOf(writer) !== "agent") problems.push(`${path}: by: ${JSON.stringify(writer)} is not a known agent (packages/ui/src/authorship/agents.ts)`);
    let count = 0;
    const nextId = () => `said-${++count}`;
    let offset: number | undefined;

    /** Records a problem; returns the error to show in its place in lenient mode, or nothing. */
    const problem = (node: Nodes | undefined, message: string): string | undefined => {
      offset ??= linesBefore(file);
      const start = node?.position?.start.line;
      const line = start === undefined ? undefined : start + offset;
      const located = `${path}${line === undefined ? "" : `:${line}`}: ${message}`;
      problems.push(located);
      return lenient ? located : undefined;
    };
    const errorBlock = (message: string): RootContent =>
      box("turn", [box("said", [{ type: "paragraph", children: [{ type: "text", value: message }] }])], { dataVoice: "error" });

    /** Our tag in an html node, null for any other HTML, or the error message. */
    const readTag = (node: Html): Tag | null | { error: string } => {
      try {
        const tag = parseTag(node.value);
        if (tag) return tag;
        for (const match of node.value.matchAll(ANY_COMMENT)) {
          if (parseTag(match[0]) !== null) return { error: `${match[0]} must be on a line of its own, apart from other HTML` };
        }
        return null;
      } catch (error) {
        return { error: (error as Error).message };
      }
    };

    const inlineQuote = (node: Html, tag: Extract<Tag, { kind: "line" }>): PhrasingContent[] => {
      const blocks = parseMarkdown(tag.text);
      const only = blocks[0];
      if (blocks.length !== 1 || only?.type !== "paragraph") {
        const shown = problem(node, "an inline quote's text must be a phrase, not a block such as a list or heading");
        return shown ? [inlineError(shown)] : [];
      }
      const id = nextId();
      const properties: HastProperties = { className: ["said-inline"], dataVoice: voiceOf(tag.by), dataBy: tag.by, tabIndex: 0, ariaDescribedBy: id };
      const quote: PhrasingContent = { type: "emphasis", children: only.children, data: { hName: "q", hProperties: properties } };
      return [quote, card(id, cardText(tag))];
    };
    const inlineError = (message: string) => leaf("span", { className: ["authorship-error"] }, [text(message)]);

    /** Turns tags below the top level into inline quotes, and reports the ones that can't be there. */
    const nested = (parent: Parent) => {
      parent.children = parent.children.flatMap((child): RootContent[] => {
        if (child.type === "html") {
          const tag = readTag(child);
          if (tag === null || ("kind" in tag && tag.kind === "timeline")) return [child];
          if ("error" in tag) {
            const shown = problem(child, tag.error);
            return shown ? [inlineError(shown)] : [];
          }
          if (tag.kind === "line") return inlineQuote(child, tag);
          const shown = problem(child, "this tag must be at the top level, on a line of its own with blank lines around it");
          return shown ? [inlineError(shown)] : [];
        }
        if ("children" in child) nested(child);
        return [child];
      }) as never;
    };

    /** Store text is the agent's alone: it can't carry tags or definitions. In lenient mode a
     *  broken entry shows its errors in place of its text. */
    const storeBlocks = (node: Html, entry: StoreEntry): RootContent[] => {
      const blocks = parseMarkdown(entry.body);
      const hasTag = (children: RootContent[]): boolean =>
        children.some((child) => (child.type === "html" && readTag(child) !== null) || ("children" in child && hasTag(child.children as RootContent[])));
      const issues: string[] = [];
      if (hasTag(blocks)) issues.push(`store entry ${entry.file} contains an authorship tag; store text can't quote`);
      if (hasDefinition(blocks)) issues.push(`store entry ${entry.file}: ${NO_DEFINITIONS}`);
      if (issues.length === 0) return blocks;
      return issues.flatMap((issue) => {
        const shown = problem(node, issue);
        return shown ? [errorBlock(shown)] : [];
      });
    };

    // Build the turns.
    // `open`: a run of the owner's blocks, which the next unmarked block joins.
    type Turn = { by: string; voice: Voice; said: RootContent[]; open: boolean };
    const out: RootContent[] = [];
    const definitions: RootContent[] = [];
    let current: Turn | undefined; // the last turn emitted, while nothing else came after it
    let pending: RootContent[] = []; // comments before the first turn
    let region: { node: Html; tag: Extract<Tag, { kind: "begin" }>; said: RootContent[] } | undefined;

    const startTurn = (voice: Voice, credit: Credit, blocks: RootContent[], how: { open?: boolean; card?: string } = {}): Turn => {
      const id = nextId();
      const label = `${GLYPH[voice]} ${(voice === "me" ? me : credit.by).toUpperCase()}`;
      const properties: HastProperties = { dataVoice: voice, dataBy: credit.by };
      // The same speaker goes on: same name and same voice, so a human quoted as "Nate"
      // right after his own turn still shows its label.
      if (current && current.voice === voice && current.by.toLowerCase() === credit.by.toLowerCase()) properties.dataContinues = true;
      // The said box keeps this array, so blocks pushed onto turn.said later land in it.
      const said = [...pending, ...blocks];
      pending = [];
      const rail = leaf("span", { className: ["rail"], tabIndex: 0, ariaDescribedBy: id }, [
        { type: "element", tagName: "span", properties: { className: ["label"] }, children: [text(label)] },
      ]);
      const content = how.card ?? (voice === "me" ? me : cardText(credit));
      out.push(box("turn", [rail as never, card(id, content) as never, box("said", said)], properties));
      current = { by: credit.by, voice, said, open: how.open ?? false };
      return current;
    };
    const fail = (node: Nodes, message: string) => {
      const shown = problem(node, message);
      if (shown) out.push(errorBlock(shown));
      current = undefined;
    };
    const tagTurn = (tag: { by: string; from?: string }, said: RootContent[]) => startTurn(voiceOf(tag.by), tag, said);

    for (const node of tree.children) {
      const tag = node.type === "html" ? readTag(node) : null;

      if (region) {
        if (LINK_DEFINITIONS.has(node.type) || ("children" in node && hasDefinition(node.children as RootContent[]))) {
          const shown = problem(node, NO_DEFINITIONS);
          if (shown) region.said.push(errorBlock(shown));
        } else if (tag && "error" in tag) {
          const shown = problem(node, tag.error);
          if (shown) region.said.push(errorBlock(shown));
        } else if (tag?.kind === "end") {
          tagTurn(region.tag, region.said);
          region = undefined;
        } else if (tag && tag.kind !== "timeline") {
          const shown = problem(node, "a begin-quote … end-quote can't hold another quote tag");
          if (shown) region.said.push(errorBlock(shown));
        } else {
          if ("children" in node) nested(node);
          region.said.push(node);
        }
        continue;
      }

      if (DEFINITIONS.has(node.type)) {
        // His footnotes can hold inline quotes too.
        if ("children" in node) nested(node);
        definitions.push(node);
        continue;
      }
      if (tag && "error" in tag) {
        fail(node, tag.error);
        continue;
      }
      switch (tag?.kind) {
        case undefined: {
          // An ordinary comment joins whatever turn it sits in.
          if (node.type === "html" && COMMENTS_ONLY.test(node.value)) {
            if (current) current.said.push(node);
            else pending.push(node);
            continue;
          }
          // A page whose front matter names a writer (`by:`, which only the wiki's pages may have) is that agent's: its unmarked text is
          // the agent's, never the owner's.
          const turn = current?.open ? current : startTurn(writer === undefined ? "me" : "agent", { by: writer ?? me }, [], { open: true });
          if ("children" in node) nested(node);
          turn.said.push(node);
          continue;
        }
        case "ref": {
          let entry: StoreEntry | undefined;
          try {
            entry = lookup(tag.id);
          } catch (error) {
            fail(node, (error as Error).message);
            continue;
          }
          if (!entry) {
            fail(node, `no stored quote with id ${tag.id} in ${storeDir}`);
            continue;
          }
          startTurn(voiceOf(entry.by), { by: entry.by, model: entry.model, from: entry.source, made: entry.made }, storeBlocks(node as Html, entry));
          continue;
        }
        case "line": {
          const blocks = parseMarkdown(tag.text);
          if (hasDefinition(blocks)) fail(node, NO_DEFINITIONS);
          else tagTurn(tag, blocks);
          continue;
        }
        case "begin":
          region = { node: node as Html, tag, said: [] };
          continue;
        case "end":
          fail(node, "<!-- end-quote --> has no <!-- begin-quote … --> before it");
          continue;
        case "timeline": {
          // An embedded timeline, kept by the Historical Society (each entry names the agent that compiled it).
          // The marker stays for the page, which renders the timeline where it stands.
          const note = timelineNote?.(tag.name);
          startTurn("agent", { by: "Cartulary" }, [node], { card: note ? cardText({ by: "Cartulary", from: note }) : "Kept by Cartulary" });
          continue;
        }
      }
    }
    if (region) {
      fail(region.node, "<!-- begin-quote … --> is never closed by <!-- end-quote -->");
      // Shown in its own voice, so the quoted text is never mistaken for the owner's.
      if (lenient) tagTurn(region.tag, region.said);
    }
    if (problems.length > 0 && !lenient) throw new AuthorshipError(problems.join("\n"));
    tree.children = [...out, ...pending, ...definitions];
  };
}
