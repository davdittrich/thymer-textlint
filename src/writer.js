// @ts-check
// The only way into a note: wait for a pause, compare the line, write it once, read it again. A revert is the same with the texts swapped.
import { segmentsEqual } from 'thymer-languagetool/src/text.js';

/** Typed text reaches the SDK up to a second after the last key, and Thymer reports no edit while the typing goes on. */
export const IDLE_MS = 1500;
/** The editor can replace the text after a write that Thymer called a success. */
const AGAIN_MS = 500;
/** How often the writer waits so for the next report of its writes. 15 seconds, as for an answer of Thymer. */
const TRIES = 30;

/** @typedef {import('thymer-languagetool/src/text.js').Segment[]} Segments */
/** base: the segments that the line must have. fixes: the number of findings. @typedef {{ noteId: string, lineId: string, base: Segments, next: Segments, fixes: number }} Change */
/**
 * The counts are findings. undo: the changes that restore the old text. kept: the changes that can still work later, because the note is not open, or Thymer refused the write, did not answer or gave an error.
 * lost: the changes that bring back an edit that a write replaced. They are in `undo` too.
 * @typedef {{ applied: number, skipped: number, unknown: number, undo: Change[], kept: Change[], lost: Change[] }} Result
 */

/**
 * idleFor: the time since the last key press, or the last edit of the line, in ms.
 * @param {{
 *   line: (change: Change) => Promise<{ segments: Segments, write: (segments: Segments) => Promise<boolean | 'timeout'> } | 'timeout' | null>,
 *   isOpen: (noteId: string) => boolean,
 *   idleFor: (lineId: string) => number,
 *   clock: import('./worker-client.js').Clock,
 * }} deps
 */
export function createWriter({ line, isOpen, idleFor, clock }) {
  /** @type {Promise<unknown>} */
  let last = Promise.resolve();
  /** One call runs at a time, so one timer is enough. @type {any} */
  let timer = null;
  let stopped = false;
  /** The changes on their way, by line. edit: the text of an edit that Thymer got before the write, so the write replaced it. reported: Thymer reported the write. @type {Map<string, Change & { edit: Segments | null, reported: boolean }>} */
  const watched = new Map();
  const sleep = (/** @type {number} */ ms) => new Promise((resolve) => { timer = clock.setTimeout(() => resolve(undefined), ms); });
  const read = async (/** @type {Change} */ change) => {
    try {
      const at = await line(change);
      // Without its segments, nothing can be compared.
      return at && at !== 'timeout' && !at.segments ? 'error' : at;
    } catch {
      return 'error';
    }
  };

  /** ended: no further change can work now. silent: the write got no answer. unknown: it gave an error, but the line can have the new text. @param {Change} change @returns {Promise<'ended' | 'kept' | 'skipped' | 'written' | 'silent' | 'unknown'>} */
  async function write(change) {
    const open = () => !stopped && isOpen(change.noteId);
    const left = () => IDLE_MS - idleFor(change.lineId);
    for (;;) {
      if (!open()) return 'ended';
      if (left() > 0) {
        await sleep(left());
        continue;
      }
      const at = await read(change);
      if (at === 'timeout') return 'ended';
      // Something happened during the reading, so the line can be old.
      if (left() > 0 || !open()) continue;
      if (at === 'error') return 'kept';
      if (!at || !segmentsEqual(at.segments, change.base)) return 'skipped';
      watched.set(change.lineId, { ...change, edit: null, reported: false });
      try {
        const answer = await at.write(change.next);
        return answer === 'timeout' ? 'silent' : answer ? 'written' : 'kept';
      } catch {
        return 'unknown';
      }
    }
  }

  /** @param {Change[]} changes */
  async function run(changes) {
    /** @type {Result} */
    const result = { applied: 0, skipped: 0, unknown: 0, undo: [], kept: [], lost: [] };
    /** The changes of `undo` whose write had an answer. @type {Set<Change>} */
    const written = new Set();
    /** The rest of the list is not tried: its note is closed, or each call would wait 15 seconds too. */
    let ended = false;
    for (const change of changes) {
      /** @type {Awaited<ReturnType<typeof write>>} */
      // An error here came before the write. The changes before this one still need their way back.
      const how = ended ? 'ended' : await write(change).catch(() => 'kept');
      ended ||= how === 'ended' || how === 'silent';
      if (how === 'ended' || how === 'kept') result.kept.push(change);
      if (how !== 'written' && how !== 'silent' && how !== 'unknown') {
        result.skipped += change.fixes;
        watched.delete(change.lineId);
        continue;
      }
      const back = { ...change, base: change.next, next: change.base };
      if (how === 'written') written.add(back);
      result.undo.push(back);
    }
    const count = () => [...written].filter((back) => !watched.get(back.lineId)?.reported).length;
    let waits = count();
    for (let i = 0; written.size && !stopped && (i === 0 || i < TRIES && waits); i++) {
      await sleep(AGAIN_MS);
      const now = count();
      // With slow messages, Thymer reports a long list much later than it answers the writes.
      if (now < waits) i = 0;
      waits = now;
    }
    let silent = false;
    for (const back of result.undo) {
      /** @type {Awaited<ReturnType<typeof read>>} */
      const at = silent ? 'timeout' : await read(back);
      silent ||= at === 'timeout';
      const unread = at === 'timeout' || at === 'error';
      const there = Boolean(at && !unread && segmentsEqual(at.segments, back.base));
      const { edit = null, reported = false } = watched.get(back.lineId) ?? {};
      result[there && reported && written.has(back) ? 'applied' : 'unknown'] += back.fixes;
      watched.delete(back.lineId);
      // Without a reading, or after a write without an answer, the line can still have the text from before.
      if (unread || (at && !there && !written.has(back))) result.kept.push({ ...back, base: back.next, next: back.base });
      if (!edit || !(there || unread)) continue;
      back.next = edit;
      result.lost.push(back);
    }
    return result;
  }

  return {
    /** Writes the changes after all earlier calls, so two clicks never start from the same old text. @param {Change[]} changes */
    apply(changes) {
      const result = last.then(() => run(changes));
      last = result.catch(() => {});
      return result;
    },
    /** Tells the writer each text that Thymer reports for a line. The SDK has no write with a condition, so this alone shows a replaced edit. @param {string} lineId @param {Segments} segments */
    edited(lineId, segments) {
      const change = watched.get(lineId);
      if (!change || change.reported) return;
      change.reported = segmentsEqual(segments, change.next);
      if (!change.reported) change.edit = segmentsEqual(segments, change.base) ? null : segments;
    },
    stop() {
      stopped = true;
      clock.clearTimeout(timer);
    },
  };
}
