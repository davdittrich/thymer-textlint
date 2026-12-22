// PROTOTYPE, throwaway. One request at a time. Null means: no answer, and no expression of the user was the cause. See check-lines.mjs for what follows.
// A worker starts only for a request. So one that fails at its start does not start again and again.
export function createWorkerClient({ start, limit = 5000, clock = globalThis, onOff }) {
  let config, worker, running, job, n = 0, tail = Promise.resolve(); const told = new Set();
  const stop = () => { if (worker) { worker.onmessage = worker.onerror = null; worker.terminate(); } worker = running = null; };
  const settle = (answer) => { if (!job) return; clock.clearTimeout(job.timer); const { resolve } = job; job = null; resolve(answer); };
  const off = (id, reason) => { if (told.has(id)) return; told.add(id); onOff(id, reason); };
  const receive = (data) => {
    if ('running' in data) { running = data.running; return; }
    if (data.n !== job?.n) return;
    for (const id of data.failed ?? []) if (config.own.some((o) => o.id === id)) off(id, 'unreadable');
    settle(data);
  };
  function post() {
    try { if (!worker) { worker = start(); worker.onmessage = ({ data }) => receive(data); worker.onerror = fail; worker.postMessage(config); } } catch { return fail(); }
    clock.clearTimeout(job.timer); job.n = ++n; job.timer = clock.setTimeout(fail, limit); worker.postMessage({ ...job.request, n });
  }
  function fail() {
    const id = running; stop();
    if (!id) return settle(null);
    config = { ...config, own: config.own.filter((o) => o.id !== id) };
    if (job) post(); // the same request again, without the expression: at most once per expression
    off(id, 'hung');
  }
  return {
    configure(next) { config = next; told.clear(); stop(); settle(null); },
    check(request) { const p = tail.then(() => new Promise((resolve) => { job = { request, resolve }; post(); })); tail = p.then(() => {}); return p; },
    crash() { fail(); }, // only for the demo
  };
}
