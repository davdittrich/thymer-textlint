// PROTOTYPE, throwaway. Which threshold decides the language of a note? English and German: LanguageTool's examples. Other languages: Wikipedia, any answer is wrong.
import fs from 'node:fs'; import { detect } from './language.mjs';
const dir = process.argv[2], pc = (a, b) => `${(100 * a / b).toFixed(1)}%`;
const LIMITS = [{ hits: 1, times: 1 }, { hits: 2, times: 2 }, { hits: 5, times: 2 }, { hits: 1, times: 1, share: 0.15 }, { hits: 1, times: 1, share: 0.2 }, { hits: 2, times: 2, share: 0.15 }, { hits: 2, times: 2, share: 0.2 }, { hits: 2, times: 2, share: 0.25 }];
const texts = Object.fromEntries(['de', 'en'].map((l) => [l, ['grammar', 'style'].flatMap((f) => JSON.parse(fs.readFileSync(`${dir}/${l}-${f}.ex.json`, 'utf8')).map((e) => e[2]))]));
for (const l of ['fr', 'es', 'nl', 'it', 'pt', 'sv']) texts[l] = fs.readFileSync(`${dir}/${l}.txt`, 'utf8').split(/\n|(?<=[.!?]) (?=\p{Lu})/u).filter((t) => t.length > 20);
console.log('language | sentences | ' + LIMITS.map((x) => `${x.hits}/${x.times}/${x.share ?? 0}`).join(' | ') + '   (hits/times/share; right, wrong)');
for (const l in texts) for (const size of [1, 2, 3, 20]) {
  const cells = LIMITS.map((limit) => { let right = 0, wrong = 0, all = 0; for (let i = 0; i + size <= texts[l].length; i += size, all++) { const d = detect(texts[l].slice(i, i + size), { share: 0, ...limit }); if (d === l) right++; else if (d) wrong++; } return `${'de en'.includes(l) ? pc(right, all) + ', ' : ''}${pc(wrong, all)}`; });
  console.log(l, '|', size, '|', cells.join(' | '));
}
