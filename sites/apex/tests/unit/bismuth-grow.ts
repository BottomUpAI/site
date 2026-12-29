// Shared by bismuth.test.ts and bismuth-neighbours.test.ts (one file was 166 s on one worker; two run side by side).
import { Cluster, type Crystal } from "../../src/wardian/bismuth-model";

export const grow = (seed: number, to = 1) => { const c = new Cluster(seed); while (c.progress() < to) { c.setLever(c.progress()); c.step(250); } return c; };
export const border = (k: Crystal, f: number) => { const n = k.N; let s = 0, c = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (i === 0 || j === 0 || i === n - 1 || j === n - 1) { s += k.h[f * n * n + j * n + i]!; c++; } return s / c; };   // all four edges of a face
