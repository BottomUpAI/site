// What the player leaves on the window for the tests: one description, since both plays' specs read it.
type Pose = number[] | null;
export type Hook = {
  S: { t: number; playing: boolean; held: boolean; sound: boolean };
  go(t: number): void;
  END: number;
  STILLS: number[];
  CARDS: { id: string; in: number; out: number }[];
  T: { running: boolean; cv?: number; pc: Record<string, { pose: Pose }> };
};
declare global { interface Window { __opera: Hook; __counts: { raf: number; muts: number; ctx: number }; __raf: number } }
