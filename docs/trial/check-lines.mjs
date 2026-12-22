// PROTOTYPE, throwaway. Sends the lines of a note in batches. `check` gives an answer, or null if the worker was replaced.
// After a failed batch, an empty request shows whether the worker or a line is the cause. `skipped` holds the texts that hang.
// After `most` such lines in one check it stops, so a note full of them costs a limited time. The next check goes on behind them.
export async function checkLines({ lines, sizes, check, skipped, onAnswer, current = () => true, most = 3 }) {
  let hung = 0; const todo = lines.filter((l) => !skipped.has(l.text));
  for (let from = 0, k = 0; from < todo.length; from += sizes[k], k = Math.min(k + 1, sizes.length - 1)) {
    const batch = todo.slice(from, from + sizes[k]);
    const answer = await check({ lines: batch });
    if (!current()) return 'old';
    if (answer) { onAnswer(answer); continue; }
    const works = await check({ lines: [] });
    if (!current()) return 'old';
    if (!works) return 'broken';
    for (const l of batch) {
      if (skipped.has(l.text)) continue;
      const one = await check({ lines: [l] });
      if (!current()) return 'old';
      if (one) { onAnswer(one); continue; }
      skipped.add(l.text); if (++hung === most) return 'broken';
    }
  }
  return 'done';
}
