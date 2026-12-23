// @ts-check
// When a note is checked, and what its findings are. Text enters only through `read`.
import { applyFix, buildChunks, mapMatches, parts, proseLines, segmentsEqual, TITLE } from 'thymer-languagetool/src/text.js';
import { detect } from './language.js';
import { hyphens, prose, sentences } from './words.js';

/** An opened note waits, so a quick look at it starts no check. An edit waits longer, and later edits do not restart the wait. */
const OPENED_MS = 300;
const EDITED_MS = 1000;
/** The first lines are few, so an opened note soon shows findings at its top. */
const FIRST_LINES = 20;
const LINES = 200;
/** The most characters of a batch. A slow computer gets fewer: those that it read in this time by the measure of the last batch, far below the time limit of the worker. */
const BATCH_LENGTH = 1e5;
const BATCH_MS = 2000;
/** The stress test of the compiler covers lines up to this length. */
export const MAX_LENGTH = 5000;
/** A line that hangs costs a time limit, so a note full of them costs about 20 seconds per check. */
const MAX_HUNG = 3;
/** The language of a shorter text can change with the next words, so it is not kept. */
const KEEP_LENGTH = 80;
/** So many characters stand before and after a finding in the panel. */
const AROUND = 40;

/** around: the words before and after it in its line. @typedef {import('thymer-languagetool/src/text.js').Issue & { around: [string, string] }} Finding */
/** A finding with the replacement to make. Null: the finding has none, or a choice, so a bulk action skips it. @typedef {{ finding: Finding, replacement: string | null }} BulkPick */
/** level: the heading size, or 0. depth: the number of parents in the note. @typedef {import('thymer-languagetool/src/text.js').RawLine & { level: number, depth: number }} RawLine */
/** @typedef {import('thymer-languagetool/src/text.js').NoteInput & { lines: RawLine[] }} NoteInput */
/**
 * skipped: the lines that are not checked. failedRules: the rules that threw an error. noteRulesOff: the rules for the whole note got no answer. empty: no text was read besides the title.
 * error: the text for `error`.
 * @typedef {{ kind: 'off' | 'checking' | 'done' | 'error', language: import('./words.js').Language,
 *   detail: { skipped: string[], failedRules: string[], noteRulesOff: boolean, empty: boolean, error?: string } }} State
 */
/**
 * checked: `findings` belong to these segments. Until then, they are those of the text before. whole: the findings of the rules for the whole note.
 * @typedef {{ id: string, segments: import('thymer-languagetool/src/text.js').Segment[], chunk: import('thymer-languagetool/src/text.js').Chunk,
 *   checked: boolean, findings: Finding[], whole: Finding[] }} Line
 */
/**
 * raw: all lines that were read. lines: those with text and the title, in the order of the note. language: of the last check. kept: the language that the text of the note decided.
 * run: the check that runs now. changed: the note must be read again. done: the last state was "done".
 * @typedef {{ timer: any, raw: RawLine[], lines: Map<string, Line>, language: import('./words.js').Language, kept: import('./words.js').Language,
 *   run: object | null, changed: boolean, done: boolean }} Note
 */

/** @param {Finding} a @param {Finding} b */
const equal = (a, b) => a.id === b.id && a.matchedText === b.matchedText && a.lineText === b.lineText && a.message === b.message && a.shortMessage === b.shortMessage
  && a.around.join('\n') === b.around.join('\n') && a.replacements.length === b.replacements.length && a.replacements.every((r, i) => r === b.replacements[i]);

/** LT also sets `fixable` for a match without a replacement. @param {Finding} f */
export const hasFix = (f) => f.fixable && f.replacements.length > 0;

/** The finding marks only the first word of a sentence, a section or a note, so its text says nothing about it. @param {Finding} f */
export const isWhole = (f) => f.shortMessage === 'whole';

/** The key of a dismissal: the same text of the rule in the line. Copy of `ignoreKey` in LT's checker.js. @param {Finding} f */
export const dismissalKey = (f) => `${f.recordId}:${f.lineId ?? TITLE}:${f.ruleId}:${f.matchedText}`;

/** @typedef {import('thymer-languagetool/src/text.js').Segment} Segment */
/** @param {Segment | undefined} s @returns {s is Segment} */
const editable = (s) => Boolean(s && /^(?:text|bold|italic)$/.test(s.type) && typeof s.text === 'string');

/** The segments as Thymer stores them: without an empty text, and with neighbours of one type as one. Otherwise the line would look changed after the write. @param {Segment[]} segments */
function stored(segments) {
  /** @type {Segment[]} */
  const out = [];
  for (const s of segments) {
    const last = out.at(-1);
    if (editable(s) && editable(last) && last.type === s.type) out[out.length - 1] = { ...last, text: last.text + s.text };
    else if (!editable(s) || s.text !== '') out.push(s);
  }
  return out;
}

/** The place of a finding in the text of its line. @param {Line} line @param {Finding} finding */
const placeOf = ({ chunk }, { segmentIndex, offset }) => chunk.spans[/** @type {number} */ (segmentIndex)].start + offset;

/** The words around a finding, so the user can judge it without a jump. The place is that in the text of the line, because the finding counts equal texts only within a format. @param {Line} line @param {import('thymer-languagetool/src/text.js').Issue} issue @returns {[string, string]} */
function around({ chunk: { plainText, spans } }, { segmentIndex, offset, length }) {
  const start = (segmentIndex === null ? 0 : spans[segmentIndex].start) + offset;
  const [before, after] = [plainText.slice(0, start), plainText.slice(start + length)].map((text) => text.replaceAll('<seg/>', '…'));
  return [before.length > AROUND ? `…${before.slice(-AROUND).replace(/^\S*\s+/, '')}` : before, after.length > AROUND ? `${after.slice(0, AROUND).replace(/\s+\S*$/, '')}…` : after];
}

/**
 * The segments with the replacement, or null if there is no safe one. A deleted word also takes one space,
 * and gives its capital at the start of a sentence to the next word.
 * @param {Segment[]} segments those of the line, with the fixes after this one @param {Line} line @param {Finding} finding @param {string} replacement @param {import('./words.js').Language} language
 */
function fixed(segments, line, finding, replacement, language) {
  const next = applyFix(finding, replacement, segments);
  if (!next || replacement) return next;
  const i = /** @type {number} */ (finding.segmentIndex);
  let at = finding.offset;
  const cut = (/** @type {number} */ k, /** @type {number} */ from, text = '') => {
    next[k] = { ...next[k], text: next[k].text.slice(0, from) + text + next[k].text.slice(from + 1) };
  };
  const { text } = next[i];
  const [before, after] = [next[i - 1], next[i + 1]];
  if (text[at - 1] === ' ') cut(i, --at);
  else if (text[at] === ' ') cut(i, at);
  else if (at === 0 && editable(before) && before.text.endsWith(' ')) cut(i - 1, before.text.length - 1);
  else if (at === text.length && editable(after) && after.text.startsWith(' ')) cut(i + 1, 0);
  const place = placeOf(line, finding);
  const starts = sentences(line.chunk.plainText, language).some(({ words }) => words.find((w) => !/^["“”„«»'‘’([]$/.test(w.text))?.start === place);
  if (!starts || !/^\p{Lu}/u.test(finding.matchedText)) return next;
  for (let k = i; k < next.length; k++, at = 0) {
    if (!editable(next[k])) return null;
    const word = /\S+/.exec(next[k].text.slice(at));
    if (!word) continue;
    // "iPhone" keeps its form, and so does "src/a.js", or "src/lib", which can be a path.
    if (word[0] === word[0].toLowerCase() && prose(word[0])[0] && !word[0].includes('/')) cut(k, at + word.index, word[0][0].toUpperCase());
    break;
  }
  return next;
}

/**
 * The change that makes these fixes in one line, or null. The last fix comes first, so the places of the others stay right.
 * It leaves out a fix that overlaps the one after it. The engine judged each fix with the old words around it, so a deleted word
 * and a fix beside it do not go together either: "an extremely approximate value" would become "an rough value".
 * @param {Line} line @param {{ finding: Finding, replacement: string }[]} picks @param {import('./words.js').Language} language
 * @returns {import('./writer.js').Change | null}
 */
function changeOf(line, picks, language) {
  let next = line.segments;
  let fixes = 0;
  /** The fix that was made last. @type {{ start: number, replacement: string } | null} */
  let after = null;
  for (const { finding, replacement } of [...picks].sort((a, b) => placeOf(line, b.finding) - placeOf(line, a.finding))) {
    const start = placeOf(line, finding);
    const end = start + finding.length;
    if (after && (end > after.start || ((!replacement || !after.replacement) && !/[\p{L}\p{N}]/u.test(line.chunk.plainText.slice(end, after.start))))) continue;
    const made = fixed(next, line, finding, replacement, language);
    if (!made) continue;
    next = made;
    after = { start, replacement };
    fixes++;
  }
  return fixes ? { noteId: picks[0].finding.recordId, lineId: line.id, base: line.segments, next: stored(next), fixes } : null;
}

/**
 * `read` gives null if the note may not be checked, and throws if Thymer does not give it. `wake` hears that a check comes soon.
 * @param {{
 *   read: (noteId: string) => Promise<NoteInput | null>,
 *   check: (request: import('./worker-client.js').Request) => Promise<import('./worker-client.js').Answer | null>,
 *   settings: () => Pick<import('./store.js').Entries, 'languages' | 'allowed' | 'dismissed'> & Pick<import('./store.js').Entries['general'], 'checking' | 'undecided'>,
 *   wake?: () => void, now?: () => number,
 *   clock: import('./worker-client.js').Clock,
 *   onFindings: (noteId: string, findings: Finding[]) => void,
 *   onState: (noteId: string, state: State) => void,
 * }} deps
 */
export function createChecker({ read, check, wake = () => {}, settings, clock, now = () => Date.now(), onFindings, onState }) {
  /** The open notes. @type {Map<string, Note>} */
  const notes = new Map();
  /** The texts that got no answer. @type {Set<string>} */
  const hung = new Set();
  /** The notes whose rules for the whole note got no answer. @type {Set<string>} */
  const hungNotes = new Set();
  /** @param {string} text */
  const skipText = (text) => text.length > MAX_LENGTH || hung.has(text);
  /** @param {Line} l */
  const skip = (l) => skipText(l.chunk.plainText);
  /** @type {string[]} */
  let failedRules = [];
  /** The most characters of the next batch on this computer. */
  let most = BATCH_LENGTH;

  /** Takes the lines of a note that was read. A line whose segments did not change stays the same object. @param {Note} note @param {NoteInput} input */
  function update(note, input) {
    const before = note.lines;
    note.raw = input.lines;
    note.lines = new Map(parts(input).map((part) => {
      const old = before.get(part.id);
      if (old && segmentsEqual(old.segments, part.segments)) return [part.id, old];
      return [part.id, { ...part, chunk: buildChunks([part], Infinity).chunks[0], checked: false, findings: old?.findings ?? [], whole: old?.whole ?? [] }];
    }));
  }

  /** All lines of the note, as src/coderules/any.js needs them. @param {RawLine[]} raw @returns {import('./coderules/any.js').NoteLine[]} */
  function wholeNote(raw) {
    const prose = new Set(proseLines(raw));
    return raw.map((line) => {
      const { id, type, level, depth, segments } = line;
      if (type !== 'empty' && !prose.has(line)) return { id, type, level, depth, text: null, bold: [] };
      const { plainText, spans } = buildChunks([{ id, segments: type === 'empty' ? [] : segments }], Infinity).chunks[0];
      if (skipText(plainText)) return { id, type, level, depth, text: null, bold: [], skipped: true };
      return { id, type, level, depth, text: plainText, bold: spans.filter((_, i) => segments[i].type === 'bold').map(({ start, end }) => [start, end]) };
    });
  }

  /** The user decides, then the kept result, then the text without the title, then the setting. @param {string} noteId @param {Note} note */
  function decide(noteId, note) {
    const { languages, undecided } = settings();
    if (languages[noteId]) return languages[noteId];
    if (note.kept) return note.kept;
    const texts = [...note.lines.values()].filter((l) => l.id !== TITLE).map((l) => l.chunk.plainText);
    const found = detect(texts);
    if (texts.flatMap(prose).join('').length >= KEEP_LENGTH) note.kept = found;
    return found ?? (undecided === 'ask' ? null : undecided);
  }

  /** Passes the findings of the note that the user did not hide. @param {string} noteId @param {Note} note */
  function pass(noteId, note) {
    const { allowed, dismissed } = settings();
    // The rules find a word in each of its forms, so an allowed word counts in each of them.
    const form = (/** @type {string} */ text) => hyphens(text.normalize());
    const [words, keys] = [new Set(allowed.map(form)), new Set(dismissed)];
    const all = [...note.lines.values()].flatMap((l) => (skip(l) ? [] : [...l.findings, ...l.whole])).filter((f) => (isWhole(f) || !(words.size && words.has(form(f.matchedText)))) && !(keys.size && keys.has(dismissalKey(f))));
    onFindings(noteId, [...all.filter(hasFix), ...all.filter((f) => !hasFix(f))]);
  }

  /** @param {string} noteId @param {Note} note */
  async function run(noteId, note) {
    const mine = note.run = {};
    // A closed note, or a newer check of the note, makes this one old. An old check ignores each answer.
    const old = () => note.run !== mine;
    const show = () => pass(noteId, note);
    const state = (/** @type {State['kind']} */ kind, /** @type {string} */ error = '') => {
      note.done = kind === 'done';
      onState(noteId, {
        kind, language: note.language, detail: { skipped: [...note.lines.values()].filter(skip).map((l) => l.id), failedRules, noteRulesOff: hungNotes.has(noteId), empty: ![...note.lines.keys()].some((id) => id !== TITLE), ...(error && { error }) },
      });
    };
    /** Whether an answer came for this check. @param {Line[]} lines */
    const send = async (lines) => {
      const start = now();
      const answer = await check({ language: note.language, lines: lines.map((l) => ({ id: l.id, text: l.chunk.plainText })) });
      const length = lines.reduce((n, l) => n + l.chunk.plainText.length, 0);
      if (length) most = Math.min(BATCH_LENGTH, Math.max(MAX_LENGTH, length * BATCH_MS / (now() - start)));
      if (old() || !answer) return false;
      failedRules = answer.failed;
      for (const line of lines) {
        line.findings = found(line, answer, line.findings);
        line.checked = true;
      }
      return true;
    };
    /** The findings of a line. The card and the underlines recognise a finding by its object, so an equal one stays. @param {Line} line @param {import('./worker-client.js').Answer} answer @param {Finding[]} before */
    const found = (line, answer, before) => mapMatches(line.chunk, answer.matches[line.id] ?? [], noteId, false).map((issue) => {
      const f = { ...issue, around: around(line, issue) };
      return before.find((o) => equal(o, f)) ?? f;
    });
    /** Throws if the worker does not answer an empty request either. */
    const works = async () => {
      state('checking');
      if (!await send([]) && !old()) throw new Error('The checker did not answer. The next edit or "Check this note" tries again.');
    };
    /** Runs the rules for the whole note. */
    const checkWhole = async () => {
      if (hungNotes.has(noteId)) return;
      const answer = await check({ language: note.language, note: wholeNote(note.raw) });
      if (old()) return;
      if (answer) failedRules = answer.failed;
      else {
        await works();
        if (old()) return;
        hungNotes.add(noteId);
      }
      let changed = false;
      for (const line of note.lines.values()) {
        const whole = answer ? found(line, answer, line.whole) : [];
        changed ||= whole.length !== line.whole.length || whole.some((f, i) => f !== line.whole[i]);
        line.whole = whole;
      }
      if (changed) show();
    };

    /** Finds the lines of a batch without an answer that are the cause. @param {Line[]} batch */
    const search = async (batch) => {
      await works();
      if (old()) return;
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
      for (;;) {
        if (note.changed) {
          note.changed = false;
          /** @type {NoteInput | null} */
          let input;
          try {
            input = await read(noteId);
            if (old()) return;
            if (input) update(note, input);
          } catch (error) {
            // After a new note, Thymer can fail to give it for a moment, and no event follows. So the check starts again below.
            note.changed = true;
            // Never the message of the error, because it can hold text of the note.
            console.warn(`Prose could not read a note: ${/** @type {Error | null} */ (error)?.name}`);
            throw new Error('Thymer did not give the note. Try again.');
          }
          if (!input) {
            note.lines.clear();
            show();
            return state('off');
          }
          const language = decide(noteId, note);
          if (language !== note.language) {
            note.language = language;
            const lines = [...note.lines.values()];
            const shown = lines.some((l) => l.findings.length || l.whole.length);
            for (const line of lines) Object.assign(line, { checked: false, findings: [], whole: [] });
            if (shown) show();
          }
          todo = [...note.lines.values()].filter((l) => !l.checked && !skip(l));
          // The check of an edit is short, so the panel keeps the number of findings.
          if (!todo.length) show();
          else if (!note.done || todo.length > FIRST_LINES || todo.length === note.lines.size) state('checking');
        }
        // An earlier batch can have found that a text hangs.
        let [count, length] = [0, 0];
        while (count < Math.min(size, todo.length) && (length += todo[count].chunk.plainText.length) <= most) count++;
        const batch = todo.splice(0, count).filter((l) => !skip(l));
        if (!batch.length) {
          if (todo.length) continue;
          await checkWhole();
          if (old()) return;
          if (note.changed) continue;
          break;
        }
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

  /** The note was opened or edited. now: the check does not wait. @param {string} noteId @param {{ now?: boolean }} [options] */
  function touch(noteId, { now = false } = {}) {
    const known = notes.get(noteId);
    const note = known ?? { timer: null, raw: [], lines: new Map(), language: null, kept: null, run: null, changed: false, done: false };
    notes.set(noteId, note);
    // The panel shows the note while its first check waits.
    if (!known) onState(noteId, { kind: settings().checking ? 'checking' : 'off', language: null, detail: { skipped: [], failedRules: [], noteRulesOff: false, empty: true } });
    if (note.run) note.changed = true;
    else if (now) run(noteId, note);
    else if (note.timer === null) {
      note.timer = clock.setTimeout(() => run(noteId, note), known ? EDITED_MS : OPENED_MS);
      wake();
    }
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
    /**
     * The changes that make these fixes, one for each line, from the segments of the last check. The writer compares them with the line.
     * skipped: the number of findings without a safe fix, or whose text changed, or whose fix does not go together with another one.
     * @param {BulkPick[]} picks
     */
    plan(picks) {
      /** @type {Map<Line, { language: import('./words.js').Language, picks: { finding: Finding, replacement: string }[] }>} */
      const lines = new Map();
      for (const { finding, replacement } of picks) {
        const note = notes.get(finding.recordId);
        const line = note?.lines.get(finding.lineId ?? TITLE);
        if (replacement === null || !note || !line?.checked || !line.findings.includes(finding) || !hasFix(finding)) continue;
        const known = lines.get(line);
        if (known) known.picks.push({ finding, replacement });
        else lines.set(line, { language: note.language, picks: [{ finding, replacement }] });
      }
      const changes = [...lines].flatMap(([line, { language, picks }]) => changeOf(line, picks, language) ?? []);
      return { changes, skipped: picks.length - changes.reduce((n, c) => n + c.fixes, 0) };
    },
    /** Checks all lines of the open notes at once, also the skipped ones, and decides their languages again. */
    refresh() {
      hung.clear();
      hungNotes.clear();
      for (const [noteId, note] of notes) {
        note.kept = null;
        for (const line of note.lines.values()) line.checked = false;
        run(noteId, note);
      }
    },
    /** A dismissal or an allowed word changed: passes the findings of the last check again. */
    filter() {
      for (const [noteId, note] of notes) pass(noteId, note);
    },
    stop() {
      for (const noteId of notes.keys()) drop(noteId);
    },
  };
}
