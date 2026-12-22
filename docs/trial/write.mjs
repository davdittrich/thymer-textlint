// PROTOTYPE, throwaway. LT's applyFix, plus what a deleted word needs: one space less, and the capital letter for the next word.
const TEXT = new Set(['text', 'bold', 'italic']);
const editable = (s) => TEXT.has(s?.type) && typeof s.text === 'string' && s.text !== '';
export function write({ segmentIndex: i, offset, length, matchedText }, replacement, segments) {
  if (i === null || !editable(segments[i]) || segments[i].text.slice(offset, offset + length) !== matchedText) return null;
  const next = [...segments];
  const put = (k, from, to, text) => { next[k] = { ...next[k], text: next[k].text.slice(0, from) + text + next[k].text.slice(to) }; };
  const before = segments.slice(0, i).map((s) => s.text ?? '\uFFFC').join('') + segments[i].text.slice(0, offset);
  put(i, offset, offset + length, replacement);
  if (replacement !== '') return next;
  // One space: in the same segment first, then at the edge of a neighbour.
  const own = next[i].text, prev = next[i - 1], after = next[i + 1];
  let at = offset;
  if (own[at - 1] === ' ') { put(i, at - 1, at, ''); at--; }
  else if (own[at] === ' ') put(i, at, at + 1, '');
  else if (editable(prev) && prev.text.endsWith(' ')) put(i - 1, prev.text.length - 1, prev.text.length, '');
  else if (editable(after) && after.text.startsWith(' ')) put(i + 1, 0, 1, '');
  if (!/^\p{Lu}/u.test(matchedText) || !/(^|[.!?…]\S*\s+)["„“«(]*$/u.test(before)) return next;
  // The next word gets the capital letter. If a link follows, there is no safe fix.
  for (let k = i, from = at; k < next.length; k++, from = 0) {
    if (k > i && next[k].text !== '' && !editable(next[k])) return null;
    const m = /\S/.exec(next[k].text.slice(from));
    if (m) { const p = from + m.index; put(k, p, p + 1, next[k].text[p].toUpperCase()); return next; }
  }
  return next;
}
/** The writer without its waiting for the keyboard. `pause` is the wait before it reads each line again: the editor can overwrite a line after a write that succeeded. A note that is not open gives `closed`. An open note without the line, or with another text there, gives a skipped change. */
export function createWriter({ line, isOpen, pause = async () => {} }) {
  return {
    async apply(changes) {
      const r = { applied: 0, skipped: 0, unknown: 0, undo: [], closed: [] };
      for (const c of changes) {
        const open = isOpen(c.noteId), at = open ? line(c) : null;
        if (!open) r.closed.push(c);
        if (at?.segments === c.base && await at.write(c.next)) r.undo.push({ ...c, base: c.next, next: c.base }); else r.skipped += c.fixes;
      }
      if (r.undo.length) await pause();
      for (const c of r.undo) r[line(c)?.segments === c.base ? 'applied' : 'unknown'] += c.fixes;
      return r;
    },
  };
}
