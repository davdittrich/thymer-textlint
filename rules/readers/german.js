// @ts-check
// The German sources that are neither a word list of JavaScript nor GNU Diction. It reads them as text and never runs them.

/** The two lists of phrases of text-cli. The name of the check is the name of the list. */
const LISTS = { filler: 'deFillers', bureaucratic: 'deBureaucratic' };

/** The phrases and remarks of a list in rules_de.go. @param {string} code @param {string} name @returns {string[][]} */
function phrases(code, name) {
  const block = code.match(new RegExp(`^\\t${name} += newPhraseMap\\(map\\[string\\]string\\{\\n(.*?)\\n\\t\\}\\)$`, 'ms'))?.[1];
  if (block === undefined) throw new Error(`no list "${name}"`);
  return block.split('\n').map((line) => {
    const pair = line.match(/^\t\t"([^"\\]+)": +"([^"\\]+)",$/);
    if (!pair) throw new Error(`"${name}" holds more than pairs of texts`);
    return pair.slice(1);
  });
}

/** @param {Record<string, string>} files path -> text @param {{ name: string }} source @returns {import('./lists.js').Read} */
export function read(files, { name }) {
  const [code] = Object.values(files);
  const rules = Object.entries(LISTS).flatMap(([list, variable]) => phrases(code, variable).map(([pattern, remark]) => ({
    from: [`${name}:${list}:${pattern}`], pattern, message: `text-cli on "{text}": ${remark}.`,
  })));
  const checks = [...code.matchAll(/^\t\tName: +"([\w-]+)",$/gm)].map(([, check]) => check).filter((check) => !Object.hasOwn(LISTS, check));
  return { entries: [...rules.map(({ from: [id] }) => ({ id })), ...checks.map((check) => ({ id: `${name}:check:${check}` }))], rules };
}
