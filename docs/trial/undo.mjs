// PROTOTYPE, throwaway. The lists that "Revert last change" uses. `apply` is the writer: `closed` holds the changes it left out because the note closed.
export function createUndo({ apply, isOpen, clock = globalThis, keep = 20, pause = 500 }) {
  const lists = []; let busy = false;
  /** The newest list of an open note. So a closed note keeps its list and blocks no other. */
  const newest = () => (busy ? -1 : lists.findLastIndex(([c]) => isOpen(c.noteId)));
  return {
    add(changes) { if (changes.length) { lists.push(changes); if (lists.length > keep) lists.shift(); } },
    /** The note that a click would change, or null: then the button is disabled. */
    next() { return lists[newest()]?.[0].noteId ?? null; },
    async revert() {
      const i = newest(); if (i < 0) return null;
      const list = lists[i]; busy = true;
      try { const r = await apply(list); const k = lists.indexOf(list); if (k >= 0) lists.splice(k, 1, ...(r.closed.length ? [r.closed] : [])); return r; }
      finally { clock.setTimeout(() => { busy = false; }, pause); }
    },
  };
}
