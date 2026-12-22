// @ts-check
// Starts the worker and gives its answers. Null means that no answer came.

/** One request takes a few milliseconds. The limit includes the start of the worker and the reading of the rules. */
const LIMIT_MS = 5000;

/** @typedef {{ language: import('./words.js').Language } & ({ lines: { id: string, text: string }[] } | { note: import('./coderules/any.js').NoteLine[] })} Request some lines, or the whole note */
/** @typedef {{ n: number, rules: { id: string, group: string, title: string, message?: string, on: boolean }[] }} List each rule. title: the words of its pattern in quotation marks, or its message */
/** @typedef {{ n: number, matches: Record<string, import('./engine.js').Match[]>, failed: string[] }} Answer failed: the rules that threw an error */
/** state: what the user turned on or off, by the ID of a rule or a group. limits: what the user changed. @typedef {{ rules: Record<string, string>, groups: Record<string, string>, state: Record<string, boolean>, limits?: Partial<import('./limits.js').Limits> }} Config */
/** @typedef {{ setTimeout(fn: () => void, ms: number): any, clearTimeout(id: any): void }} Clock */

/** @param {{ start: () => Worker, clock: Clock }} options */
export function createWorkerClient({ start, clock }) {
  /** @type {Config} */
  let config;
  /** @type {Worker | null} */
  let worker = null;
  /** @type {{ n: number, timer: any, resolve: (answer: any) => void } | null} */
  let job = null;
  let count = 0;
  let stopped = false;
  /** @type {Promise<unknown>} */
  let last = Promise.resolve();

  /** @param {Answer | null} answer */
  const settle = (answer) => {
    clock.clearTimeout(job?.timer);
    job?.resolve(answer);
    job = null;
  };
  const end = () => {
    worker?.terminate();
    worker = null;
    settle(null);
  };
  /** @param {Request | { list: true }} request @returns {Promise<any>} */
  const send = (request) => new Promise((resolve) => {
    if (stopped) return resolve(null);
    job = { n: ++count, timer: clock.setTimeout(end, LIMIT_MS), resolve };
    try {
      if (!worker) {
        const own = worker = start();
        worker.onmessage = ({ data }) => { if (data.n === job?.n) settle(data); };
        // An error of an ended worker can still arrive. It must not end the next one.
        worker.onerror = () => { if (worker === own) end(); };
        worker.postMessage(config);
      }
      worker.postMessage({ ...request, n: count });
    } catch {
      end();
    }
  });

  return {
    /** Ends the worker, and the open request gets null. The next request starts a worker with `next`. @param {Config} next */
    configure(next) {
      config = next;
      end();
    },
    /** Starts a worker if none runs. One request runs at a time. Gives an Answer, or a List for `list`, or null. @param {Request | { list: true }} request @returns {Promise<any>} */
    check(request) {
      const answer = last.then(() => send(request));
      last = answer;
      return answer;
    },
    stop() {
      stopped = true;
      end();
    },
  };
}
