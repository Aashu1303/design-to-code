// Minimums suppress scheduling noise; interleave sizes to limit warm-up/load bias.
// Same method as packages/compiler/src/test-timing.ts (not exported by the compiler).
export function scalingRatio(operation: (scale: number) => void): number {
  operation(1);
  operation(8);
  const times = [Infinity, Infinity];
  for (let run = 0; run < 9; run++) {
    for (const index of run % 2 ? [1, 0] : [0, 1]) {
      const start = performance.now();
      operation(index === 0 ? 1 : 8);
      times[index] = Math.min(times[index]!, performance.now() - start);
    }
  }
  return times[1]! / times[0]!;
}
