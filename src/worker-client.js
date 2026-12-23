// @ts-check
// Starts the worker and gives its answers. Null means that no answer came.

/** One request takes a few milliseconds. The limit includes the start of the worker and the reading of the rules. */
const LIMIT_MS = 5000;
/** A worker without a request for so long ends, because it holds about 85 MB. */
const REST_MS = 300000;

/** @typedef {{ language: import('./words.js').Language } & ({ lines: { id: string, text: string }[] } | { note: import('./coderules/any.js').NoteLine[] })} Request some lines, or the whole note */
/** @typedef {{ n: number, rules: { id: string, group: string, title: string, message?: string, on: boolean, ltOff: boolean }[] }} List each rule. ltOff: it is off because LT also reports it. title: the words of its pattern in quotation marks, or its message */
/** @typedef {{ n: number, matches: Record<string, import('./engine.js').Match[]>, failed: string[] }} Answer failed: the rules that threw an error */
/** state: what the user turned on or off, by the ID of a rule or a group. limits: what the user changed. own: the patterns of the user, also those that are off. ltOff: the rules that LT also reports are off. @typedef {{ rules: Record<string, string>, groups: Record<string, string>, state: Record<string, boolean>, own: import('./own.js').Own[], limits?: Partial<import('./limits.js').Limits>, ltOff: boolean }} Config */
/** @typedef {{ setTimeout(fn: () => void, ms: number): any, clearTimeout(id: any): void }} Clock */

/** onOff: this pattern of the user hung, or the engine cannot use it. The client reports each one once until `configure`. @param {{ start: () => Worker, clock: Clock, onOff: (id: string, reason: 'hung' | 'unreadable') => void }} options */
export function createWorkerClient({ start, clock, onOff }) {
  /** @type {Config} */
  let config;
  /** @type {Worker | null} */
  let worker = null;
  /** @type {{ n: number, timer: any, request: object, resolve: (answer: any) => void } | null} */
  let job = null;
  /** The expression of the user that the worker runs now. @type {string | null} */
  let running = null;
  /** The reported patterns. @type {Set<string>} */
  const told = new Set();
  /** Runs while the worker has no work. @type {any} */
  let rest = null;
  /** Whether the worker ended because it had no work, and the language of its last request. */
  let asleep = false;
  /** @type {import('./words.js').Language} */
  let language = null;
  /** Whether a rule threw an error in this worker. It stays off as long as the worker lives. */
  let broken = false;
  let count = 0;
  let stopped = false;
  /** @type {Promise<unknown>} */
  let last = Promise.resolve();

  /** @param {Answer | null} answer */
  const settle = (answer) => {
    clock.clearTimeout(job?.timer);
    job?.resolve(answer);
    job = null;
    if (worker && !broken) rest = clock.setTimeout(() => { terminate(); asleep = true; }, REST_MS);
  };
  const terminate = () => {
    clock.clearTimeout(rest);
    worker?.terminate();
    worker = null;
    running = null;
    asleep = broken = false;
  };
  const end = () => {
    terminate();
    settle(null);
  };
  /** @param {string} id @param {'hung' | 'unreadable'} reason */
  const report = (id, reason) => {
    if (told.has(id)) return;
    told.add(id);
    onOff(id, reason);
  };
  /** No answer came. If an expression of the user ran, it is the cause: the same request starts again without it. */
  const fail = () => {
    const id = running;
    if (!id || !job) return end();
    terminate();
    clock.clearTimeout(job.timer);
    config = { ...config, own: config.own.filter((o) => o.id !== id) };
    post(job);
    report(id, 'hung');
  };
  /** @param {any} data */
  const receive = (data) => {
    if ('running' in data) running = data.running;
    if (data.n !== job?.n) return;
    /** @type {string[]} */
    const failed = data.failed ?? [];
    broken ||= failed.length > 0;
    const own = failed.filter((id) => config.own.some((o) => o.id === id));
    settle(data.failed ? { ...data, failed: failed.filter((id) => !own.includes(id)) } : data);
    for (const id of own) report(id, 'unreadable');
  };
  /** Sends the open request, to a new worker if none runs. @param {NonNullable<typeof job>} open */
  const post = (open) => {
    clock.clearTimeout(rest);
    asleep = false;
    if ('language' in open.request) ({ language } = /** @type {Request} */ (open.request));
    open.n = ++count;
    open.timer = clock.setTimeout(fail, LIMIT_MS);
    try {
      if (!worker) {
        const mine = worker = start();
        // A message or an error of an ended worker can still arrive. It must not count for the next one.
        worker.onmessage = ({ data }) => { if (worker === mine) receive(data); };
        worker.onerror = () => { if (worker === mine) fail(); };
        worker.postMessage(config);
      }
      worker.postMessage({ ...open.request, n: open.n });
    } catch {
      end();
    }
  };
  /** @param {Request | { list: true }} request @returns {Promise<any>} */
  const send = (request) => new Promise((resolve) => {
    if (stopped) return resolve(null);
    job = { n: 0, timer: null, request, resolve };
    post(job);
  });

  /** Starts a worker if none runs. One request runs at a time. Gives an Answer, or a List for `list`, or null. @param {Request | { list: true }} request @returns {Promise<any>} */
  const check = (request) => {
    const answer = last.then(() => send(request));
    last = answer;
    return answer;
  };

  return {
    check,
    /** A check comes soon. A worker that ended without work starts now, because this takes longest on a slow computer. */
    wake() {
      if (asleep) check({ language, lines: [] });
      asleep = false;
    },
    /** Ends the worker, and the open request gets null. The next request starts a worker with `next`. @param {Config} next */
    configure(next) {
      config = next;
      told.clear();
      end();
    },
    stop() {
      stopped = true;
      end();
    },
  };
}
