# Rule sources: English and neutral

Date: 2026-12-22. Ticket: ttl-2b5. Licences: see `research-2026-12-22.md`.

## How to read this file

- I read the source files. I ran no source code. I ran only my own scripts that parse the files as text.
- "Entry" is one thing that the reader reports in `coverage.json`. The entry name is `<source>:<name>`.
- "Pattern" means the `pattern` field of the rule format. "Line" means the `line` field. "Code" means a function in `src/coderules/`.
- Counts come from `grep`, `awk`, `jq`, PyYAML, Python `ast` or `json`. No rule reader was used.
- npm tarball URL form: `https://registry.npmjs.org/<name>/-/<basename>-<version>.tgz`.
- GitHub archive URL form: `https://codeload.github.com/<owner>/<repo>/tar.gz/<sha>`. GitHub does not promise that these archives stay byte-identical. If `fetch.js` compares checksums, use `https://raw.githubusercontent.com/<owner>/<repo>/<sha>/<path>` per file instead. I did not compute per-file checksums.

## 1. Versions and checksums

`sha256` is the checksum of the file that I downloaded on 2026-12-22.

| Source | Version | URL part | sha256 |
| --- | --- | --- | --- |
| write-good | npm 1.0.8 (Git `f4bd563644dd2c201cedd86c2670305686c16450`) | [write-good](https://registry.npmjs.org/write-good/-/write-good-1.0.8.tgz) | `f54db3db8db0076fd1c05411c7f3923f055176632c51dc4046ab216e51130221` |
| weasel-words | npm 0.1.1 | [tgz](https://registry.npmjs.org/weasel-words/-/weasel-words-0.1.1.tgz) | `e733a3257e64716220ba1a58a9fad82135488f8278aed9543569476ae514b03d` |
| passive-voice | npm 0.1.0 | [tgz](https://registry.npmjs.org/passive-voice/-/passive-voice-0.1.0.tgz) | `dd4cb61d1ac7a44308214e2e6b78f608217ccefb6984f80a3d0e09da4130ee95` |
| adverb-where | npm 0.2.6 | [tgz](https://registry.npmjs.org/adverb-where/-/adverb-where-0.2.6.tgz) | `8431b147f87f0a038d51b96e9a41299558b9cddcd2d0ed570091ff8085c94754` |
| too-wordy | npm 0.3.6 | [tgz](https://registry.npmjs.org/too-wordy/-/too-wordy-0.3.6.tgz) | `fa789ec6e653a5bf4238de629146cdf28cc11053bf381c89da5db08f2520b2f1` |
| no-cliches | npm 0.3.6 | [tgz](https://registry.npmjs.org/no-cliches/-/no-cliches-0.3.6.tgz) | `5c9013c53c9d1a20cca15459ff60cf8e94ccd0c96fc0c27ba34696b78336d484` |
| e-prime | npm 0.10.4 | [tgz](https://registry.npmjs.org/e-prime/-/e-prime-0.10.4.tgz) | `35d663ffbcacaf8a6f20da60eabf4042b932214789f8ca9482058dc8974b9785` |
| proselint | tag v0.16.0, `a83a6164999803909f69eb3274d783c7070e73c1` | [archive](https://codeload.github.com/amperser/proselint/tar.gz/a83a6164999803909f69eb3274d783c7070e73c1) | `e1c8cb2d7ae6c97549069330faf1f8f4374cac30386784ca11430d3b33bee9c0` |
| Writing Style | `a8771565bfca721b60db145399399fe9b109e5e6` (HEAD; newer than tag 1.0.3) | [archive](https://codeload.github.com/thedataking/SublimeWritingStyle/tar.gz/a8771565bfca721b60db145399399fe9b109e5e6) | `410904bb6a36dc3259798df3c755d9d54313575efe7170934cd64995dfcd6e95` |
| alex | tag 11.0.1, `a3616a67a129f7f2248ea8e57d7f696387d7bd04` | [archive](https://codeload.github.com/get-alex/alex/tar.gz/a3616a67a129f7f2248ea8e57d7f696387d7bd04) | `2c856934e6f6507de05572bfe618b0bd9434a3250d154bc2bbd1eb993195100b` |
| retext-equality | npm 6.6.0 (alex pins `~6.6.0`; latest is 7.1.0) | [tgz](https://registry.npmjs.org/retext-equality/-/retext-equality-6.6.0.tgz) | `286c3d0008e0eb21bf2de668da78b44219226b8e0c7c698fa1c138adf706ce42` |
| retext-profanities | npm 7.2.2 (alex pins `~7.2.0`; latest is 8.0.0) | [tgz](https://registry.npmjs.org/retext-profanities/-/retext-profanities-7.2.2.tgz) | `0cafe31e7bb74da22df1ca6ee319aa8518d775dc7ac683fa460ab1a9a0b2df13` |
| cuss | npm 2.2.0 | [tgz](https://registry.npmjs.org/cuss/-/cuss-2.2.0.tgz) | `66b19c6086d3fb3eac3769daf97dd695290ecc24b0fddbc30688418c629b776f` |
| retext-simplify | 8.0.0, `c7686ac9c3e07c28f84be87e48d28328b4047e3c` | [archive](https://codeload.github.com/retextjs/retext-simplify/tar.gz/c7686ac9c3e07c28f84be87e48d28328b4047e3c) | `4d5695e87e6cc3cbc807b28a4b572b1ab9ab0b5c33422867e2b817284de3e937` |
| hedges | 2.0.1, `0e972f034671bc9fde086abd701a8a55adfd4e0c` | [archive](https://codeload.github.com/words/hedges/tar.gz/0e972f034671bc9fde086abd701a8a55adfd4e0c) | `53348984582382e6aff5a9c61debb6023c41e00649ad2ed5b31dd99618030f6b` |
| fillers | 2.0.1, `d1924b589e6b76d7cd8c4ee3c6d4859aadae8fc7` | [archive](https://codeload.github.com/words/fillers/tar.gz/d1924b589e6b76d7cd8c4ee3c6d4859aadae8fc7) | `bfb389dc31ab59e55d2910cd78e42dd726920ac798f29332e05aee02f04a6431` |
| GNU Diction | 1.14 | [Debian orig tarball](http://deb.debian.org/debian/pool/main/d/diction/diction_1.14.orig.tar.gz) (upstream `moria.de` did not resolve today) | `da012fb3a5cba6566d238cda869b0cecdbef0452780c4d368100a840472fd7fc` |
| max-comma | npm 4.0.0 | [tgz](https://registry.npmjs.org/textlint-rule-max-comma/-/textlint-rule-max-comma-4.0.0.tgz) | `96b517bc365a7119bcd702a06c3a01bd0d27af55d6a5c31ec71247843ebed220` |
| no-empty-section | npm 1.1.0 | [tgz](https://registry.npmjs.org/textlint-rule-no-empty-section/-/textlint-rule-no-empty-section-1.1.0.tgz) | `e6bc4e28990c9f1a45007172f4104a9021d459abab43ee8c34fbf4fcc66334d1` |
| no-unmatched-pair | npm 2.0.4 | [tgz](https://registry.npmjs.org/@textlint-rule/textlint-rule-no-unmatched-pair/-/textlint-rule-no-unmatched-pair-2.0.4.tgz) | `50b8938e4515a85165e218b09c96165bb83561237a90f5ebb2caae9004c5ee2b` |
| terminology | npm 5.2.16 | [tgz](https://registry.npmjs.org/textlint-rule-terminology/-/textlint-rule-terminology-5.2.16.tgz) | `dce0b56ac048963b6ba7f229fc402600aab237928f16e2883dbe048c4fde19b6` |
| stop-words | npm 5.2.0 | [tgz](https://registry.npmjs.org/textlint-rule-stop-words/-/textlint-rule-stop-words-5.2.0.tgz) | `3cc1ad7f0a6d8a2c0a2026f9fc778840aa6540a49c502588061f1cce33a715a3` |
| textlint-rule-rousseau | npm 1.4.8 | [tgz](https://registry.npmjs.org/textlint-rule-rousseau/-/textlint-rule-rousseau-1.4.8.tgz) | `41818e508019f67f96b5156013a8a128063f8eb7e1fa89c3c760d79af46b4e99` |
| @textlint-rule/rousseau | npm 2.0.4 (holds the checks) | [tgz](https://registry.npmjs.org/@textlint-rule/rousseau/-/rousseau-2.0.4.tgz) | `c6e4838a3fd7ab3a0f9cc633ee8f2d78ab06a8e189e2413c5635ac4b56e2c753` |
| textlint-rule-write-good | npm 2.0.0 (wrapper only; no rules of its own) | [tgz](https://registry.npmjs.org/textlint-rule-write-good/-/textlint-rule-write-good-2.0.0.tgz) | `aac60b0e34226c2ab7fb2a76dd35cce6ab9ad0c626abb8daf8960883823e1ad0` |
| slopless | npm 0.2.42 (Git tag v0.2.42, `03254fd113797082962423d3ba31557d8f9f8709`) | [tgz](https://registry.npmjs.org/slopless/-/slopless-0.2.42.tgz) | `b2b811f5d319308bab7ea315362a467d1dd65245863cef258513ef4f263b9677` |
| Vale Microsoft | v0.16.0, `85090e8e628b4a9a4f74bab07303837af52cd155` | [archive](https://codeload.github.com/vale-cli/Microsoft/tar.gz/85090e8e628b4a9a4f74bab07303837af52cd155) | `f62a559663e09e5d7ffbeec5b14accbaae92f9816e6d15c7b02e2609b79d7c9f` |
| Vale Google | v0.8.0, `ec1d265d724fc54803b90b88a7b62cfc08a2163e` | [archive](https://codeload.github.com/vale-cli/Google/tar.gz/ec1d265d724fc54803b90b88a7b62cfc08a2163e) | `b9c1909afbe3be28a1b3e501e57f51645566263f3f6bcce0bc87041e784ebb30` |
| Vale Red Hat | v688, `7ca85eb26dac3179a656cd4182ac010bd828f81a` | [archive](https://codeload.github.com/redhat-documentation/vale-at-red-hat/tar.gz/7ca85eb26dac3179a656cd4182ac010bd828f81a) (19 MB) | `18f6dcfd36f242f2449ba704c88994eb51011a61b6aaea84518d97960107b275` |
| Vale Elastic | v1.7.3, `d884cd9447efa3b0e4143093299b50e2b106d220` | [archive](https://codeload.github.com/elastic/vale-rules/tar.gz/d884cd9447efa3b0e4143093299b50e2b106d220) | `a7f7273fc4072b341b3b344298da865a717d9ef5b9b9d648bd4b13677fcbc851` |
| Vale Joblint | v0.4.1, `0be7f386e90ac7490663d7582754f0179a69d882` | [archive](https://codeload.github.com/vale-cli/Joblint/tar.gz/0be7f386e90ac7490663d7582754f0179a69d882) | `c9bb011ae87d04aa620a7b4a7d09ebc8109e8ea2b4e6644f488bcaa2aea61c8d` |
| Vale Openly | 0.4.6, `253fe2bd0464b1147f5cb77d6875bcf3555ddae3` | [archive](https://codeload.github.com/ChrisChinchilla/Openly/tar.gz/253fe2bd0464b1147f5cb77d6875bcf3555ddae3) | `9c078bd945cd1826313f3587a0d73e3358349fd944e9fb08f8408597fbea79b0` |
| Vale PlainLanguage | v0.1.0, `9e423849017d84358d1497910708a40e20748a39` | [archive](https://codeload.github.com/vale-cli/PlainLanguage/tar.gz/9e423849017d84358d1497910708a40e20748a39) | `01e65264a0b45560a10e1bb93289f4588b9061c55190cc8bec535cde531634d8` |
| Vale Std (needed by PlainLanguage) | v0.2.2, `5e7cdd3307b2cbb5f24a670983fcc54a9d3ffa65` | [archive](https://codeload.github.com/vale-cli/Std/tar.gz/5e7cdd3307b2cbb5f24a670983fcc54a9d3ffa65) | `373fa06c0ae1798be0e3089d0ce3668fcee090588f8eede90d6534ee3617e563` |
| plainlanguage.gov word list | `fd7694740f19c0ed20ed71c2dd1dc92699e920fa` | [file](https://raw.githubusercontent.com/GSA/plainlanguage.gov/fd7694740f19c0ed20ed71c2dd1dc92699e920fa/_pages/guidelines/words/use-simple-words-phrases.md) | repository archive: `e24ca20ce4f43ccf2f2e297d296369ef9e7e7d53a271aedad2374fcce6c033e0` |

## 2. write-good and its packages

[write-good](https://github.com/btford/write-good/tree/f4bd563644dd2c201cedd86c2670305686c16450): `write-good.js` and `lib/*.js`. The lists are JavaScript array literals.

| Check | File, variable | Entries (command result) | Entry name | Converts to |
| --- | --- | --- | --- | --- |
| `weasel` | `weasel-words/weasel.js`, `weasels` | 26 (`awk` range of the array, then count quoted lines) | the word | pattern. `many`, `few`: add `before: ["too"]` |
| `passive` | `passive-voice/passive.js`, `irregulars` | 175 | one check | code: `\b(am\|are\|were\|being\|is\|been\|was\|be)\b\s*([\w]+ed\|<irregular>)\b`, case-insensitive; skip `indeed`. The `by` option is off |
| `adverb` | `adverb-where/adverbs.js`, `adverbs` + `weakens` | 196 stems (195 unique: `loudl` twice) + 4 words | the word | pattern: stem + `y`; `just`, `maybe`, `stuff`, `things` as written |
| `tooWordy` | `too-wordy/too-wordy.js`, `wordyWords` | 236 | the phrase | pattern. Source regular expression has `(?<!-)` before the match |
| `cliches` | `no-cliches/cliches.js`, `cliches` | 698 | the phrase | pattern |
| `eprime` | `e-prime/e-prime.js`, `toBe` | 27 (26 unique: `here's` twice) | the word | pattern. **Off by default** |
| `so` | `lib/starts-with-so.js` | 1 | `so` | pattern `[{"word":["so"]}]` after `{"at":"start"}` |
| `thereIs` | `lib/there-is.js` | 1 | `there-is` | pattern: `there` at sentence start, then `is` or `are` |
| `illusion` | `lib/lexical-illusions.js` | 1 | `illusion` | code: a token equals the token before it (lower case), across line breaks |

Quirks:

- Spaces in `tooWordy` and `cliches` entries match `[\b\s\u200C]*`. So the words can also touch ("alotof" matches).
- `tooWordy` and `cliches` entries hold no regular expression characters except apostrophes.
- `write-good.js` removes matches that overlap an `opts.whitelist` term. It merges two matches with the same place into one message.
- A sentence in `so` and `thereIs` is text up to `. ; ! ?`. A last sentence without such a mark is not checked.
- `e-prime` turns curly apostrophes into straight ones first.
- `textlint-rule-write-good` runs write-good on each text node. It skips links, images, block quotes and emphasis (`textlint-rule-helper` `isPlainStrNode`; I did not open the helper).
- Tests: the npm packages hold `test/` or `spec/` folders (write-good, weasel-words, passive-voice, adverb-where, too-wordy, no-cliches). e-prime has none.

## 3. proselint

Repository [amperser/proselint v0.16.0](https://github.com/amperser/proselint/tree/a83a6164999803909f69eb3274d783c7070e73c1). Rules are in `proselint/checks/**`. Most are Python literals. Some are text files with no extension (`cliches/{garner,write-good,diction}`, `redundancy/{garner,after-the-deadline}`, `needless-variants`, `restricted/{elementary,top1000}`).

One entry: one item of a list, one pair of a map, or one `Check(...)` with a single regular expression. Entry name: `<check path>:<item>`, for example `needless_variants:abolishment`.

Each `Check` names a type from `registry/checks/types.py`:

| Type | Meaning | Converts to |
| --- | --- | --- |
| `Existence` | list of regular expressions, joined, with `\b` around | pattern if the item is words only, else line. `exceptions` become `not` |
| `ExistenceSimple` | one regular expression | line |
| `PreferredForms`, `PreferredFormsSimple` | map bad form to good form; keys can be regular expressions | pattern or line, with `fix` |
| `Consistency` | pairs; reports the minority form in the whole text | code, scope `note` |
| `ReverseExistence` | reports each word that is **not** in a list | code (off by default) |
| a function | special logic | see below |

Defaults:

- [`config/default.json`](https://github.com/amperser/proselint/blob/a83a6164999803909f69eb3274d783c7070e73c1/proselint/config/default.json): every group is on except `restricted`. `max_errors` is 1000.
- Matching ignores case unless `case_insensitive=False`. The engine is RE2; some checks use Python `re` (`engine.Fancy()`, for lookarounds and back references).
- `Padding.WORDS_IN_TEXT` is `\b{}\b`. `STRICT_WORDS_IN_TEXT` is `(?<![A-Za-z'-]){}(?![A-Za-z'-])`.
- A match that starts inside quotes is dropped, unless the check has `allow_quotes` (`tools.py`).

Entries per group (items counted with Python `ast`, data files with `grep -c .`):

| Group | Entries | Kind | Code needed for |
| --- | --- | --- | --- |
| annotations | 6 | list | |
| archaism | 47 | list | |
| cliches | 804 (garner 79, write-good 697, diction 27, hell 1) | lists | |
| dates_times | 12 | regular expressions | |
| hedging | 3 | list | |
| industrial_language | 84 | lists | |
| lexical_illusions | 1 | regular expression with back reference; exceptions `had had`, `that that` | line (the format allows no back reference in a `pattern`) |
| malapropisms | 3 | list | |
| misc | 408 | lists and regular expressions | `but` (regular expression on paragraph start), `greylist` (2 words, own messages), `waxed` (4 forms x 16 adverbs) are all generated lists |
| mixed_metaphors | 12 | list and map | |
| mondegreens | 8 | map | |
| needless_variants | 361 | map file `bad,good` | |
| nonwords | 32 | map | |
| oxymorons | 17 | list | |
| psychology | 4 | map and regular expressions | |
| redundancy | 477 (wallace 2, garner 2+88, nordquist 4, after-the-deadline 361, RAS 20) | maps | |
| restricted (off) | reverse lists of 849 and 1000 words; not in the total | allow-lists | `ReverseExistence` |
| skunked_terms | 8 | list | |
| social_awareness | 63 | maps and lists | |
| spelling | 478 | maps and regular expressions | `consistency` (14 pairs) |
| terms | 206 (animal 46, denizen 41+19, eponymous 2, venery 98) | maps | `venery` is a generated list: `<generic> of <animal>` |
| typography | 92 (diacritical 80) | map and regular expressions | `punctuation.spacing` (consistency), `punctuation.exclamation` (only above 30 per million, at least 2 hits), `symbols.curly_quotes` (allowed inside quotes) |
| uncomparables | 405 = 9 x 37 - 2 exceptions + 2 x 37 | generated list | `least`, `most` not after `at ` |
| weasel_words | 1 | regular expression `very(?! well)` | |

The sum is 3532 entries over 23 groups. It excludes `restricted`. [`research-sources-counts.md`](research-sources-counts.md) corrected it: `dates_times` and `terms` were too low. Where another count differs, that file is right too.

The `cliches` group repeats write-good and Diction. `uncomparables` and `weasel-words` overlap slopless and write-good.

## 4. Writing Style (Sublime)

File: `SublimeWritingStyle.sublime-settings`, JSON with `//` comment lines. Logic: `SublimeWritingStyle.py`.

| List | Entries | Converts to |
| --- | --- | --- |
| `weasel_words` | 28 | pattern |
| `extra_words` | 6 (`which`, `is`, `are`, `secondly`, `whats`, `further`) | pattern. These are very broad; keep them off |
| `passive_voice_irregulars` + `passive_voice_linking_verbs` | 175 + 8 | code. The irregular list is identical to passive-voice |
| duplicate words `\b(\w+)\s\1\b` | 1 | code (repeated word) |

Quirks: the word boundary is `(?<!\w)...(?!\w)`. Matching ignores case. `weasel_words` equals weasel-words plus `literally`, `not rocket science`, `outside the box` and minus `obviously`. The defaults in the `.py` file are only a fallback.

## 5. alex: retext-equality

Files: `lib/en.js` in the npm package (JavaScript array literal). The source YAML is in the [Git tag 6.6.0](https://github.com/retextjs/retext-equality/tree/a94a6521e987bbf6cbf4d362e7e35244aa086311) at `data/en/*.yml`. Use the YAML in the reader if the reader must not parse JavaScript.

One entry: one pattern object. Entry name: its `id` (in YAML the ID is generated; take it from `lib/en.js`).

Count: 425 entries (`grep -cE "^    id: " lib/en.js`; PyYAML over the 8 YAML files gives 425 too). They hold 915 phrases. 253 are `basic`, 172 are `or`. YAML files: ablist 79, condescending 9, gender 257, lgbtq 24, press 2, race 47, slogans 1, suicide 6.

Converts to: one pattern per phrase in `inconsiderate`; `considerate` keys give the advice text. Do not offer them as `fix` without a decision: alex gives several alternatives.

Quirks ([`lib/factory.js`](https://registry.npmjs.org/retext-equality/-/retext-equality-6.6.0.tgz)):

- Type `or` (for example she/he): no report if the other side follows, joined only by space, `and`, `or` or `/`. This needs code or `not` patterns.
- A phrase with a capital letter matches only with the same capitals.
- `apostrophe: true` (1 entry): apostrophes are not normalised, so `she'll` does not match `shell`. Other phrases ignore apostrophes and hyphens (`nlcst-normalize`).
- `condition` (2 entries) is added to the message.
- `considerate` can be absent: the message is "try not to use it".
- Options: `ignore` (IDs), `noBinary` (report `or` patterns as `basic`).

## 6. alex: retext-profanities and cuss

`cuss/index.js` is a JavaScript object `word: rating`. 1795 entries: rating 0: 255, 1: 285, 2: 1255 (`grep -cE ': N,?$'`). `retext-profanities/en.js` adds: singular and plural forms with the `pluralize` library, except `children`, `dy`, `pro`, `remain`, `so`, `dice`, `fus`; `hell` and `whore` match literally.

Entry name: the word. Converts to: pattern, advice only. Plural forms need a list built at compile time, or only the listed forms.

Default: `profanitySureness` is 0, so **all** ratings report, including words such as `africa`, `african`, `adult` (rating 0). Keep this group off by default, or at rating 2 only.

alex itself (`index.js`, `filter.js`) holds no rules. Its `allow`/`deny` work through `remark-message-control`. It adds front matter and Markdown handling, which a note app does not need.

## 7. retext-simplify, hedges, fillers, plainlanguage.gov

| Source | File and format | Entries (command) | Name | Converts to |
| --- | --- | --- | --- | --- |
| retext-simplify | `lib/patterns.js`, object `phrase: {replace: [...], omit?: true}` | 327 (`grep -c 'replace: \['`); 21 have `omit: true` | phrase | pattern with `fix` list; `omit` adds an empty replacement. Option `ignore` |
| hedges | `data.txt`, one per line, `%` starts a comment | 162 (`grep -v '^%' data.txt \| grep -c .`) | line | pattern, advice |
| fillers | `data.txt`, same format | 83 (same command) | line | pattern, advice |
| plainlanguage.gov | Markdown table `**Don't say** \| **Say**` in `use-simple-words-phrases.md` | 237 rows (lines after the `----` line that hold `\|`) | left cell | pattern with `fix` |

plainlanguage.gov quirks: 12 rows are bold (`**...**`, the "dirty dozen"); strip the stars. 16 rows contain `(omit)`: an empty replacement or a remark. The right cell is a comma list. Some left cells are not plain words: `a and/or b`, `for example,\_\_\_\_\_\_etc.`, `/ (slash)`. Give these a reason. `avoid-jargon.md` in the same folder has a second table of 4 before/after sentences; it is not a word list. retext-simplify and too-wordy come from the same list (190 of the 194 rousseau phrases are also in too-wordy).

## 8. GNU Diction, English list

File `en` in the tarball. Loader and matcher: `diction.c` (`loadPhrases`, `diction`).

Format: `phrase<TAB>suggestion<TAB>b`. 702 lines, no comment lines, no empty lines (`grep -cvE '^\s*(#|$)' en`).

Entry name: the phrase without the leading space. Count by kind:

| Kind | Count | Meaning | Converts to |
| --- | --- | --- | --- |
| Line starts with a space | 698 | whole-word phrase at a word start | pattern |
| No leading space | 4 (`inflammable`, `ing behavior`, `unwise`, `wise`) | **suffix**: matches inside a word, after at least 2 letters | line, for example `\p{L}{2}wise\b` |
| No tab | 80 | no suggestion | advice |
| Suggestion `!` | 24 (`about which`, ...) | **exception**: never reported; it stops a shorter entry from matching | `not` on the shorter rules |
| Suggestion `=phrase` | 123 | use the suggestion of that phrase | resolve at read time |
| Suggestion starts with `(` | 115 | a remark | message only |
| Third column (`b`) | 1 (` will = shall b`) | reported only with `--beginner` | off |

Quirks:

- The English list has **no `~` entry**. The code supports `~` (the next character must be a letter).
- A lower-case letter in the list matches both cases. A capital letter matches only a capital.
- A match must not be followed by a letter.
- Entries are tried from the longest to the shortest; the first hit wins.
- 8 phrases appear twice.
- Most suggestions are prose, not replacements. Only short word lists can be `fix`. The reader needs a rule for this: I suggest advice unless the text is a comma list with no `(`, `"`, `.`, `?` (about 274 candidates).
- Diction also reports double words.

## 9. textlint-guard rules

textlint-guard enables these with default options (`textlintrc.json`).

### 9.1 max-comma

`src/textlint-rule-max-comma.js`. One entry. Code: per sentence, count `,`; report at the last comma if the count is more than `max` (default 4). Inline code is masked.

### 9.2 no-empty-section

`src/textlint-rule-no-empty-section.js` with `select-section`. One entry. Code: a section that holds only headings. The plugin changes the rule on purpose (design, "Empty section").

### 9.3 no-unmatched-pair

`src/textlint-rule-no-unmatched-pair.js`, `src/parser/{PairMaker,SourceCode}.js`. One entry. Code, per sentence: `"` `[]` `()` `{}` `«»` `‹›` and the CJK pairs `「」（）『』｛｝［］〚〛【】`. Single quotes are not checked. Text in code, link, strong, emphasis, block quote and comment nodes is ignored. A closing bracket with no opening one is not reported.

### 9.4 terminology

`terms.jsonc`: 343 items (parsed with Python after removal of `//` comments): 154 strings and 189 pairs `[regex, replacement]`. `SaaS` is listed twice.

Entry name: the string, or the regular expression of the pair. Converts to: a string is a case fix (pattern with `fix`; no report if equal). A pair is a pattern or `line` with `fix`; `$1` becomes a `fix` part with `find`/`put`.

Quirks (`out/index.js`):

- Flags `igm`. Exact-word wrapper: `(?<=^|[^-\w])(?<!\.)\b…\b(?= |<punctuation> |…|$)`. Patterns with `(?<`, `(?=` or `(?!` are used **without** the wrapper.
- At a sentence start, the replacement gets a capital if the match had one.
- `["\bHTTP(?!:)", ...]` and the `HTTPS` entry: in JSON, `\b` is a backspace character. These two never match in the source. Fix it or give a reason.
- Five entries with look-behind keep `base64`, `internet`, `stylelint`, `webpack`, `npm` lower case inside a sentence.
- Options: `terms`, `exclude`, `defaultTerms` (true), `skip` (`BlockQuote`).
- Most brand names are software terms.

### 9.5 stop-words

`dict.txt`, one per line, `phrase` or `phrase > alternative`. 2015 lines (`grep -c .`), 56 with `>`. Entry name: the phrase. Converts to: pattern; with `>` a `fix`.

Quirks: the text is escaped, so it is never a regular expression. `bur(y|ied) the hatchet` therefore never matches; give a reason or split it. `'` matches `'`, `’`, `‘`. A match must be followed by space, end, or `. , : ; ? ! …` plus space or end. Option `skip` is `BlockQuote`. The list repeats write-good lists to a large degree.

### 9.6 rousseau

Wrapper `src/textlint-rule-rousseau.js`; checks in `@textlint-rule/rousseau/lib/en/`. It runs per paragraph; it skips paragraphs inside link, image, block quote, emphasis; it masks inline code. By default the wrapper shows only `suggestion`, `warning` and `error`. `lexical-illusion` has level `critical` (`lib/en/lexical-illusion.js:33`), so textlint never reports it (`lib/textlint-rule-rousseau.js:16`). The design must decide: keep that, or turn the check on.

| Check | Data | Entries | Converts to |
| --- | --- | --- | --- |
| `so` | regular expression `^(\s)*so\b` per sentence | 1 | pattern (same as write-good) |
| `weasel` | `data/weasel.js` | 26 (same as weasel-words) | pattern |
| `lexical-illusion` | code | 1 | code |
| `passive` | `data/passive.js`, `{value, replace}` | 90; 4 not in passive-voice: `beaten`, `shaved`, `undergone`, `withdrawn` | code. `replace` is the past form, not a real fix |
| `simplicity` | `data/simpler.js`, `{value, replace}` | 194 (`grep -c 'value:'`; `grep -c 'replace:'` also gives 194) | pattern with `fix` |
| `adverbs` | `data/adverbs.js`, stems + `y` | 200 (differs from adverb-where by the stems `dail`, `helpfull`, `monthl`, `nightl`, `weekl`, `yearl`) | pattern |
| `readibility` (sic) | code | 1 | code: per sentence, ARI = `4.75*chars/words + 0.5*words - 21.43`; report if words > 14 and ARI > 12 (very hard above 16) |
| `sentence:start` | code | 1 | code: no space before a sentence |
| `sentence:end` | code | 1 | code or line: space before the final `.` |
| `sentence:uppercase` | code | 1 | code: first letter not upper case |

Quirks: 6 `value` strings in `simpler.js` start with an invisible U+FEFF, and 12 `replace` strings contain it. Strip it from both, or they never match. The `simplicity` lookup for the replacement uses the lower-case match, so those 6 also lose their replacement. `replace` is a comma list such as `Many, some`, with capitals.

## 10. slopless 0.2.42

All paths are under `dist/` in the npm tarball. Preset: `presets/everything.js`. It names **77 rules; 74 are on**. `coleman-liau`, `flesch-kincaid`, `gunning-fog` are `false`.

Entry name: `slopless:<rule name>`. For list rules, one entry per phrase is also possible: `slopless:<rule>:<phrase>`. The data files are JSON in `rules/*/data/`.

Matching of list rules (`shared/matchers/phrases.js`, `shared/text/tokens.js`, `normalize.js`):

- Words come from `Intl.Segmenter` with granularity `word`. Punctuation is dropped. So a phrase also matches across a comma or a full stop inside one unit.
- Words are compared in lower case with straight quotes.
- Most list rules skip matches inside double quotes (`findUnquoted...`), and skip link text.
- "Templates" have slots: `{ "id", "slots": {name: [values]}, "templates": ["air {possessive} dirty laundry"] }`. The reader does not expand them: see "Templates" in the design.

Tests: the npm package has none. I found no `*.test.ts` or `*.test.js` file in the Git tag. The repository has `datasets/` with labels and `behavior/`. So the design's "cases of the source's own tests" do not exist for slopless in that form.

Classes: **W** = list or simple phrase (19 rules), **C** = code (50), **N** = needs `compromise` (5), **R** = needs `text-readability` (3).

| Rule | Class | File under `rules/` | Data or logic |
| --- | --- | --- | --- |
| academic-boilerplate | W | academic-slop/academic-boilerplate.js | 20 phrases |
| academic-formula-frames | W | academic-slop/academic-formula-frames.js | 12 groups, 17 templates |
| tortured-phrases | W | academic-slop/tortured-phrases.js | 6 phrases |
| cliches | W | phrases/cliches.js | 831 phrases + 16 templates |
| corporate-speak | W | phrases/corporate-speak.js | 102 phrases + 8 groups, 20 templates; exceptions for `double-click on` and `next-generation growth` by nearby words |
| genre-cliches | W | phrases/genre-cliches.js | 51 |
| humble-bragger | W | phrases/humble-bragger.js | 2 |
| jargon-faker | W | phrases/jargon-faker.js | 4 phrases; no report if the next word is a literal object (22 and 11 words) |
| llm-disclaimer | W | phrases/llm-disclaimer.js | 11 + 6 at sentence start (after `however, `, `but `), 11 + 1 anywhere |
| prohibited-phrases | W | phrases/prohibited-phrases.js | 10 |
| redundancy | W | phrases/redundancy.js | 79 |
| self-help-cliches | W | phrases/self-help-cliches.js | 60 |
| seo-filler | W | phrases/seo-filler.js | 32 |
| skunked-terms | W | phrases/skunked-terms.js | 6 |
| uncomparables | W | phrases/uncomparables.js | (9 + 2 comparators) x 37 adjectives, 2 exceptions + `least possible`; `least`/`most` not after `at` |
| weasel-attribution | W | phrases/weasel-attribution.js | 35 |
| wordiness | W | phrases/wordiness.js | 53 |
| prohibited-words | W | words/prohibited-words.js | 9; `words/private/vocabulary-context.js` drops meta mentions and domain uses |
| narrative-cliches | W | narrative-slop/narrative-cliches.js | 17 groups, 49 templates; per sentence, only if at most 80 words and no `because`/`since`; first hit only |
| actually-overuse | C | words/actually-overuse.js | report if `actually` occurs more than 1 time in the document |
| hedge-stacking | C | words/hedge-stacking.js | 2 or more of 8 hedge words in a sentence |
| llm-vocabulary | C | words/llm-vocabulary.js | 62 words; 3 hits in a paragraph or 4-sentence window |
| llm-vocabulary-density | C | words/llm-vocabulary-density.js | 75 words; 4 hits, same window |
| quietly-overuse | C | words/quietly-overuse.js | per 1,000 words: warn above 1, error above 2, at least 2 uses |
| quietly-filler | N | words/quietly-filler.js | context classes around `quietly` (`words/private/hidden-significance-*.js`, `words/data/hidden-significance-context.json`) |
| silently-filler | N | words/silently-filler.js | same for `silently` |
| simplicity | C | words/simplicity.js | 5 words in `simplicity-pairs.json`; 2 hits in a paragraph or 4-sentence window |
| coleman-liau (off) | R | metrics/coleman-liau.js | index > 12 |
| flesch-kincaid (off) | R | metrics/flesch-kincaid.js | Flesch Reading Ease < 61 |
| gunning-fog (off) | R | metrics/gunning-fog.js | index > 12 |
| paragraph-length | C | metrics/paragraph-length.js | more than 6 sentences |
| word-repetition | C | metrics/word-repetition.js | a word of 4+ letters more than 5 times in a paragraph; 10 words excluded |
| artifact-placeholders | C | orthography/artifact-placeholders.js | 16 exact strings plus checks on text and link URLs, outside quotes |
| colon-dramatic | C | orthography/colon-dramatic.js | at most 5 words after a colon, with one of 10 lead markers |
| em-dashes | C | orthography/em-dashes.js | em dash with no space around it (a line regular expression can do it) |
| exclamation-density | C | orthography/exclamation-density.js | more than 1 `!` per paragraph |
| fake-timestamps | C | orthography/fake-timestamps.js | clock times in prose without date words or labels |
| hidden-unicode-controls | C | orthography/hidden-unicode-controls.js | fixed code point map (a line regular expression can do it) |
| sentence-case | C | orthography/sentence-case.js | heading depth 1-2 with more than 2 capitalized non-first words |
| smart-quotes | C | orthography/smart-quotes.js | `“ ” ‘ ’` (a line regular expression can do it) |
| recommended-terms | C | term-policy/recommended-terms.js | fewer than `minCount` of the configured terms; silent with no options |
| required-terms | C | term-policy/required-terms.js | a configured term is missing; silent with no options |
| body-action-density | C | narrative-slop/body-action-density.js | cue words and phrases; 3 hits of a group in a 4-sentence window |
| emotion-telling | C | narrative-slop/emotion-telling.js | person subject + linking verb + emotion word |
| empty-beat | C | narrative-slop/empty-beat.js | sentence shapes of pause, wait, kept pace, animal body tag |
| flat-action-cadence | N | narrative-slop/flat-action-cadence.js | 3 of 4 clauses start subject + action (`narrative-slop/private/subject-action-cadence.js`, `scene-words.json`, 788 KB) |
| low-information-beat-density | C | narrative-slop/low-information-beat-density.js | 4 weak words in 5 sentences, if no concrete action word |
| perception-verb-density | C | narrative-slop/perception-verb-density.js | 3 per paragraph or 2 per 3-sentence window; `look for/up/under/into` excluded |
| semantic-thinness | C | semantic-thinness/semantic-thinness.js | 36 JSON pattern files, 243 slot templates, plus `maxTokens`, `rejectIf`, concrete-evidence guards |
| superficial-analysis | C | semantic-thinness/superficial-analysis.js | trailing `-ing`/`and which` significance clause |
| authority-padding | C | syntactic-patterns/authority/authority-padding.js | subject x predicate lists, sentence position |
| uncited-authority | C | syntactic-patterns/authority/uncited-authority.js | authority start, no citation marker or named source, 5+ words |
| affirmation-closers | C | syntactic-patterns/closers/affirmation-closers.js | 2 closers and formula lines by position |
| boilerplate-conclusion | C | syntactic-patterns/closers/boilerplate-conclusion.js | closer frames plus concrete-evidence guard |
| false-question | C | syntactic-patterns/closers/false-question.js | last sentence of a section |
| formulaic-challenges | C | syntactic-patterns/closers/formulaic-challenges.js | concession, challenge, recovery in a paragraph |
| summative-closer | C | syntactic-patterns/closers/summative-closer.js | sentence-start frames, not if `:`, `because`, `since` |
| blame-reframe | C | syntactic-patterns/contrast/blame-reframe.js | blame noun + causal cue + growth noun |
| contrastive-aphorism | C | syntactic-patterns/contrast/contrastive-aphorism.js | several contrast detectors in `private/` |
| negation-reframe | C | syntactic-patterns/contrast/negation-reframe.js | "not X, it is Y", also across sentences |
| softening-language | C | syntactic-patterns/generalization/softening-language.js | modal + qualifier combinations |
| universalizing-claims | C | syntactic-patterns/generalization/universalizing-claims.js | broad subject + verb within 6 words |
| boilerplate-framing | C | syntactic-patterns/lead-ins/boilerplate-framing.js | sentence-start frames with several word classes |
| formal-transition-density | C | syntactic-patterns/lead-ins/formal-transition-density.js | 29 transitions; 3 in a paragraph or 5-sentence window |
| generic-signposting | N | syntactic-patterns/lead-ins/generic-signposting.js | many frames; uses `compromise` through 4 private files |
| lesson-framing | C | syntactic-patterns/lead-ins/lesson-framing.js | frame noun + linking verb |
| llm-openers | C | syntactic-patterns/lead-ins/llm-openers.js | first sentence of a section |
| observer-guidance | C | syntactic-patterns/lead-ins/observer-guidance.js | frame lists and "where many X" bridges |
| significance-density | C | syntactic-patterns/lead-ins/significance-density.js | 39 markers; at least 3 and 3 per 1,000 words in the document |
| response-wrapper | C | syntactic-patterns/llm-artifacts/response-wrapper.js | 17 start and 9 contained strings, plus capability/limitation frames |
| demonstrative-emphasis | C | syntactic-patterns/repetition/demonstrative-emphasis.js | short "That is ..." sentences, 2+ per document |
| empty-emphasis | C | syntactic-patterns/repetition/empty-emphasis.js | referent x verb combinations |
| fragment-stacking | N | syntactic-patterns/repetition/fragment-stacking.js | stack of verbless fragments (`private/fragment-stack-detector.js`) |
| repeated-predicate-end | C | syntactic-patterns/repetition/repeated-predicate-end.js | 3 of 7 sentences end with the same weak predicate |
| repeated-sentence-starts | C | syntactic-patterns/repetition/repeated-sentence-starts.js | 3 of 5 sentences start with the same 2 words |
| triple-sentence-repeat | C | syntactic-patterns/repetition/triple-sentence-repeat.js | 3 sentences with one opener or frame |
| triple-word-repeat | C | syntactic-patterns/repetition/triple-word-repeat.js | three-part list of abstract or evaluative words |

"Data or logic" for class C rules is a short summary. For the large files I read only constants, imports and messages, not the full logic. The implementer must read each file.

### The seven files that import `compromise`

| File (under `dist/`) | What it needs | Can a word list replace it? |
| --- | --- | --- |
| `shared/text/subject-before.js` | finds the noun-phrase subject and finite verb before a point (POS tags, conjunctions) | No. Used by quietly-filler, silently-filler and two lead-in files |
| `rules/syntactic-patterns/lead-ins/private/evaluative-object-frame.js` | one test: is this word an adjective | Yes: an adjective list next to the existing `FRAME_ADJECTIVES` |
| `.../lead-ins/private/importance-frame.js` | noun phrase after "is the", subject head | Partly: fixed list of heads; lower recall or more noise |
| `.../lead-ins/private/narrow-frame.js` | clause splitting, noun/verb/gerund tests | No, not without a tagger |
| `.../lead-ins/private/narrow-frame-constraints.js` | finite-clause and number tests | No, not without a tagger |
| `.../repetition/private/fragment-stack-detector.js` | imperative, determiner, present tense tags | Partly: the file already has word lists (`FINITE_VERBS`, `SUBJECT_WORDS`); the tagger only adds cases |
| `rules/narrative-slop/private/subject-action-cadence.js` | verb tense, person, noun tags, lemmas | No |

These judgements come from the lines that call `nlp`. I did not test a replacement.

## 11. Vale packages

Rules are one YAML file each. Entry name: `<package>:<file name>`, or `<package>:<file name>:<token or swap key>` for lists.

Folders: `Microsoft/Microsoft`, `Google/Google`, `.vale/styles/RedHat`, `styles/Elastic`, `Joblint/Joblint`, `Openly/Openly`, `PlainLanguage/styles/PlainLanguage` and `.../Strict`. Red Hat also has `AsciiDoc` (14 files) and `OpenShiftAsciiDoc` (16 files): AsciiDoc markup rules, **cannot apply**.

### Check type x package (rule files; PyYAML, key `extends`)

`MS` Microsoft, `G` Google, `RH` RedHat, `El` Elastic, `JL` Joblint, `Op` Openly, `PL` PlainLanguage, `St` PL Strict, `AD` AsciiDoc, `OS` OpenShiftAsciiDoc.

| Type | MS | G | RH | El | JL | Op | PL | St | AD | OS | Total |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| existence | 44 | 42 | 19 | 18 | 15 | 11 | 14 | 0 | 4 | 12 | 179 |
| substitution | 9 | 5 | 11 | 11 | 2 | 4 | 7 | 1 | 0 | 1 | 51 |
| script | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 10 | 1 | 11 |
| occurrence | 1 | 0 | 1 | 0 | 0 | 1 | 1 | 0 | 0 | 2 | 6 |
| capitalization | 1 | 2 | 1 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 5 |
| conditional | 1 | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3 |
| sequence | 0 | 0 | 1 | 1 | 0 | 0 | 1 | 0 | 0 | 0 | 3 |
| spelling | 0 | 0 | 1 | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 3 |
| repetition | 0 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 2 |
| consistency | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 1 |
| metric | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 1 |
| readability | 0 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| `Std.*` (inherited) | 0 | 0 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 0 | 3 |
| **Files** | 56 | 50 | 37 | 32 | 17 | 20 | 26 | 1 | 14 | 16 | 269 |
| `tokens` entries | 636 | 262 | 222 | 73 | 138 | 65 | 48 | 0 | 0 | 6 | |
| `swap` entries | 424 | 131 | 1298 | 326 | 4 | 57 | 527 | 145 | 0 | 88 | |
| `raw` entries | 4 | 1 | 1 | 1 | 0 | 6 | 4 | 0 | 4 | 7 | |

`vale-at-red-hat` types `readability` and `metric` are not the same thing: `readability` names a formula, `metric` holds it.

Share of regular expression entries (entries with `\ [ ] ( ) { } ? * + ^ $ | .`):

| | MS | G | RH | El | JL | Op | PL | St |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| tokens plain / regular expression | 517 / 119 | 199 / 63 | 190 / 30 (+2 tag) | 42 / 28 (+3 tag) | 38 / 100 | 61 / 4 | 16 / 29 (+3 tag) | |
| swap plain / regular expression | 265 / 159 | 86 / 45 | 936 / 362 | 222 / 104 | 1 / 3 | 23 / 34 | 443 / 84 | 145 / 0 |

### How each type maps

| Type | Vale meaning | Maps to |
| --- | --- | --- |
| existence | report each `tokens` or `raw` match | pattern if plain words; else line |
| substitution | `swap: {bad regex: replacement}` | pattern or line, with `fix`. `a\|b` in a value means two suggestions |
| occurrence | count of `token` in a `scope` above `max` or below `min` | code (counting) |
| repetition | the same token twice in a row | code (repeated word) |
| consistency | `either` pairs: both forms in one text | code, scope `note` |
| conditional | `first` matches need a `second` match | code, scope `note` |
| capitalization | heading case (`match: $sentence`) with `exceptions` | code on headings |
| metric, readability | formula over the whole text | code, or a reason |
| script | Tengo program | reason: AsciiDoc markup |
| spelling | Hunspell dictionary | reason: spell check |
| sequence | part-of-speech tags | reason: needs a POS tagger |

### Entries of type script, metric, sequence, conditional, consistency, spelling

| Name | Type | Content | Verdict |
| --- | --- | --- | --- |
| AsciiDoc: CodeBlockSubsVerbatim, MatchingDotCallouts, MatchingNumberedCallouts, SequentialNumberedCallouts, UnsetAttributes, ValidAdmonitionBlocks, ValidCodeBlocks, ValidConditions, ValidOpenBlocks, ValidTableBlocks | script | AsciiDoc structure | cannot apply |
| OpenShiftAsciiDoc: HardWrappedLines | script | wrapped source lines | cannot apply |
| Openly:Readability | metric | Flesch reading ease, `< 70` | code (or covered by readability rule) |
| RedHat:ReadabilityGrade | readability | Flesch-Kincaid grade > 9 | code or reason |
| RedHat:Using | sequence | noun tag + `using` | reason (POS) |
| Elastic:PluralAbbreviations | sequence | `[A-Z]{2,}` + `'s` not before a noun | reason (POS); a `line` without the noun test is noisy |
| PlainLanguage:NounStack | sequence | three nouns | reason (POS) |
| Microsoft:Acronyms | conditional | 54 exceptions | code |
| Google:Acronyms | conditional | 54 exceptions | code |
| RedHat:Definitions | conditional | 234 exceptions | code |
| Openly:QuoteType | consistency | 2 pairs (straight and curly quotes), `nonword` | code |
| RedHat:Spelling, Elastic:Spelling, Openly:Spelling | spelling | Hunspell plus word files | cannot apply |

Other non-list types: occurrence: `Microsoft:SentenceLength` (30 words), `RedHat:SentenceLength` (32), `Openly:SentenceLength` (25), `PlainLanguage:ParagraphLength` (150 words), 2 OpenShift module rules (cannot apply). repetition: `RedHat:RepeatedWords`, `Elastic:Repetition` (both case-sensitive). capitalization: `Microsoft:Headings` (19 exceptions), `Google:Headings` (20), `Google:TableHeadings` (20, cannot apply: table header), `RedHat:Headings` (278), `Openly:Titles`.

### PlainLanguage needs Std

`Acronyms.yml`, `PassiveVoice.yml`, `SentenceLength.yml` say `extends: Std.…`. They hold no full rule. Their parents are in `Std/Abbreviations/Acronyms.yml` (conditional, 56 exception lines; the child adds more with `exceptions+`), `Std/Grammar/PassiveVoice.yml` (existence, about 179 token lines; the child replaces `raw` and adds 47 `exceptions`), `Std/Readability/SentenceLength.yml` (occurrence, `max: 25`). The reader must merge child over parent. Std itself cites Google and IBM as origins (`Std/NOTICE`; licence not checked).

### Vale quirks

Matching, from [Vale v3.24.0 `internal/check/definition.go`](https://github.com/errata-ai/vale/blob/v3.24.0/internal/check/definition.go):

- Without `nonword`, tokens are wrapped as `(?m)\b(?:a|b)\b`. With `nonword: true`, as `(?m)(?:a|b)`.
- `raw` strings are joined and put **before** the token group (or after it with `append`).
- `ignorecase: true` adds `(?i)`. It is **not** the default.
- Substitution keys are regular expressions. Vale turns their capture groups into non-capture groups (`substitution.go`). `$1` in a replacement is applied to the matched text.
- `exceptions` remove matches. A project vocabulary (`Google/vocab.txt` is empty here) also does.
- Regular expressions can hold look-behind and look-ahead (Vale uses `regexp2`).
- Other keys: `scope` (heading, sentence, paragraph, raw, table.header, `~heading`), `level` (error, warning, suggestion), `action` (suggest, replace, remove, edit), `matchcase` (8 rules), `tests` (in PlainLanguage and a few others: usable as examples).
- `scope: heading` rules apply only to Thymer headings. `scope: raw`, table and link scopes mostly cannot apply.
- I found no commented-out list entries (`grep -cE '^\s*#\s*- '` is 0 in all folders).
- `level` is not an on/off flag. All rules are on in Vale when the style is selected.
- Company sets: Microsoft, Google, RedHat, Elastic.

## 12. Cannot apply to a note app (summary)

Spell check dictionaries (3 Vale spelling rules). AsciiDoc and module rules (RH-AsciiDoc, OpenShiftAsciiDoc). Table-header and raw-source scopes. Front matter and MDX handling in alex. Part-of-speech sequence rules (3).

## 13. Gaps

- I did not run any source, so no count was checked against the source's own loader.
- `moria.de` did not resolve. The Diction tarball is Debian's `orig` file. I did not compare it with the upstream file.
- For slopless class C rules I did not read all logic.
- I did not open `textlint-rule-helper`, `select-section`, `sentence-splitter`, or the slopless `shared/text/sentences.js` in full.
- The licence of Vale Std is MIT (checked on 2026-12-22, repository `vale-cli/Std`). I did not check the origins that its NOTICE names.
- I did not check whether Openly's rules are copies of Grammarly rules.
- [`research-sources-counts.md`](research-sources-counts.md) holds the checksums per file.
- Vale matching facts are from Vale v3.24.0; the latest tag is v3.32.0.
- Entry overlap between sources is not measured, except where a number is given.
