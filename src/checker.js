// @ts-check
// When a note is checked, and what its findings are. Text enters only through `read`.
import { buildChunks, mapMatches, parts, SEGMENT_MARK, segmentsEqual, TITLE } from 'thymer-languagetool/src/text.js';
import { detect } from './language.js';

/** An opened note waits, so a quick look at it starts no check. An edit waits longer, and later edits do not restart the wait. */
const OPENED_MS = 300;
const EDITED_MS = 1000;
/** The first lines are few, so an opened note soon shows findings at its top. */
const FIRST_LINES = 20;
const LINES = 200;
/** The stress test of the compiler covers lines up to this length. */
const MAX_LENGTH = 5000;
/** A line that hangs costs a time limit, so a note full of them costs about 20 seconds per check. */
const MAX_HUNG = 3;
/** The language of a shorter text can change with the next words, so it is not kept. */
const KEEP_LENGTH = 80;

/** @typedef {import('thymer-languagetool/src/text.js').Issue} Finding */
/**
 * skipped: the lines that are not checked. failedRules: the rules that threw an error. error: the text for `error`.
 * @typedef {{ kind: 'off' | 'checking' | 'done' | 'error', language: import('./words.js').Language,
 *   detail: { skipped: string[], failedRules: string[], error?: string } }} State
 */
/**
 * checked: `findings` belong to these segments. Until then, they are those of the text before.
 * @typedef {{ id: string, segments: import('thymer-languagetool/src/text.js').Segment[], chunk: import('thymer-languagetool/src/text.js').Chunk,
 *   checked: boolean, findings: Finding[] }} Line
 */
/**
 * lines: in the order of the note. language: of the last check. kept: the language that the text of the note decided.
 * run: the check that runs now. changed: the note must be read again.
 * @typedef {{ timer: any, lines: Map<string, Line>, language: import('./words.js').Language, kept: import('./words.js').Language,
 *   run: object | null, changed: boolean }} Note
 */

/** @param {Finding} a @param {Finding} b */
const equal = (a, b) => a.id === b.id && a.matchedText === b.matchedText && a.lineText === b.lineText && a.message === b.message
  && a.replacements.length === b.replacements.length && a.replacements.every((r, i) => r === b.replacements[i]);

/** LT also sets `fixable` for a match without a replacement. @param {Finding} f */
const hasFix = (f) => f.fixable && f.replacements.length > 0;

/**
 * `read` gives null if the note may not be checked, and throws if Thymer does not give it.
 * @param {{
 *   read: (noteId: string) => Promise<import('thymer-languagetool/src/text.js').NoteInput | null>,
 *   check: (request: import('./worker-client.js').Request) => Promise<import('./worker-client.js').Answer | null>,
 *   settings: () => { languages: import('./store.js').Entries['languages'], undecided: import('./store.js').Entries['general']['undecided'] },
 *   clock: import('./worker-client.js').Clock,
 *   onFindings: (noteId: string, findings: Finding[]) => void,
 *   onState: (noteId: string, state: State) => void,
 * }} deps
 */
export function createChecker({ read, check, settings, clock, onFindings, onState }) {
  /** The open notes. @type {Map<string, Note>} */
  const notes = new Map();
  /** The texts that got no answer. @type {Set<string>} */
  const hung = new Set();
  /** @param {Line} l */
  const skip = (l) => l.chunk.plainText.length > MAX_LENGTH || hung.has(l.chunk.plainText);
  /** @type {string[]} */
  let failedRules = [];

  /** Takes the lines of a note that was read. A line whose segments did not change stays the same object. @param {Note} note @param {import('thymer-languagetool/src/text.js').NoteInput} input */
  function update(note, input) {
    const before = note.lines;
    note.lines = new Map(parts(input).map((part) => {
      const old = before.get(part.id);
      if (old && segmentsEqual(old.segments, part.segments)) return [part.id, old];
      return [part.id, { ...part, chunk: buildChunks([part], Infinity).chunks[0], checked: false, findings: old?.findings ?? [] }];
    }));
  }

  /** The user decides, then the kept result, then the text without the title, then the setting. @param {string} noteId @param {Note} note */
  function decide(noteId, note) {
    const { languages, undecided } = settings();
    if (languages[noteId]) return languages[noteId];
    if (note.kept) return note.kept;
    const texts = [...note.lines.values()].filter((l) => l.id !== TITLE).map((l) => l.chunk.plainText);
    const found = detect(texts);
    if (texts.join('').replaceAll(SEGMENT_MARK, '').length >= KEEP_LENGTH) note.kept = found;
    return found ?? (undecided === 'ask' ? null : undecided);
  }

  /** @param {string} noteId @param {Note} note */
  async function run(noteId, note) {
    const mine = note.run = {};
    // A closed note, or a newer check of the note, makes this one old. An old check ignores each answer.
    const old = () => note.run !== mine;
    const show = () => {
      const all = [...note.lines.values()].flatMap((l) => (skip(l) ? [] : l.findings));
      onFindings(noteId, [...all.filter(hasFix), ...all.filter((f) => !hasFix(f))]);
    };
    const state = (/** @type {State['kind']} */ kind, /** @type {string} */ error = '') => onState(noteId, {
      kind, language: note.language, detail: { skipped: [...note.lines.values()].filter(skip).map((l) => l.id), failedRules, ...(error && { error }) },
    });
    /** Whether an answer came for this check. @param {Line[]} lines */
    const send = async (lines) => {
      const answer = await check({ language: note.language, lines: lines.map((l) => ({ id: l.id, text: l.chunk.plainText })) });
      if (old() || !answer) return false;
      failedRules = answer.failed;
      for (const line of lines) {
        // The card and the underlines recognise a finding by its object, so an equal one stays.
        line.findings = mapMatches(line.chunk, answer.matches[line.id], noteId, false).map((f) => line.findings.find((o) => equal(o, f)) ?? f);
        line.checked = true;
      }
      return true;
    };

    /** Finds the lines of a batch without an answer that are the cause. @param {Line[]} batch */
    const search = async (batch) => {
      const works = await send([]);
      if (old()) return;
      if (!works) throw new Error('The checker did not answer. The next edit or "Check this note" tries again.');
      for (const line of batch) {
        if (skip(line)) continue;
        const answered = await send([line]);
        if (old()) return;
        if (!answered) {
          hung.add(line.chunk.plainText);
          if (++count === MAX_HUNG) throw new Error('The check stopped after three lines without an answer. The next edit checks the other lines.');
        }
        show();
      }
    };

    clock.clearTimeout(note.timer);
    note.timer = null;
    let count = 0;
    try {
      note.changed = true;
      let size = FIRST_LINES;
      /** @type {Line[]} */
      let todo = [];
      while (note.changed || todo.length) {
        if (note.changed) {
          note.changed = false;
          const input = await read(noteId).catch((error) => {
            // After a new note, Thymer can fail to give it for a moment, and no event follows. So the check starts again below.
            note.changed = true;
            throw error;
          });
          if (old()) return;
          if (!input) {
            note.lines.clear();
            show();
            return state('off');
          }
          update(note, input);
          const language = decide(noteId, note);
          if (language !== note.language) {
            note.language = language;
            const lines = [...note.lines.values()];
            const shown = lines.some((l) => l.findings.length);
            for (const line of lines) Object.assign(line, { checked: false, findings: [] });
            if (shown) show();
          }
          todo = [...note.lines.values()].filter((l) => !l.checked && !skip(l));
          if (todo.length) state('checking');
          else show();
        }
        // An earlier batch can have found that a text hangs.
        const batch = todo.splice(0, size).filter((l) => !skip(l));
        if (!batch.length) continue;
        size = LINES;
        const answered = await send(batch);
        if (old()) return;
        if (answered) show();
        else await search(batch);
        if (old()) return;
      }
      state('done');
    } catch (error) {
      if (!old()) state('error', /** @type {Error} */ (error).message);
    } finally {
      if (!old()) {
        note.run = null;
        if (note.changed) touch(noteId);
      }
    }
  }

  /** The note was opened or edited. @param {string} noteId */
  function touch(noteId) {
    const known = notes.get(noteId);
    const note = known ?? { timer: null, lines: new Map(), language: null, kept: null, run: null, changed: false };
    notes.set(noteId, note);
    if (note.run) note.changed = true;
    else note.timer ??= clock.setTimeout(() => run(noteId, note), known ? EDITED_MS : OPENED_MS);
  }

  /** @param {string} noteId */
  const drop = (noteId) => {
    const note = notes.get(noteId);
    if (!note) return;
    clock.clearTimeout(note.timer);
    note.run = null;
    notes.delete(noteId);
  };
  return {
    touch,
    /** The note was closed. */
    drop,
    /** Checks all lines of the open notes at once, also the skipped ones, and decides their languages again. */
    refresh() {
      hung.clear();
      for (const [noteId, note] of notes) {
        note.kept = null;
        for (const line of note.lines.values()) line.checked = false;
        run(noteId, note);
      }
    },
    stop() {
      for (const noteId of notes.keys()) drop(noteId);
    },
  };
}
