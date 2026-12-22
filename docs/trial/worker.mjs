// PROTOTYPE, throwaway. The worker around the engine: one configuration, then batches.
import { createEngine, resolve } from './engine.mjs';
let engine, failed = [];
self.onmessage = ({ data }) => {
  if (data.rules) { failed = []; engine = createEngine({ language: 'en', ...data, onRun: (id) => postMessage({ running: id }), onFail: (id) => failed.push(id) }); return; }
  const answers = engine.lines(data.lines.map((l) => l.text)).map(resolve);
  postMessage({ n: data.n, matches: Object.fromEntries(data.lines.map((l, i) => [l.id, answers[i]])), failed });
};
