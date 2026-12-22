// @ts-check
// When a note is checked, and what its findings are. Text enters only through `read`.
import { buildChunks, mapMatches, parts } from 'thymer-languagetool/src/text.js';

/** An opened note waits, so a quick look at it starts no check. */
const OPENED_MS = 300;

/** @typedef {import('thymer-languagetool/src/text.js').Issue} Finding */
/** @typedef {{ kind: 'checking' | 'done' | 'error', language: import('./words.js').Language, detail?: { error: string } }} State */

/**
 * @param {{
 *   read: (noteId: string) => Promise<import('thymer-languagetool/src/text.js').NoteInput | null>,
 *   check: (request: import('./worker-client.js').Request) => Promise<import('./worker-client.js').Answer | null>,
 *   clock: import('./worker-client.js').Clock,
 *   onFindings: (noteId: string, findings: Finding[]) => void,
 *   onState: (noteId: string, state: State) => void,
 * }} deps
 */
export function createChecker({ read, check, clock, onFindings, onState }) {
  /** The open notes and the timer of each. @type {Map<string, any>} */
  const notes = new Map();
  // shortcut: each note counts as English, because only English rules exist. ttl-zjn.7 decides the language.
  const language = 'en';

  /** @param {string} noteId */
  async function run(noteId) {
    const timer = notes.get(noteId);
    const closed = () => notes.get(noteId) !== timer;
    onState(noteId, { kind: 'checking', language });
    try {
      const note = await read(noteId);
      if (closed()) return;
      if (!note) throw new Error('Thymer did not give the note.');
      const chunks = parts(note).map((part) => ({ id: part.id, chunk: buildChunks([part], Infinity).chunks[0] }));
      const answer = await check({ language, lines: chunks.map(({ id, chunk }) => ({ id, text: chunk.plainText })) });
      if (closed()) return;
      if (!answer) throw new Error('The checker did not answer.');
      onFindings(noteId, chunks.flatMap(({ id, chunk }) => mapMatches(chunk, answer.matches[id], noteId, note.titleEditable)));
      onState(noteId, { kind: 'done', language });
    } catch (error) {
      if (!closed()) onState(noteId, { kind: 'error', language, detail: { error: /** @type {Error} */ (error).message } });
    }
  }

  /** @param {string} noteId */
  const drop = (noteId) => {
    clock.clearTimeout(notes.get(noteId));
    notes.delete(noteId);
  };
  return {
    /** The note was opened. @param {string} noteId */
    touch(noteId) {
      drop(noteId);
      notes.set(noteId, clock.setTimeout(() => run(noteId), OPENED_MS));
    },
    /** The note was closed. */
    drop,
    stop() {
      for (const noteId of notes.keys()) drop(noteId);
    },
  };
}
