// PROTOTYPE, throwaway. The language of a note, from frequent words. No word is in both lists.
export const LINK = '<seg/>';
const list = (s) => s.trim().split(/\s+/);
export const WORDS = {
  de: list(`der die das den dem des ein eine einen einem einer und oder aber auch noch nur nicht ist sind sein ihre haben hatte
wird wurde werden mit von zu zum zur auf für aus bei nach über unter vor durch gegen ohne um im beim vom als dass weil
wenn dann sich ich er sie es wir uns ihr mir mich kann können muss sehr wie wo hier dort diese dieser dieses jede alle
alles heute immer wieder zwischen bis dabei damit dazu doch schon seit sowie`),
  en: list(`the of and to a is it that for on are as with be at this have from or by not but what all were we when there can which
how out about many then them some would like into has more see people than been who find down did come made over only
very after our just think where much before too any same well must because here why my you your his her him she its
they i`),
};
/** A dot after these ends no sentence. A single capital is an initial, and in German a number with a dot is an ordinal. */
export const NO_END = {
  en: /(?:^|[\s(])(?:e\.g|i\.e|vs|cf|Dr|Mr|Mrs|Ms|Prof|St|No|Fig|approx|\p{Lu})\.$/u,
  de: /(?:^|[\s(])(?:z\.\s?B|d\.\s?h|u\.\s?a|z|d|u|o|i|bzw|ca|ggf|evtl|inkl|vgl|Dr|Prof|Nr|Str|Hr|Fr|St|Abs|Art|Mio|Mrd|\d{1,2}|\p{Lu})\.$/u,
};
const of = new Map(Object.entries(WORDS).flatMap(([l, ws]) => ws.map((w) => [w, l])));
/** The language with more common words than the other: at least `hits`, `times` as many, and this `share` of all words. The share keeps other languages out. */
export function detect(texts, { hits = 1, times = 1, share = 0.15 } = {}) {
  const n = { de: 0, en: 0 }; let all = 0;
  for (const t of texts) for (const [w] of t.replaceAll(LINK, ' ').toLowerCase().matchAll(/\p{L}+/gu)) { all++; if (of.has(w)) n[of.get(w)]++; }
  const [a, b] = n.de > n.en ? ['de', 'en'] : ['en', 'de'];
  return n[a] >= hits && n[a] > n[b] && n[a] >= times * n[b] && n[a] >= share * all ? a : null;
}
/** Who decides: the user's choice, the decision kept while the note is open, the text, the setting for undecided notes. Only a decision from 80 characters on is kept. */
export function decide({ choice, kept, texts, undecided = null }) {
  const found = choice ?? kept ?? detect(texts);
  return { language: found ?? undecided, keep: found && !choice && (kept || texts.join('').replaceAll(LINK, '').length >= 80) ? found : null };
}
// Java reads \b, \w and \W with all letters, JavaScript only with a-z. A range is enough for English and German,
// and compiles 10 times faster than \p{L}.
const W = 'A-Za-z0-9_\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u024F';
/** The bundle holds the short form. The engine calls this once for each expression. */
export const latin = (s) => { let out = '', set = false; for (let i = 0; i < s.length; i++) { const c = s[i], two = s.slice(i, i + 2);
  if (c === '\\') { i++; if (two === '\\W' && set) throw new SyntaxError('\\W inside brackets'); out += two === '\\b' && !set ? `(?:(?<=[${W}])(?![${W}])|(?<![${W}])(?=[${W}]))` : two === '\\w' ? (set ? W : `[${W}]`) : two === '\\W' ? `[^${W}]` : two; continue; }
  if (c === '[') set = true; if (c === ']') set = false;
  out += c; } return out; };
