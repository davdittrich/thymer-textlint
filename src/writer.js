// @ts-check
// The only way into a note: wait for a pause, compare the line, write it once, read it again. A revert is the same with the texts swapped.
import { segmentsEqual } from 'thymer-languagetool/src/text.js';

/** Typed text reaches the SDK up to a second after the last key, and Thymer reports no edit while the typing goes on. */
const IDLE_MS = 1500;
/** The editor can replace the text after a write that Thymer called a success. */
const AGAIN_MS = 500;

/** @typedef {import('thymer-languagetool/src/text.js').Segment[]} Segments */
/** base: the segments that the line must have. fixes: the number of findings. @typedef {{ noteId: string, lineId: string, base: Segments, next: Segments, fixes: number }} Change */
/**
 * The counts are findings. undo: the changes that restore the old text. closed: the changes of a note that is not open, which also count as skipped.
 * @typedef {{ applied: number, skipped: number, unknown: number, undo: Change[], closed: Change[] }} Result
 */

/**
 * idleFor: the time since the last key press, or the last edit of the line, in ms.
 * @param {{
 *   line: (change: Change) => Promise<{ segments: Segments, write: (segments: Segments) => Promise<boolean | 'timeout'> } | null>,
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
  const sleep = (/** @type {number} */ ms) => new Promise((resolve) => { timer = clock.setTimeout(() => resolve(undefined), ms); });
  const read = async (/** @type {Change} */ change) => {
    try {
      return await line(change);
    } catch {
      return null;
    }
  };

  /** @param {Change} change @returns {Promise<'closed' | 'skipped' | 'written' | 'unknown'>} */
  async function write(change) {
    const open = () => !stopped && isOpen(change.noteId);
    const left = () => IDLE_MS - idleFor(change.lineId);
    for (;;) {
      if (!open()) return 'closed';
      if (left() > 0) {
        await sleep(left());
        continue;
      }
      const at = await read(change);
      // Something happened during the reading, so the line can be old.
      if (left() > 0 || !open()) continue;
      if (!at || !segmentsEqual(at.segments, change.base)) return 'skipped';
      const answer = await at.write(change.next).catch(() => false);
      return answer === 'timeout' ? 'unknown' : answer ? 'written' : 'skipped';
    }
  }

  /** @param {Change[]} changes */
  async function run(changes) {
    /** @type {Result} */
    const result = { applied: 0, skipped: 0, unknown: 0, undo: [], closed: [] };
    /** @type {Change[]} */
    const written = [];
    for (const change of changes) {
      const how = await write(change);
      if (how === 'closed') result.closed.push(change);
      if (how === 'closed' || how === 'skipped') {
        result.skipped += change.fixes;
        continue;
      }
      if (how === 'written') written.push(change);
      else result.unknown += change.fixes;
      result.undo.push({ ...change, base: change.next, next: change.base });
    }
    if (written.length && !stopped) await sleep(AGAIN_MS);
    for (const change of written) {
      const at = await read(change);
      result[at && segmentsEqual(at.segments, change.next) ? 'applied' : 'unknown'] += change.fixes;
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
    stop() {
      stopped = true;
      clock.clearTimeout(timer);
    },
  };
}
