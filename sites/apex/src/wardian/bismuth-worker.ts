// The bismuth model, off the page's thread: it grows the specimen as often as it is asked to, and hands back the atlas the chip reads (filled here, so the page only uploads it).
import { Cluster, MAXC, AW, AH } from "./bismuth-model.ts";

let sim = new Cluster(1), gen = 0;
onmessage = (e: MessageEvent<{ gen: number; seed?: number; n?: number; lever?: number; buf?: Float32Array | null }>) => {
  const m = e.data;
  if (m.seed !== undefined) { gen = m.gen; sim = new Cluster(m.seed); sim.setLever(0); return; }
  if (m.gen !== gen) { gen = m.gen; }
  sim.setLever(m.lever ?? 0); sim.step(m.n ?? 0);
  const buf = m.buf ?? new Float32Array(AW * AH * 4), cr = new Float32Array(MAXC * 20); sim.pack(buf);
  const v = sim.frame(cr);
  (postMessage as (m: unknown, t: Transferable[]) => void)({ gen, buf, cr, inc: v.inc, tgt: v.tgt, ex: v.ex, ticks: sim.ticks, progress: sim.progress() }, [buf.buffer, cr.buffer]);
};
