/** Where to put labels that want the heights `want` (any order): at least `gap` apart, between `min` and `max`, each as near its wish as that allows. Answers in the order asked. */
export function spreadLabels(want: number[], min: number, max: number, gap: number): number[] {
  const order = want.map((_, i) => i).sort((a, b) => want[a]! - want[b]!);
  const out = new Array<number>(want.length);
  let prev = min - gap;
  for (const i of order) out[i] = prev = Math.max(want[i]!, prev + gap);
  let next = max + gap;
  for (const i of [...order].reverse()) out[i] = next = Math.min(out[i]!, next - gap);
  prev = min - gap; // the push up may have gone past the top when there is no room for all: the top wins, the rest overflows downward
  for (const i of order) out[i] = prev = Math.max(out[i]!, prev + gap);
  return out;
}
