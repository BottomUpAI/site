// The agents' data (src/data/agents/*.json) is a copy of small-council's panels/agents.json and
// metrics.json. These tests are what makes a changed copy fail here, not in a visitor's browser.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { HANDLES } from "@bottomuplabs/ui/agents/palette";
import { AGENTS, agentOf, JARGON, METRICS, parseAgents } from "../../src/lib/agent-data.ts";
import { PLANS } from "../../src/lib/agent-page-compose.ts";
import { isNine } from "../../src/lib/agent-page-nine.ts";
import { READERS } from "../../src/lib/agent-page-readings.ts";
import { LIVE_AGENTS } from "../../src/lib/agent-pages.mjs";

const raw = () => JSON.parse(readFileSync(fileURLToPath(new URL("../../src/data/agents/agents.json", import.meta.url)), "utf8"));

describe("the copied data validates against what the page code expects", () => {
  test("agents.json parses, every handle once, every instrument reads an approved metric", () => {
    expect(AGENTS.length).toBeGreaterThan(0);
    expect(new Set(AGENTS.map((a) => a.handle)).size).toBe(AGENTS.length);
    for (const a of AGENTS) for (const i of a.instruments) expect(METRICS.find((m) => m.id === i.metric)?.status, `${a.handle}.${i.id}`).toBe("approved");
  });
  test("no one's voice is longer than a line, and none is reworded or empty", () => {
    for (const a of AGENTS) expect(a.voice === null || (a.voice.trim() === a.voice && a.voice.length > 0 && a.voice.length <= 140), a.handle).toBe(true);
  });
  test("no build jargon in any words a reader sees", () => {
    for (const a of AGENTS) for (const n of a.notLive) expect(`${n.name} ${n.reason}`).not.toMatch(JARGON);
  });
  test("every live agent has a palette, a plan, a reader for each metric it draws, and its data", () => {
    expect(LIVE_AGENTS).toContain("rook");
    for (const h of LIVE_AGENTS) {
      const a = agentOf(h)!;
      expect(a, h).toBeDefined();
      expect(HANDLES).toContain(h);
      if (isNine(h)) continue; // the nine are NinePage's: tests/unit/agent-page-nine.test.ts
      expect(PLANS[h], h).toBeDefined();
      const plan = PLANS[h]!;
      const ids = a.instruments.map((i) => i.id);
      for (const id of [plan.hero.id, ...(plan.hero.lamp ? [plan.hero.lamp] : []), ...(plan.hero.also ?? []), ...plan.a, ...plan.b, ...plan.foot]) expect(ids, `${h}: ${id}`).toContain(id);
      // everything it has that is real or arriving is drawn, and read by a reader
      for (const id of [...a.real, ...a.arrives]) expect([plan.hero.id, ...(plan.hero.lamp ? [plan.hero.lamp] : []), ...(plan.hero.also ?? []), ...plan.a, ...plan.b, ...plan.foot], `${h}.${id} is drawn`).toContain(id);
      for (const id of [...a.real, ...a.arrives]) expect(READERS, `${h}.${id}`).toHaveProperty([a.instruments.find((i) => i.id === id)!.metric]);
      expect(a.hero.instrument).toBe(plan.hero.id);
      expect(a.office).not.toBeNull();
    }
  });
  test("Akmon has no words on file: none are shown", () => expect(agentOf("akmon")!.voice).toBeNull());
  test("Rook's own words are verbatim", () => {
    expect(agentOf("rook")!.voice).toBe("A node that comes back on its own. Every reboot that needs a hand is a defect.");
  });
});

describe("a changed copy is refused, naming what is wrong", () => {
  const bad = (edit: (d: any) => void, words: RegExp) => {
    const d = raw();
    edit(d);
    expect(() => parseAgents(d, METRICS)).toThrow(words);
  };
  test("shape", () => {
    bad((d) => (d.version = 2), /expected/);
    bad((d) => (d.agents[0].handle = "Rook!"), /bad handle/);
    bad((d) => d.agents.push(d.agents[0]), /repeated/);
    bad((d) => (d.agents[0].voice = "x".repeat(141)), /voice/);
    bad((d) => (d.agents[0].instruments[0].kind = "gauge"), /draw kind/);
    bad((d) => (d.agents[0].instruments[0].metric = "systems.nope"), /not in the catalogue/);
    bad((d) => (d.agents[0].real = ["nothing"]), /instrument ids/);
    bad((d) => (d.agents[0].hero.instrument = "nothing"), /hero\.instrument/);
    bad((d) => (d.agents[0].notLive[0].reason = "Waiting on needs-yes."), /jargon/);
    bad((d) => (d.agents[0].notLive = null), /notLive/);
  });
});
