// @ts-check
// Finds slow rules: each expression alone, and each complete rule through the real engine, on lines of 5,000 characters without a sentence end.
// The work runs in a separate thread, because an expression that hangs can only be ended from outside.
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { MAX_LENGTH } from '../src/checker.js';

/** What a rule may need for one line, or for one note, in ms. */
const LIMIT = 100;
/** Without an answer for one text in this time, the thread ends. In ms. */
const HANGS = 2000;
const NOTE = 500;
/** So many threads try the rules. Half of the processor stays free, so the times stay right. */
const LANES = Math.max(1, Math.min(8, availableParallelism() >> 1));
const ENGINE = new URL('../src/engine.js', import.meta.url).href;

/** @typedef {any} Rule a built rule, also with fields that the engine learns with a later source */
/** @typedef {{ rule?: Rule, expression?: { source: string, flags: string }, language?: 'en' | 'de' | null, texts: string[], engine: string }} Job */
/** @typedef {{ worst?: number, error?: string }} Answer worst: after the last text, in ms. An empty answer: one text is done */
/** @typedef {{ slow: boolean, problem: string }} Problem slow: a time failure, not an error */

const fill = (/** @type {string} */ part) => part.repeat(Math.ceil(MAX_LENGTH / part.length)).slice(0, MAX_LENGTH);
const SENTENCE_END = /[.!?…]/;
/** Marks that open or close something, and the simplest words. The prototype lacked the opening quotation marks: a rule can start again at each of them. */
const BASE = ['a', 'A', '1', '-', 'a ', '1,', 'a, ', 'was ', 'was quickly ', ...'„“”"\'‘«»‹›()[]{}', '( ', '()', '„“'];

/** The words and signs in an expression, without its operators. @param {string} source @returns {string[]} */
const literals = (source) => [...new Set(source.replace(/\\[a-zA-Z](\{[^}]*\})?/g, ' ').replace(/[\\()[\]{}|?*+^$]/g, ' ').match(/[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu) ?? [])].slice(0, 12);

/** One word that fits a position. @param {any} position @returns {string} */
export function wordOf(position) {
  if (typeof position === 'string') return position;
  const tests = position.word ?? [];
  return tests.find((/** @type {any} */ t) => typeof t === 'string') ?? tests.flatMap((/** @type {any} */ t) => t.is ?? (t.re ? literals(t.re) : []))[0] ?? (tests[0]?.at ? '' : 'a');
}

/** All expressions of a rule. One in a position must fit a whole word. @param {Rule} rule @returns {{ source: string, flags: string }[]} */
function expressionsOf(rule) {
  const flags = (/** @type {{ case?: boolean }} */ item) => (item.case ? 'gu' : 'giu');
  if (rule.line !== undefined) return [rule.line, ...(rule.not ?? [])].map((source) => ({ source, flags: flags(rule) }));
  return [...(rule.pattern ?? []), ...(rule.not ?? []).flat()].flatMap((p) => ['word', 'but', 'before', 'after'].flatMap((field) => p[field] ?? []))
    .filter((test) => test.re !== undefined).map((test) => ({ source: `^(?:${test.re})$`, flags: flags(test) }));
}

/** @param {string} source */
function expressionTexts(source) {
  const signs = literals(source);
  // The last sign fits almost no expression, so each one must try all its ways.
  return [...new Set([...BASE, ' ', ...signs, ...signs.map((s) => `${s} `), `${signs.join(' ')} `, signs.join('')])].filter(Boolean).map((part) => `${fill(part).slice(0, -1)}\u0001`);
}

/** Lines that repeat the words of a rule: all in a row, each one alone, and the first ones many times before the next one. @param {Rule} rule @returns {string[]} */
export function stressTexts(rule) {
  const parts = new Set(rule.code ? BASE : ['„', '“']);
  for (const pattern of rule.code || rule.line !== undefined ? [] : [rule.pattern, ...(rule.not ?? [])]) {
    const words = pattern.map(wordOf).filter((/** @type {string} */ w) => w && !SENTENCE_END.test(w));
    if (!words.length) continue;
    parts.add(`${words.join(' ')} `);
    for (const word of words) parts.add(`${word} `);
    for (let i = 1; i < words.length; i++) parts.add(`${`${words.slice(0, i).join(' ')} `.repeat(9)}${words[i]} `);
  }
  return [...parts].map(fill);
}

/**
 * The rules above the limit, and those that threw an error. The key of `rules` is the language, and a neutral rule runs in each.
 * @param {Record<'any' | 'en' | 'de', Rule[]>} rules @param {string} [engine] the address of the engine
 * @returns {Promise<{ id: string, problem: string }[]>}
 */
export async function slowRules(rules, engine = ENGINE) {
  const todo = Object.entries(rules).flatMap(([file, list]) => list.map((rule) => ({ file, rule })));
  /** What is wrong with each of these rules, by its place, or nothing if it is good. @param {typeof todo} list @param {number} lanes */
  const pass = async (list, lanes) => {
    /** @type {Problem[]} */
    const problems = [];
    // All lanes take from the same list.
    const queue = list.entries();
    await Promise.all(Array.from({ length: Math.min(lanes, list.length) }, () => tryRules(queue, problems, engine)));
    return problems;
  };
  const first = await pass(todo, LANES);
  // The threads slow each other, so a slow rule gets a second try alone. An error stays.
  const again = todo.filter((_, i) => first[i]?.slow);
  const second = await pass(again, 1);
  return todo.flatMap((item, i) => {
    const found = first[i]?.slow ? second[again.indexOf(item)] : first[i];
    return found ? [{ id: item.rule.id, problem: found.problem }] : [];
  });
}

/** One lane: a thread that tries the next rule until none is left. @param {Iterable<[number, { file: string, rule: Rule }]>} queue @param {Problem[]} problems @param {string} engine */
async function tryRules(queue, problems, engine) {
  /** @type {Worker | undefined} */
  let worker;
  /** Takes the next message of the thread. @type {(message: Answer) => void} */
  let onAnswer;
  const startWorker = () => {
    const thread = new Worker(new URL(import.meta.url));
    // A thread that was given up can still have sent something.
    thread.on('message', (message) => thread === worker && onAnswer(message));
    return thread;
  };
  /** The time of the slowest text, in ms, or what went wrong. @param {Job} job @returns {Promise<number | string>} */
  const run = (job) => new Promise((resolve) => {
    const thread = worker ??= startWorker();
    /** @type {NodeJS.Timeout} */
    let timer;
    onAnswer = ({ worst, error }) => {
      clearTimeout(timer);
      if (error !== undefined) resolve(`gives the error "${error}"`);
      else if (worst !== undefined) resolve(worst);
      else {
        timer = setTimeout(async () => {
          worker = undefined;
          await thread.terminate();
          resolve(Infinity);
        }, HANGS);
      }
    };
    onAnswer({});
    thread.postMessage(job);
  });

  for (const [at, { file, rule }] of queue) {
    const languages = /** @type {('en' | 'de' | null)[]} */ (file === 'any' ? [null, 'en', 'de'] : [file]);
    const expressions = expressionsOf(rule);
    const texts = [...stressTexts(rule), ...expressions.flatMap((e) => expressionTexts(e.source)).filter((t) => !SENTENCE_END.test(t))];
    /** @type {Job[]} */
    const jobs = [...expressions.map((expression) => ({ expression, texts: expressionTexts(expression.source), engine })), ...languages.map((language) => ({ rule, language, texts, engine }))];
    for (const job of jobs) {
      const result = await run(job);
      if (typeof result === 'number' && result <= LIMIT) continue;
      const what = job.expression ? `${rule.id}, expression ${job.expression.source},` : rule.id;
      const time = result === Infinity ? `gives no answer in ${HANGS} ms` : `needs ${Math.round(Number(result))} ms`;
      problems[at] = { slow: typeof result === 'number', problem: `${what} ${typeof result === 'number' ? time : result}` };
      break;
    }
  }
  await worker?.terminate();
}

if (!isMainThread) {
  const port = /** @type {import('node:worker_threads').MessagePort} */ (parentPort);
  port.on('message', async (/** @type {Job} */ { rule, expression, language = null, texts, engine }) => {
    try {
      /** @type {(text: string, type: string) => unknown} */
      let check;
      if (expression) {
        const re = new RegExp(expression.source, expression.flags);
        check = (text) => [...text.matchAll(re)];
      } else {
        const { createEngine } = await import(engine);
        const { lines, note } = createEngine({ rules: [rule], groups: {}, language, onFail: () => { throw new Error('the engine cannot run it'); } });
        const noteOf = (/** @type {string} */ text, /** @type {string} */ type) => Array.from({ length: NOTE }, (_, i) => ({ id: String(i), type, level: Number(type === 'heading'), depth: 0, text, bold: [] }));
        check = rule.scope === 'note' ? (text, type) => note(noteOf(text, type)) : (text) => lines([text]);
      }
      let worst = 0;
      // A rule for the whole note can read only one type of line. The text of another rule has no type.
      for (const [text, type] of texts.flatMap((t) => (rule?.scope === 'note' ? ['heading', 'text', 'ulist'] : ['']).map((kind) => [t, kind]))) {
        const time = () => {
          const start = performance.now();
          check(text, type);
          return performance.now() - start;
        };
        let ms = time();
        // Another program can slow one run.
        if (ms > LIMIT) ms = Math.min(ms, time());
        worst = Math.max(worst, ms);
        port.postMessage({});
        if (worst > LIMIT) break;
      }
      port.postMessage({ worst });
    } catch (error) {
      port.postMessage({ error: /** @type {Error} */ (error).message });
    }
  });
}
