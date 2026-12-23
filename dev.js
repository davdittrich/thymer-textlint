// @ts-check
// npm run build writes dist/plugin.js. `node dev.js --check` compares it with a fresh build.
// npm run dev builds after each change in src/, rules/built/ or a plugin.* file, and loads the bundle into the plugin "Prose (test)" of the desktop app. After a change of a rule source, run npm run rules. After a change of rules/decisions.json, package.json, thymer-plugin.json or NOTICE.md, start it again.
import { mkdirSync, readFileSync, watch, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

/** The limit of Thymer for JavaScript, CSS and configuration together. */
export const LIMIT = 5 * 1024 * 1024;
const OUT = 'dist/plugin.js';
/** The same JavaScript or JSON without signs above U+00FF: one of them makes a browser keep the whole text with two bytes for each character. @param {string} text */
const oneByte = (text) => text.replace(/[^\x00-\xff]/g, (sign) => `\\u${sign.charCodeAt(0).toString(16).padStart(4, '0')}`);
const read = (/** @type {string} */ name) => readFileSync(new URL(name, import.meta.url), 'utf8');

/** @param {string} entry @param {import('esbuild').BuildOptions} [options] */
async function bundle(entry, options) {
  const { outputFiles } = await esbuild.build({
    absWorkingDir: fileURLToPath(new URL('.', import.meta.url)), entryPoints: [entry], bundle: true, format: 'iife', charset: 'utf8', write: false, ...options,
  });
  return /** @type {import('esbuild').OutputFile[]} */ (outputFiles)[0].text;
}

/** The files that Thymer installs, as text, and their size in bytes. @param {string} [installed] a test can build another version */
export async function build(installed = JSON.parse(read('package.json')).version) {
  const rules = (/** @type {string} */ name) => oneByte(JSON.stringify(JSON.parse(read(`rules/built/${name}.json`)).map((/** @type {any} */ { from, ...rule }) => rule)));
  const constants = {
    PROSE_WORKER: oneByte(await bundle('src/worker.js')),
    PROSE_RULES: { any: rules('any'), en: rules('en'), de: rules('de') },
    PROSE_GROUPS: JSON.parse(read('rules/decisions.json')).groups,
    PROSE_PANEL_CSS: read('src/panel.css'),
    PROSE_VERSION: installed,
  };
  const { version, homepage } = JSON.parse(read('thymer-plugin.json'));
  // An installed copy holds no other file, so the notices stand in the bundle.
  const notice = `Prose ${version}, GPL-3.0-or-later. ${homepage}/blob/main/NOTICE.md\n\n${read('NOTICE.md')}`.replaceAll('*/', '* /');
  const code = oneByte(await bundle('plugin.js', {
    globalName: 'plugins', // Thymer reads the class from this name
    keepNames: true,
    define: Object.fromEntries(Object.entries(constants).map(([name, value]) => [name, JSON.stringify(value)])),
    banner: { js: `/*\n${notice}*/` },
  }));
  const [conf, css] = [read('plugin.json'), read('plugin.css')];
  const size = Buffer.byteLength(code + css + conf);
  if (size > LIMIT) throw new Error(`the plugin has ${size} bytes, and the limit of Thymer is ${LIMIT}`);
  return { code, css, conf, size };
}

async function write() {
  const files = await build();
  mkdirSync(new URL('dist/', import.meta.url), { recursive: true });
  writeFileSync(new URL(OUT, import.meta.url), files.code);
  console.log(`${OUT}, plugin.css and plugin.json: ${files.size} of ${LIMIT} bytes`);
  return files;
}

async function dev() {
  const { connectDesktop, open } = await import('./test/live/run.js');
  const { loadPlugin } = await import('./test/live/plugin.js');
  const session = await open({ env: process.env, connect: () => connectDesktop(process.env) });
  let last = Promise.resolve();
  /** @type {any} */
  let timer;
  const load = () => {
    last = last.then(async () => {
      const { code, css, conf } = await write();
      await loadPlugin(session, { code, css, conf: JSON.parse(conf) });
      console.log('loaded into Thymer');
    }).catch((error) => console.error(error.message));
  };
  // An editor changes a file in several steps.
  const changed = () => { clearTimeout(timer); timer = setTimeout(load, 100); };
  for (const folder of ['src', 'src/coderules', 'rules/built']) watch(new URL(folder, import.meta.url), changed);
  watch(new URL('.', import.meta.url), (_, name) => { if (name && /^plugin\.(?:js|css|json)$/.test(name)) changed(); });
  load();
}

if (import.meta.main) {
  if (process.argv.includes('--check')) {
    if ((await build()).code !== read(OUT)) {
      console.error(`${OUT} is old: run npm run build`);
      process.exitCode = 1;
    }
  } else if (process.argv.includes('--once')) await write();
  else await dev();
}
