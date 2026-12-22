// PROTOTYPE, throwaway. Writes demo.html. Run: node docs/trial/build.mjs <folder of thymer-languagetool>
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const here = import.meta.dirname, lt = path.resolve(process.argv[2] ?? path.join(here, '../../../thymer-languagetool'));
const { build } = createRequire(path.join(lt, 'package.json'))('esbuild');
const bundle = async (file, define) => (await build({ entryPoints: [path.join(here, file)], bundle: true, format: 'iife', write: false, define, alias: { LT: lt } })).outputFiles[0].text;
const worker = await bundle('worker.mjs', {});
const page = await bundle('page.mjs', { PROSE_WORKER: JSON.stringify(worker), PROSE_PANEL_CSS: JSON.stringify(fs.readFileSync(path.join(here, 'panel.css'), 'utf8')) });
fs.writeFileSync(path.join(here, 'demo.html'), fs.readFileSync(path.join(here, 'page.html'), 'utf8').replace('/*BUNDLE*/', () => page.replaceAll('</script', '<\\/script')));
