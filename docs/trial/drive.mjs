// PROTOTYPE, throwaway. Drives demo.html in a headless Chromium with an empty profile.
// Run: node docs/trial/drive.mjs <folder of thymer-languagetool>. It starts one browser for each part, at the same time.
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';
const here = import.meta.dirname, lt = path.resolve(process.argv[2] ?? path.join(here, '../../../thymer-languagetool'));
const CDP = createRequire(path.join(lt, 'package.json'))('chrome-remote-interface');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ttl-demo-')), part = process.argv[3], port = 9333 + Number(part ?? 0);
if (!part) { // the parent: run the parts and join their results
  const runs = ['1', '2', '3', '4'].map((n) => new Promise((done) => { const p = spawn(process.execPath, [import.meta.filename, lt, n]); let text = ''; for (const o of [p.stdout, p.stderr]) o.on('data', (d) => { text += d; }); p.on('close', (code) => done([code, text])); }));
  const all = await Promise.all(runs); console.log(all.map(([, t]) => t.trim()).join('\n')); fs.rmSync(profile, { recursive: true, force: true }); process.exit(all.some(([code]) => code) ? 1 : 0);
}
const chrome = spawn(process.env.CHROMIUM ?? 'chromium', ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', '--window-size=1200,800', 'about:blank'], { stdio: 'ignore' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms)); let c, bad = 0;
const ok = (name, pass, note = '') => { if (!pass) bad++; console.log(pass ? 'ok  ' : 'FAIL', name, note); };
try {
  for (let i = 0; !c && i < 50; i++) { try { c = await CDP({ port }); } catch { await wait(200); } }
  const { Page, Runtime, Input } = c; await Page.enable(); await Runtime.enable();
  Runtime.exceptionThrown(({ exceptionDetails: d }) => { bad++; console.log('PAGE ERROR', d.exception?.description ?? d.text); });
  const js = async (expression) => { const r = await Runtime.evaluate({ expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
  const until = async (e, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(e)) return Date.now() - t; await wait(25); } return -1; };
  const open = async () => { await Page.navigate({ url: pathToFileURL(path.join(here, 'demo.html')).href }); await until(`window.demo?.status() === 'done'`); };
  const move = (x, y) => Input.dispatchMouseEvent({ type: 'mouseMoved', x, y });
  const word = (id) => js(`(() => { const n = document.querySelector('[data-guid="${id}"] span').firstChild, i = n.data.indexOf('utilize'), r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 7); const b = r.getBoundingClientRect(); return { x: b.x + 10, y: b.y + b.height / 2, top: b.top, bottom: b.bottom }; })()`);
  const box = (q) => js(`(() => { const b = document.querySelector('${q}')?.getBoundingClientRect(); return b ? { top: b.top, bottom: b.bottom, left: b.left, right: b.right } : null; })()`);
  const point = async (id) => { await move(1, 1); await wait(400); const w = await word(id); await move(w.x, w.y); await wait(550); return w; };
  if (part === '1') {
  await open(); ok('worker from a Blob URL answers', (await js('demo.all().length')) === 6, `${await js('demo.all().length')} findings`);

  await js('demo.actions.scroll("l20")'); await point('l20'); await js('window.before = demo.all().find((f) => f.lineId === "l20"); demo.actions.editOther()');
  await until(`demo.status() === 'done'`); await wait(400);
  ok('A: LT card stays open too', Boolean(await box('.lt-card')));
  ok('A: same finding object after a check', await js('demo.all().includes(window.before)'));
  ok('A: our card stays open', Boolean(await box('.prose-card')));
  ok('A: only the changed line is sent', (await js('demo.sent()')) === 1, `${await js('demo.sent()')} of 40`);
  await js('demo.configure(); demo.check()'); await until(`demo.status() === 'done'`); await wait(200); ok('A: new settings send all lines, and the cards stay open', (await js('demo.sent()')) === 40 && Boolean(await box('.prose-card')) && Boolean(await box('.lt-card')));
  await js('demo.actions.editThis()'); await until(`demo.status() === 'done'`); await wait(100); ok('A: card closes when its word is gone', !(await box('.prose-card')));

  await open(); await js('demo.actions.goodOwn()'); await until(`demo.status() === 'done'`); const n = await js('demo.all().length');
  await js('demo.actions.hang()'); const ms = await until(`demo.status() === 'done'`);
  ok('B: hanging pattern is off, checking goes on', (await js('demo.own()[1].off === true && !demo.own()[0].off')) && (await js('demo.all().length')) === n - 1, `${ms} ms with a limit of 1000 ms; findings ${n} -> ${await js('demo.all().length')} (one line was replaced)`);

  await open(); await js('demo.actions.crash(); demo.actions.again()'); await until(`demo.status() === 'done'`); ok('C: works after one crash', (await js('demo.all().length')) === 6);
  const words = await js('demo.all().length'); await js('demo.actions.slowLine()'); const slow = await until(`demo.status() === 'done'`); ok('C: a line that hangs is skipped, the rest is checked', (await js('demo.all().length')) === words && (await js('demo.skipped.size')) === 1, `${slow} ms with a limit of 1000 ms`);
  await js('demo.actions.editOther()'); const again = await until(`demo.status() === 'done'`); ok('C: the next check costs nothing more', again < 500 && again >= 0, `${again} ms`);
  await js('demo.actions.breakWorker()'); ok('C: a worker that never answers stops the check', (await until(`demo.status() === 'stopped'`)) >= 0);
  await js('demo.actions.repair()'); ok('C: a new check starts it again', (await until(`demo.status() === 'done'`)) >= 0);

  }
  // Two cards that do not open in the usual order: our underline is longer, or LT's finding comes later.
  const spot = (id, w) => js(`(() => { const n = document.querySelector('[data-guid="${id}"] span').firstChild, i = n.data.indexOf('${w}'), r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + ${w.length}); const b = r.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, top: b.top, bottom: b.bottom }; })()`);
  const both = async (name, w) => { const a = await box('.lt-card'), b = await box('.prose-card'); ok(name, Boolean(a && b) && (a.bottom <= b.top + 1 || b.bottom <= a.top + 1) && (b.bottom <= w.top + 1 || b.top >= w.bottom - 1), `LT ${a ? 'open' : 'closed'}, ours ${b ? 'open' : 'closed'}`); };
  if (part === '2') {
  await open(); await js(`demo.lines.set('l20', 'In the middle we go in order to rest.'); demo.draw('l20'); demo.actions.scroll('l20'); demo.check()`); await until(`demo.status() === 'done'`);
  await move(1, 1); await wait(400); const inW = await spot('l20', 'in order'); const start = await js(`(() => { const n = document.querySelector('[data-guid="l20"] span').firstChild, i = n.data.indexOf('in order'), r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 2); const b = r.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
  await move(start.x, start.y); await wait(500); ok('D: nested, only ours is open on "in"', Boolean(await box('.prose-card')) && !(await box('.lt-card')));
  const order = await spot('l20', 'order'); await move(order.x, order.y); await wait(500); ok('D: nested, ours closes when LT opens', !(await box('.prose-card')) && Boolean(await box('.lt-card')));
  await move(order.x + 1, order.y); await wait(500); await both('D: nested, ours opens on the other side', inW);
  await js('demo.actions.editOther()'); await until(`demo.status() === 'done'`); await wait(200); await both('D: nested, both sides stay after a check', inW);
  await open(); await js('document.getElementById("lt").click(); demo.actions.scroll("l20")'); await point('l20'); ok('D: late, only ours is open', Boolean(await box('.prose-card')) && !(await box('.lt-card')));
  await js('document.getElementById("lt").click()'); await wait(100); const late = await word('l20'); await move(late.x + 1, late.y); await wait(500); ok('D: late, ours closes when LT opens', !(await box('.prose-card')) && Boolean(await box('.lt-card')));
  await move(late.x + 2, late.y); await wait(500); await both('D: late, ours opens on the other side', late);

  }
  if (part === '3') for (const [h, name] of [[800, 'window 800 px'], [420, 'window 420 px'], [260, 'window 260 px']]) {
    await c.Emulation.setDeviceMetricsOverride({ width: 1200, height: h, deviceScaleFactor: 1, mobile: false }); await open();
    for (const [id, place] of [['l20', 'middle'], ['l0', 'top'], ['l39', 'bottom']]) {
      await js(`demo.actions.scroll('${id}')`); const w = await point(id); const a = await box('.lt-card'), b = await box('.prose-card');
      const free = (r) => !r || r.bottom <= w.top + 1 || r.top >= w.bottom - 1; const apart = !a || !b || a.bottom <= b.top + 1 || b.bottom <= a.top + 1;
      ok(`D: ${name}, ${place}`, Boolean(a) && free(a) && free(b) && apart, `LT ${a && (a.top >= w.bottom - 1 ? 'below' : 'above')}, ours ${b ? (b.top >= w.bottom - 1 ? 'below' : 'above') : 'closed'}`);
      if (b && place === 'middle') { await move((b.left + 20), (b.top + b.bottom) / 2); await wait(600); ok(`D: ${name}, ours stays under the pointer, LT's closes`, Boolean(await box('.prose-card')) && !(await box('.lt-card')));
        const q = await js(`(() => { const r = document.querySelector('.prose-card button').getBoundingClientRect(); return { x: r.x + 5, y: r.y + 5 }; })()`); for (const type of ['mousePressed', 'mouseReleased']) await Input.dispatchMouseEvent({ type, ...q, button: 'left', clickCount: 1 }); await wait(300);
        ok(`D: ${name}, a click in our card replaces the word`, !(await js(`document.querySelector('[data-guid="l20"] span').textContent.includes('utilize')`))); }
    }
  }
  if (part === '4') {
  await open();
  ok('E: the panel uses its own styles', (await js(`getComputedStyle(demo.panelRoot().querySelector('input')).borderTopColor`)) === 'rgb(26, 115, 232)');
  ok('E: the styles of the panel stay in the panel', (await js(`getComputedStyle(document.getElementById('lt')).borderTopColor`)) !== 'rgb(26, 115, 232)');
  await js(`(() => { const i = demo.panelRoot().querySelector('input'); i.focus(); i.value = 'abc'; i.setSelectionRange(1, 2); demo.state(); })()`);
  ok('E: a redraw keeps the focus, the text and the caret', (await js(`(() => { const i = demo.panelRoot().activeElement; return i ? [i.name, i.value, i.selectionStart, i.selectionEnd].join() : 'no focus'; })()`)) === 'search,abc,1,2');
  await js('demo.state(); demo.state()'); ok('E: the styles are still there after two redraws', (await js(`getComputedStyle(demo.panelRoot().querySelector('input')).borderTopColor`)) === 'rgb(26, 115, 232)');
  ok('E: a note in the same panel element stays visible', (await js(`(() => { const p = document.createElement('p'); p.textContent = 'note'; document.getElementById('state').append(p); return p.getBoundingClientRect().height > 0; })()`)));
  ok('E: a second start uses the same shadow root', (await js(`(() => { const r = demo.panelRoot(); return demo.panelRoot() === r; })()`)));
  await open(); await js('document.getElementById("lt").click(); demo.actions.sameWord()'); await until(`demo.status() === 'done'`); await point('l0'); ok('F: with equal length, the card shows the finding with a fix', (await js(`document.querySelector('.prose-card')?.textContent.includes('simpler')`)) === true);
  await open(); await js('document.getElementById("lt").click()'); const w = await point('l0'); const b = await box('.prose-card'); ok('without LT our card opens alone, below', !(await box('.lt-card')) && b?.top >= w.bottom - 1);
  }
} finally { await c?.close(); chrome.kill(); await wait(500); fs.rmSync(profile, { recursive: true, force: true }); }
console.log(`part ${part}: ${bad ? `${bad} failed` : 'all passed'}`); process.exitCode = bad ? 1 : 0;
