# Source decisions for revision 8

Date: 2026-12-22. Ticket: ttl-3cj. Versions, addresses and checksums are in `research-sources-counts.md`, part 2. All downloaded files that part 2 lists matched their sha256 value. No downloaded code ran.

A second script repeated these numbers on fresh downloads with matching checksums: the Vale files per key in part 2, the passive and repetition files, the entries of GNU Diction with and without a second field, `dict.txt:1854`, and the lines with U+FEFF. All agree.

Extra files at the same fixed versions have no reference checksum: LanguageTool `GermanWordRepeatRule.java` and `WordRepeatRule.java`, text-cli `rules_any.go` and `rules_en.go`, and the Vale v3.24.0 sources in `internal/check`.

Each path starts at the root of the source package or repository. Vale rule paths start at the style folder.

## 1. Which second fields are real replacements?

**Short answer.** Six sources give a **fix**, after a filter per entry. They are retext-simplify, rousseau simplicity, terminology, stop-words and plainlanguage.gov. The maps of Vale (`swap`) and proselint belong to them too. Treat these as **advice**: rousseau passive, GNU Diction (English and German), and text-cli filler and bureaucratic. weasel-words-german, too-wordy and slopless wordiness and redundancy have no second field.

The numbers come from a script that reads the form of the text only. It cannot tell if a replacement fits the sentence. A small random sample read by hand gave the notes in the last column.

Percentages are shares of the entries that have a second field. "Plain" means words that can stand in the sentence. "Remark" means an instruction, a comment, a placeholder or explained alternatives.

| List (file) | Entries / with second field | One plain | Several plain | Plain or omit | Omit only | Remark | Verdict | Sample by hand |
|---|---|---|---|---|---|---|---|---|
| retext-simplify (`package/lib/patterns.js`) | 327 / 327 | 53.2 | 39.8 | 2.1 | 4.3 | 0.6 | fix | about 22 of 25 fit |
| rousseau simplicity (`package/lib/en/data/simpler.js`) | 194 / 194 | 57.2 | 37.1 | 0 | 2.6 | 3.1 | fix | about 22 of 25 fit |
| rousseau passive (`package/lib/en/data/passive.js`) | 90 / 90 | 100 | 0 | 0 | 0 | 0 | **advice** | 0 fit: the value is a past tense form, wrong inside a passive (`forgotten` to `forgot`, l.100) |
| terminology pairs (`package/terms.jsonc`) | 189 / 189 | 99.5 | 0 | 0 | 0 | 0.5 (one false hit, l.275 is plain) | fix | 20 of 20 fit |
| terminology strings (same file) | 154 / 0 | - | - | - | - | - | fix (the entry itself is the correct case) | - |
| stop-words (`package/dict.txt`) | 2,015 / 56 | 100 | 0 | 0 | 0 | 0 | fix | all 56 read, fine except l.1854 (below) |
| plainlanguage.gov (`use-simple-words-phrases.md`) | 237 / 237 | 51.5 | 40.9 | 1.3 | 5.1 | 1.3 | fix | mostly fine; some second alternatives are odd (`minimize` to `decrease, method`) |
| GNU Diction en (`diction-1.14/en`) | 702 / 594 (84 none, 24 `!`) | 34.8 | 8.6 | 0 | 0 | 56.6 | **advice** | many plain ones break the sentence (`facilitated` to `help`) |
| GNU Diction de (`diction-1.14/de`) | 78 / 58 (18 none, 2 `!`) | 43.1 | 24.1 | 0 | 0 | 32.8 | **advice** | many need a new word order (`bekannt, dass` to `bekanntlich`, l.11); old spelling `daß`, `muß` |
| text-cli filler, German (`internal/lint/rules_de.go:21-35`) | 15 / 15 | 0 | 0 | 0 | 0 | 100 | **advice** | the value says "streichen" |
| text-cli bureaucratic, German (`rules_de.go:48-59`) | 12 / 12 | 0 | 0 | 0 | 0 | 100 | **advice** | values are explained alternatives |
| Vale Elastic | 326 | 92.6 | 0 | 0 | 0 | 7.4 | fix | about 20 sampled per package, mostly fine |
| Vale Google | 131 | 77.1 | 9.9 | 0 | 0 | 13.0 | fix | same |
| Vale Joblint | 4 | 100 | 0 | 0 | 0 | 0 | fix | - |
| Vale Microsoft | 424 | 95.5 | 0 | 0 | 0 | 4.5 | fix | same |
| Vale Openly | 57 | 64.9 | 0 | 0 | 0 | 35.1 | fix | same |
| Vale PlainLanguage with Strict | 672 | 61.6 | 38.4 | 0 | 0 | 0 | fix | same |
| Vale RedHat | 1,298 | 86.4 | 11.7 | 0 | 0 | 1.9 | fix | same |
| Vale Std | 72 | 76.4 | 0 | 0 | 0 | 23.6 | fix | same |
| proselint `misc` (`proselint/checks/misc/`) | 362 | 99.7 | 0 | 0 | 0 | 0.3 | fix | `accipitrine` style entries can break a/an agreement |
| proselint `redundancy` (`redundancy/`) | 477 | 99.8 | 0 | 0 | 0 | 0.2 | fix | - |
| proselint `nonwords` (`nonwords.py`) | 32 | 78.1 | 0 | 0 | 0 | 21.9 (two alternatives in one string) | fix, after a split on `' or '` | - |
| proselint `spelling` (464), `terms` (206), `needless_variants` (361), `typography` (80), `social_awareness` (53), `mondegreens` (8), `mixed_metaphors` (5), `psychology` (2) | all have one | 100 | 0 | 0 | 0 | 0 | fix | - |
| weasel-words-german (`package/weasel.js`) | no second field | | | | | | advice | - |
| too-wordy; slopless `wordiness-patterns.json`, `redundancy-patterns.json` | strings only | | | | | | advice | the message says "Replace it with direct wording" (`wordiness.js`) |

The 14 pairs in proselint `spelling/consistency.py` work in both directions. They are not in the table.

Examples (file paths as above):

| List | Plain replacements | Not plain |
|---|---|---|
| retext-simplify | l.355 `evidenced` to `showed`; l.866 `similar to` to `like`; l.803 `refer back` to `refer` | l.91 `aforementioned` to `remove`; l.121 `and/or` to `… or … or both` |
| rousseau simplicity | l.19 `accentuate` to `Stress`; l.503 `not unless` to `only if`; l.747 `utilize` to `use` | l.339 `use either word; not both`; l.515 `use either null or void` |
| rousseau passive | l.100 `forgot`; l.244 `shot`; l.280 `spun` (all wrong in place) | none |
| terminology | l.269 `overengineer$1`; l.292 `code review$1`; l.311 `should have$1` | none real |
| stop-words | l.514 `due to`; l.524 `for example`; l.949 `soon` | l.1854 `typically -> usually` (below) |
| plainlanguage.gov | l.137 `for`; l.231 `I`; l.246 `about` | l.14 `a or b or both`; l.146 `(omit) handles`; l.235 `(either one)` |
| Diction en | l.122 `collaborate`; l.513 `preventive`; l.662 `believed` | l.37 `like (or omit)`; l.274 `Use something more precise, ...`; l.622 `= there are` |
| Diction de | l.40 `bedeutet so viel wie`; l.47 `kaum`; l.71 `wäre sinnlos` | l.64, l.65 `Benutze "die"/"der", falls ...` |
| text-cli | none | `rules_de.go:32`, `:33` `streichen`; `:57` explained alternative |
| Vale | Elastic `Wordiness.yml:19` `hurt`; Microsoft `Wordiness.yml:22` `all`; RedHat `SimpleWords.yml:13` `plenty` | Microsoft `Terms.yml:21` `chatbot(s)`; RedHat `DoNotUseTerms.yml:20`, `:25` sentences; Elastic `DirectionalLanguage.yml:30` `the following [element]` |
| proselint | `redundancy/garner:30` `crisis`; `misc/capitalization.py:53` `June`; `terms/denizen_labels.py:37` `Neapolitan` | `redundancy/garner:12` `charged with...`; `nonwords.py:29` `discomfort' or 'discomfiture` |

### How to separate them by machine

1. Split alternatives by the separator of the list. retext: array elements. rousseau, plainlanguage.gov, Diction: `,`. Vale: `|`. proselint `nonwords`: `' or '`. Others: one value.
2. `(omit)`, `omit` or an empty string means delete. Exception: the Diction entry `leave out` has the real value `omit`, and Vale RedHat maps `leave out` to `omit` (`TermsErrors.yml:244`).
3. An alternative is a remark if it has `= ( ) [ ] " “ ” „ ? ! ; …`, has `. ` inside or ends with `.` (keep `etc.`, `a.m.`, `p.m.`), contains ` or ` or ` oder `, starts with a quote sign, starts with `avoid`, `rewrite`, `omit`, `leave out` or `streichen`, or has more than 7 words.
4. A list of special cases is still necessary: `remove` is an instruction in retext and rousseau (`aforementioned`), but a real word in Vale. Elastic `the label of the element` passes the rule but is a placeholder.
5. Strip U+FEFF from keys and values of rousseau. Lowercase the capital first letter of rousseau values. Unescape `\.` in proselint values.
6. The Vale `(s)` entries (GenderBias, GenderedTerms) could get a fix from the form of the match. Without that, they are remarks.

### Corrections to the existing research files

- U+FEFF is also in rousseau `replace` strings, not only in `value` strings (for example `simpler.js:72`, `:80`, `:148`). 6 `value` lines and 12 `replace` lines hold the character. `research-sources-en.md` is corrected.
- stop-words `dict.txt:1854` uses `->` and not `>`. The code splits on `\s*>\s*` (`package/out/index.js:70`), so the key is `typically -`. The entry never matches normal text. The 56 count includes it.

## 2. Vale keys

**Short answer.** The seven packages have 239 rule files without AsciiDoc; Std has 18 more, which PlainLanguage needs. No file uses `capitalize` or `vocab`.

Source lines are in `internal/check/` at Vale v3.24.0.

| Key | Files (7 packages / Std) | What it does | Source |
|---|---|---|---|
| `extends` | 239 / 18 | Rule type. Values with Std: `existence` 175, `substitution` 53, `capitalization` 6, `occurrence` 5, `conditional` 4, `sequence` 3, `spelling` 3, `repetition` 2, `consistency` 1, `metric` 1, `readability` 1, three `Std.*` parents 1 each | `definition.go:99` |
| `message` | 239 / 18 | Alert text with `%s` | `definition.go:103` |
| `level` | 238 / 18 (one Openly file has none) | `suggestion` 124, `warning` 77, `error` 55 (with Std) | `definition.go:100` |
| `link` | 194 / 0 | URL on the alert | `definition.go:102`, `:310` |
| `tokens` | 158 / 12 | List of expressions, joined as alternatives | `definition.go:187-188` |
| `ignorecase` | 135 / 9 (false in 15) | Adds `(?i)` | `definition.go:419-468` |
| `action` | 87 / 5 | Editor quick fix, not a text change by itself. Names: `replace` 51, `remove` 18, `edit`, `suggest` 2 (and one script `actions/NoGerundsInTitles.tengo`), `convert` 1 | `action.go:30-34`, `:174`, `:286-298`, `:362`, `:386` onward |
| `nonword` | 86 / 9 (95 true, with Std) | No `\b` around the pattern. `exceptions` and vocabulary do not apply in `existence` | `definition.go:188`; `existence.go:51-61` |
| `scope` | 66 / 3 | Which text: `sentence` 18, `raw` 16, `heading` 16, `paragraph` 3, `alt` 2, `raw & doc(pre)` 2, `table.header` 2, and one each of `text`, `list`, `link`, `~link`, `~heading`, `~text.frontmatter.navigation_title`, `[paragraph, list]`, `[list, sentence]`, `[sentence, heading]`, `[heading, sentence, list, alt, table.header, table.cell, table.caption, figure.caption]` | `scope.go:66`, `:132-171`; `definition.go:569` |
| `swap` | 50 / 3 | Map of expression to replacement | `substitution.go:21-30` |
| `tests` | 27 / 18 (PlainLanguage, Std) | Test cases. Removed before the rule is built | `definition.go:226-228` |
| `raw` | 17 / 1 | Expression put before the token group, outside `\b` | `definition.go:419-468`; `existence.go:62` |
| `exceptions` | 15 / 2 | Matches to drop. Case matters unless the entry has `(?i)` | `definition.go:470` onward; `existence.go:195` |
| `description` | 13 / 0 (Joblint) | Longer text for the alert | `definition.go:98` |
| `matchcase` | 8 / 0 (PlainLanguage) | The replacement takes the case of the match | `definition.go:108-115` |
| `match` | 5 / 1 (`$sentence` 6) | Required case form in `capitalization` | `capitalization.go:14-15`, `:90-94` |
| `indicators` | 2 / 0 (`:`) | A word after this sign may start with a capital | `capitalization.go:24` |
| `max`, `token`, `first`, `second` | 4 / 1 each (`token`: `\b(\w+)\b`) | `max`: limit of `occurrence` and `repetition`. `first`/`second`: `conditional` requires `second` if `first` occurs | `occurrence.go:15-20`, `:65`; `conditional.go:13-31`; `repetition.go:93` |
| `alpha` | 2 / 0 | `repetition` compares letter tokens only | `repetition.go:88` |
| `append` | 2 / 0 | Puts `raw` after the token group | `definition.go:419-468` |
| `filters`, `ignore`, `dictionaries`, `dicpath` | `filters` 2 (Elastic, RedHat); others 1 each | `spelling`: words to skip and dictionary files | `spelling.go:33-49` |
| `either` | 1 / 0 | `consistency`: pairs that must not both occur | `consistency.go:21-29` |
| `condition`, `formula`, `metrics`, `grade` | 1 / 0 each | `metric` and `readability` limits | `metric.go:31-32`, `:93`; `readability.go:15-64` |
| `exceptions+` | 1 / 0 (PlainLanguage) | Adds to the parent's `exceptions` (inferred from the name; the inheritance code was not read) | - |
| `code` | 1 / 0 (Openly `Spelling.yml`, false) | Deprecated | `definition.go:390` |
| `capitalize` | 0 | Capitalises replacements | `substitution.go:223`, `:491` |
| `vocab` | 0 (default true in code) | Project vocabulary counts as exceptions | `existence.go:33` |

Files by check. "Related" files do a different check in the same area.

| Check | Files |
|---|---|
| Passive voice | `Microsoft/Passive.yml`, `Google/Passive.yml`, `RedHat/PassiveVoice.yml`, `PlainLanguage/PassiveVoice.yml` (extends `Std/Grammar/PassiveVoice.yml`). None in Elastic, Joblint, Openly |
| Repeated word | `RedHat/RepeatedWords.yml`, `Elastic/Repetition.yml` |
| Sentence length | `Microsoft/SentenceLength.yml`, `Openly/SentenceLength.yml`, `RedHat/SentenceLength.yml`, `PlainLanguage/SentenceLength.yml` (extends `Std/Readability/SentenceLength.yml`) |
| Paragraph length | `PlainLanguage/ParagraphLength.yml` |
| Acronyms | `Google/Acronyms.yml`, `Microsoft/Acronyms.yml`, `PlainLanguage/Acronyms.yml` (extends `Std/Abbreviations/Acronyms.yml`), `RedHat/Definitions.yml`. Related: `Microsoft/AcronymArticles`, `AcronymPossessive`, `HeadingAcronyms`; `Elastic/PluralAbbreviations`; `Joblint/Acronyms.yml` (a substitution list) |
| Heading style | `Google/Headings.yml`, `Google/TableHeadings.yml`, `Google/HeadingPunctuation.yml`, `Google/TableHeadingPunctuation.yml`, `Microsoft/Headings.yml`, `Microsoft/HeadingPunctuation.yml`, `Microsoft/HeadingColons.yml`, `Microsoft/HeadingAcronyms.yml`, `RedHat/Headings.yml`, `RedHat/HeadingPunctuation.yml`, `RedHat/NoGerundsInTitles.yml`, `Openly/Titles.yml`, `Openly/HeadingsPunctuation.yml`, `Elastic/HeadingColons.yml`, `PlainLanguage/HowToHeadings.yml`, `Std/Headings/Capitalization.yml`, `Elastic/EndPuntuaction.yml` and `PlainLanguage/FAQ.yml` (last two added by ticket ttl-dux, a correction) |
| Readability | `Openly/Readability.yml`, `RedHat/ReadabilityGrade.yml` |

## 3. Checks that several sources have

**Short answer.** The sources disagree on case, limits and exceptions in most checks. The plugin needs one rule per check with one owner for each number.

Short names: WG = write-good, RS = textlint-rule-rousseau and `@textlint-rule/rousseau`, WS = `SublimeWritingStyle.py`, TC = text-cli (`internal/lint/`), PS = proselint (`checks/`), DI = GNU Diction, SL = slopless (`dist/rules/`).

| Check | Sources and files | Scope | Case | Limits | Exceptions | Contradictions |
|---|---|---|---|---|---|---|
| Repeated word | WG `lib/lexical-illusions.js:8-27`; RS `lib/en/lexical-illusion.js:13-33`; WS `:165`; Vale RedHat `RepeatedWords.yml`, Elastic `Repetition.yml` (tokens l.7/l.14); PS `lexical_illusions.py:20-27`; DI `diction.c:292-325`; LanguageTool `WordRepeatRule.java:102` | WG across line breaks; RS per section; PS phrases of 1-4 words; others adjacent words | Ignores case: WG, RS, WS (`sublime.IGNORECASE`, `:26`, `:38`), LanguageTool. Case matters: Vale (`ignorecase: false`), DI (compares characters) | None | PS: `had had`, `that that`. LanguageTool: numbers, emoji, single signs, names (`WordRepeatRule.java:52-72`) and the German list below. Others none | Case. RS reports at level CRITICAL, which textlint does not show. TC `repeated-word` is a different check: same content word within 40 words (`rules_any.go:227-245`, `lint.go:323`). SL `word-repetition` and `triple-word-repeat` also differ |
| Passive voice | WG `passive-voice/passive.js:179-183`; RS `lib/en/passive.js`; WS `:159-184`; Vale four files (part 2); TC `rules_en.go:118-123`, `:163` onward and `rules_de.go`; humanizer 39; klartext 20 | Sentence or line | All ignore case | TC: participle within 4 words (en), 12 words (de) | WG: `indeed`. RedHat: 7 (`PassiveVoice.yml:187`). PlainLanguage: 47 (`PassiveVoice.yml:11`). Microsoft, Google, RS: none. TC German: 25 participles. Union of the English ones: 52 | `is supported` is reported by Microsoft and Google, not by RedHat or PlainLanguage. PlainLanguage also allows an `-ly` word between (`PassiveVoice.yml:9`). WS takes 8 linking verbs; the others take `am are were being is been was be` |
| Sentence length | Vale Openly, PlainLanguage (Std), Microsoft, RedHat; TC `long-sentence` (`lint.go:316-317`); RS `readibility.js:61-88` | Sentence | - | 25 (Openly, Std, TC), 30 (Microsoft), 32 (RedHat). TC raises to warning above 35. RS: index above 12 only if more than 14 words | None | Three limits. The design uses 25 |
| Paragraph length | PlainLanguage `ParagraphLength.yml:9`; SL `metrics/paragraph-length.js:3` | Paragraph | - | 150 words; 6 sentences | None | Different units |
| Acronyms | Google, Microsoft `Acronyms.yml:8`, `:10`; RedHat `Definitions.yml:10`, `:12`; PlainLanguage and Std `Acronyms.yml:10-11` | Document (`conditional`) | Case matters | 3-5 capitals (Google, Microsoft, RedHat), 2-5 (PlainLanguage) | Google 54, Microsoft 54, RedHat 234, PlainLanguage with Std 83. Union 267; 48 are in all four | What counts as a definition: words plus `(ABC)` (Google, Microsoft, Std), any `(ABC)` (RedHat), either order (PlainLanguage) |
| Heading capitalisation | Google `Headings.yml`, `TableHeadings.yml`; Microsoft `Headings.yml`; RedHat `Headings.yml`; Std `Capitalization.yml:11`; Openly `Titles.yml`; SL `orthography/sentence-case.js`; humanizer 47; klartext 25 | Heading | - | SL: depth 1-2, more than 2 capitalised words after the first | Google 20, Microsoft 19, RedHat 278, Std 11, Openly none. Union 291. No Std heading rule runs, because PlainLanguage extends only 3 Std files | After a colon: Google wants lowercase (`Colons.yml`); Elastic `HeadingColons.yml:7` and Microsoft `HeadingColons.yml:7` want a capital. The German rules need word classes, so English sentence case must not run on German |
| Heading punctuation | Google `HeadingPunctuation.yml:12`; Microsoft `:12`; RedHat `:10`; Openly `HeadingsPunctuation.yml:7` | Heading | - | - | None | `?` and `!` are reported by Microsoft and RedHat only. `:` by Openly only. Google reports `.` after a lowercase letter or digit, Microsoft only after a letter |
| Readability | Openly `Readability.yml:8`; RedHat `ReadabilityGrade.yml:3`; SL (three formulas, off by default); RS ARI; TC `hard-sentence` (`lint.go:320-322`) | Document (Vale, SL); sentence (RS, TC) | - | Flesch ease below 70 (Openly), 61 (SL), 50 and 30 (TC); Flesch-Kincaid grade above 9 (RedHat); Coleman-Liau 12, Gunning fog 12 (SL); ARI 12 (RS) | None | Three different ease limits |
| Consistent spelling and signs | PS `spelling/consistency.py` (14 pairs), `typography/punctuation.py` (spacing); Openly `QuoteType.yml:5-7` | Document | - | - | None | Quotes: PS `typography/symbols.py:50-56` asks for curly quotes. SL `orthography/smart-quotes.js:3` reports curly quotes, also the apostrophe `’`. klartext 33 asks for straight quotes, humanizer 46 for German quotes |
| "so" at the start | WG `lib/starts-with-so.js:11-12`; RS `so.js`; RedHat `Conjunctions.yml:10`; Openly `So.yml:11`; DI `en:567-570`, `de` | Sentence; RedHat paragraph | WG, RS, Openly ignore case. RedHat: case matters | - | 3: `so that` (RedHat, DI), `so on`, `so as to` (DI entries of their own, `en:568-570`) | Openly matches only after a sign and a space, so never at the start of a paragraph. RedHat matches only at the start of a paragraph. WG misses a last sentence without an end mark. DI reports `so` anywhere as an intensifier |
| "there is" | WG `lib/there-is.js`; PlainLanguage `Openers.yml:9` and on; DI `en:616`, `:620-624` | Sentence; DI anywhere | WG ignores case; PlainLanguage: case matters (`Openers.yml`); DI ignores case | PlainLanguage: `who`, `that` or `which` within 1-2 words | DI has own entries for `there is reason to believe`, `there is no doubt that`, `there are not many` | WG reports each `there is` or `there are` at the start, but only in a sentence with an end mark; PlainLanguage only with a relative pronoun; DI reports it anywhere |

### German words that stand twice in correct German

Source: LanguageTool `languagetool-language-modules/de/src/main/java/org/languagetool/rules/de/GermanWordRepeatRule.java`. The class comment names `die die` (lines 38-40). Lines of the exceptions:

| Group | Words and condition | Lines |
|---|---|---|
| Names and titles | Late Late Show 54-57; Robben robben 59-69; Bora Bora 77; Tuk Tuk 81; Miu Miu 85; Dee Dee 226; Phi Phi 230; sapiens sapiens 209 | 54-230 |
| Adverbs and sounds | please (three times) 50-52; klein klein 71-75; Moin Moin 89; Na na 93; la la 97; ha ha 105; teils teils 109; Marsch Marsch 113; hip hip hurra 117; möp 122; gout 126; piep 130; bla 134; blah 138; oh 142; klopf 146; ne 150; cha 201; zack 205; peng 213; bye 217 | 50-217 |
| Verb plus noun or repeated noun | Fragen fragen 101-102; Fakten, Top, Toi, und, man (three times) 154-174; Arbeit 186; Üben 196; `nicht nicht kommunizieren` 221-223; Leben leben 319-320; Stellen stellen 323-324; die ferne Ferne 327-329; Essen essen 332-333 | 101-333 |
| Grammar | `das das nächste Mal` 178-184; `in in` after `*`, `/`, `:` 191-193; `wer wer` 233-238; `das das` 239-266, 273-287; `sie sie` 267-272; `der der` after a comma 288-292, 312-317; `die die` 293-311; underscores 336-337; `ihr ihr` 339-344 | 178-344 |
| Code conditions | `Sie sie` 364-367; `Waren waren` 369-372; `sie sie` after a subordinating word or a verb 373-383; spaced single letters `A B B A` 384-391 | 364-391 |

Many conditions use word classes, which the plugin does not have. For those, a word-only exception will be wider than the source.

## 4. slopless templates

**Short answer.** 102 templates. 30 have a slot with a value of several words. A split by number of words gives **137 rules**. These rules would also match mixtures that the source does not list.

| File (`dist/rules/...`) | Templates / with a slot | With a slot that has several-word values | Most such slots in one template | Rules after the split | Phrases: source / after the split |
|---|---|---|---|---|---|
| `academic-slop/data/academic-formula-frames.json` | 17 / 17 | 17 | 2 | 34 | 3,610 / 36,983 |
| `phrases/data/cliche-templates.json` | 16 / 16 | 0 | 0 | 16 | 37,104 / 37,104 |
| `phrases/data/corporate-abstraction-patterns.json` | 20 / 18 | 6 | 3 | 27 | 11,774 / 12,074 |
| `narrative-slop/data/narrative-cliches.json` | 49 / 31 | 7 | 1 | 60 | 417 / 417 |
| Total | 102 / 82 | 30 | 3 | **137** | 52,905 / 86,578 |

- Rule count: the product, over the slot positions of a template, of the number of different word counts. A template without such a slot gives 1 rule.
- "After the split" counts what rules with one word list per position would match. It exceeds the source in 15 templates (13 academic, 2 corporate). Example: two two-word values allow the crossed pairs too. The design asks for no mixtures (line 748); its figure of 205 rules belongs to that exact split, not to this one. I did not check the 205.
- There is no empty slot value and no optional part. The loader drops a value without word tokens (`shared/matchers/phrases.js:33-37`), and a missing slot matches nothing (`:44-46`). A part is a slot only if it is exactly `{name}` between spaces (`:18-31`).
- A slot name that occurs twice in one template chooses its value independently each time (`:38-53`). Two corporate templates do this.
- Matching uses lowercased word tokens (`shared/text/tokens.js`, `shared/text/normalize.js:7-13`). The four files use `findUnquotedTokenTemplateMatches`, which skips matches inside double quotes.

## 5. The 108 German headings

**Short answer.** words 39, line 27, code 24, reason 18.

| Source | words | line | code | reason | Covered at least in part |
|---|---|---|---|---|---|
| humanizer-de (72) | 21 | 20 | 17 | 14 | 43 |
| klartext (36) | 18 | 7 | 7 | 4 | 27 |
| Total (108) | **39** | **27** | **24** | **18** | 70 |

How to read the tables:

- Sources: humanizer-de `references/patterns.md` at `0d6f4f9e`; klartext `SKILL.md` at `d000b739`. "Heading" is the heading of the source without its severity tag and without "★ DEUTSCHSPEZIFISCH". "Line" is its line number.
- Kind: `words` = a list of words or phrases is enough; `line` = an expression for one line; `code` = a function that counts or reads structure; `reason` = no rule, because it needs understanding or does not apply to a note.
- The kind is a judgement from the prose. No pattern ran on text. The `words` rows cover only the listed phrases.
- Needs: `line` = one Thymer line is enough; `note` = the whole note.
- Limit: the number of hits from which the rule reports. `1 hit` = each match reports, as for the expressions of remove-slop-skill. A Thymer line counts as one paragraph.
  - `[source]` = the source itself sets the limit (`german_pattern_lint.py` or `rhythm_lint.py` of humanizer-de).
  - `[slop ...]` = the source sets none, so the limit of the same form in remove-slop-skill applies.
  - `[design ...]` = the design sets it.
  - **(P)** = proposed, because neither has one. These limits are on the decision list.
- Example: one German text that the heading means. For `reason` rows no rule reports it. A `/` separates two lines. `##` marks a heading, `-` a list item and `**` bold text.
- `Changed` in the last column: the row differs from the first draft in kind, need or limit. These rows are on the decision list.
- "slop" = remove-slop-skill: `lexikon.json` form numbers, or a check of `slop.py` (line numbers in `research-sources-counts.md`, part 3). text-cli checks are registered in `rules_de.go:150-182`.
- `(n/m)` = n of the m phrases that the catalogue lists match a German expression of slop or a text-cli phrase map (script count). A name without `(n/m)` is a judgement about the same effect.
- Two `reason` rows (humanizer-de 14 and 23) do not apply at all.

### humanizer-de (72)

| # | Line | Heading | Kind | Needs | Limit | Example | Already covered by | Reason or note |
|---|---|---|---|---|---|---|---|---|
| 1 | 105 | Übermäßige Betonung von Symbolik | words | line | 1 hit | Das Denkmal steht als Zeugnis für den Mut der Stadt. | slop 13 (3/5) | - |
| 2 | 125 | Werbesprache und Superlative | words | line | 1 hit | Die atemberaubende Altstadt lohnt sich. | slop 1, 3 (2/10) | The advertising cluster of the source script (`ad_boilerplate_cluster`) is left out: it finds whole advertising pages |
| 3 | 150 | Redaktionelle Kommentare und Meta-Sprache | words | line | 1 hit | Es ist wichtig zu bemerken, dass die Zahl stieg. | slop 32 (2/7) | - |
| 4 | 172 | Mechanische Konjunktionen | code | line | 2 connectors in one line [source] | Außerdem ist es neu. Zudem ist es billig. | slop konnektoren_sucht (form 41, other limit) | Changed: the source counts per paragraph |
| 5 | 192 | Abschnitts-Zusammenfassungen | line | line, sentence start | 1 hit | Es gibt drei Schulen. Insgesamt ist die Stadt gut versorgt. | slop 4, 33 (2/5); slop 42 in part | Changed: sentence start, because the bad example of the source has the word in the middle of the paragraph |
| 6 | 212 | Unpassendes „Fazit“ | line | line | 1 hit | ## Fazit | slop 42 | Changed: a `line` rule gets no line type, so it reports a line with only this word |
| 7 | 226 | Schlussfolgerungen mit zu starker Dichotomie | line | line | 1 hit | Trotz seiner Erfolge steht der Verein vor Herausforderungen. | slop 37 in part | - |
| 8 | 250 | Negative Parallelismen und abgehackte Verneinungen | line | line | 1 hit | Das ist nicht nur ein Werkzeug, sondern auch eine Haltung. | slop 16 (2/13), negations_countdown | The tail "X, nicht Y." is left out: the source reports it only from 4 hits and 3 per 1,000 words in a note |
| 9 | 286 | Trikolon und schematische Aufzählungen (Regel der Drei) | code | line; note and list | 1 group of three; a list of 3, 5, 7 or 10 items, longest at most 1.5 times the shortest [slop `trikolon`, `listen_reflex`] | Der Plan ist mutig, klar und günstig. | slop trikolon, listen_reflex | - |
| 10 | 305 | Oberflächliche Analysen mit Partizip I | words | line | 1 hit | Die Zahlen steigen, den Trend hervorhebend. | slop 24 (3/5) | - |
| 11 | 327 | Vage Autoritäten | words | line | 1 hit | Branchenberichte zeigen, dass der Markt wächst. | slop 36 (3/7) | - |
| 12 | 352 | Falsche Erweiterung („von... bis“) | line | line | 1 hit | Von klein bis groß sind alle dabei. | slop 29 | Whether the range is false needs understanding |
| 58 | 372 | Abstrakta-Stapel und Hypernym-Präferenz | code | note | 3 words of the list in a note [source] | Maßnahmen, Aspekte und Lösungen stehen im Plan. | slop nominalstil, text-cli nominalization (in part) | - |
| 60 | 386 | Synonym-Rotation für dieselbe Entität | reason | note | - | Hamburg wächst. Die Elbmetropole baut. | none | Must know that two words name one thing |
| 63 | 400 | Modalpartikel-Anomalie | reason | note | - | Das ist ja eben halt schon wichtig. | none | Depends on the intended register |
| 64 | 415 | KI-Marker-Vokabular | code | note | 3 marker words in a note [source] | Wir beleuchten das spannende, vielschichtige Thema. | slop 1 (10/24) | - |
| 65 | 442 | Kopula-Vermeidung | code | note | 2 hits in a note [source] | Das Haus dient als Büro. Es fungiert als Lager. | slop 6 (4/19) | - |
| 66 | 460 | Fake-Analyse-Anhang | line | line | 1 hit | Wir waren früh fertig, was die Effizienz unterstreicht. | slop 13, 24 (1/5) | - |
| 68 | 477 | Komparativ-Rahmung | line | line | 1 hit | Es geht weniger um Tempo als vielmehr um Ruhe. | slop 16 (1/6) | - |
| 13 | 506 | Übermäßige Fettschrift | code | note, bold | 5 bold parts in a note [source, design] | **Ziel**, **Plan**, **Team**, **Zeit**, **Geld** | slop markdown_deko (other limit) | - |
| 14 | 520 | Falsche Listen | reason | line, list | - | • Erster Punkt | none | Not applicable: Thymer has list lines |
| 15 | 534 | Emojis vor Überschriften | line | line, line start | 1 emoji in the first 4 characters [slop `markdown_deko`] | ## 🎓 Bildung | slop markdown_deko | Changed: a `line` rule gets no line type, so it reports the start of each line |
| 16 | 548 | Dash-Satzzeichen und Gedankenstrich-Cluster | code | note | 5 dashes and 15 per 1,000 words in one line, or 3 dashes in each of 4 lines [source] | Der Plan – neu – gilt – ab Mai – für alle – sofort. | slop gedankenstrich (other limit) | Changed: the source script has a limit |
| 69 | 586 | Struktureller Register-Kollaps | reason | note | - | kurz vorab: Die Migration ist vollständig abgeschlossen. lg | none | Must know the intended register |
| 17 | 614 | Briefartiges Schreiben | words | line | 1 hit | Mit freundlichen Grüßen | none (0/4) | - |
| 18 | 629 | Kollaborative Kommunikation | words | line | 1 hit | Ich hoffe, das hilft! | slop 47, 40, 1 (8/16); text-cli filler | - |
| 19 | 662 | Hinweise auf Wissensgrenzen | words | line | 1 hit | Bis zu meinem letzten Update gab es drei Werke. | slop 47, 48 (2/4) | - |
| 20 | 677 | Prompt-Ablehnung | words | line | 1 hit | Als KI-Sprachmodell kann ich das nicht beurteilen. | slop 47 (1/4) | - |
| 21 | 692 | Platzhaltertext | line | line | 1 hit | Sehr geehrte Frau [Name einfügen] | slop 48 (3/5) | - |
| 22 | 708 | Links zu Suchanfragen statt Referenzen | code | line | 1 address | Quelle: https://duckduckgo.com/?q=hafen (typed as plain text) | none | Changed (design): code, because the engine drops a match of a `line` rule that touches an address. It sees only an address in plain text, because a link is `<seg/>` |
| 23 | 724 | Markdown statt Wikitext | reason | line | - | **fett** statt Wikitext | none | Not applicable: Wikipedia only |
| 24 | 740 | Fehlerhafter Wikitext und KI-Tool-/Prozessartefakte | line | line | 1 hit | Der Hafen wächst. [cite: 1] | slop artefakte; text-cli filler (1/9) | - |
| 25 | 765 | Defekte Links | reason | note | - | Siehe die Seite, die einen Fehler 404 liefert. | none | Needs the network |
| 26 | 779 | Zitatfabrikation und unverifizierbare Referenzen | reason | note | - | Eine Studie von Muster (2021) nennt 87 Prozent. | slop artefakte (tracking part only) | Needs the cited source |
| 27 | 803 | Inkorrekte Referenzen-Format | line | line | 1 hit | Abgerufen am January 1, 2024. | none | Only the date part |
| 28 | 817 | Falsche Kategorien | line | line | 1 hit | [[Category:German Writers]] | none | Wikipedia only |
| 29 | 833 | Abrupte Abbrüche | code | note (last line) | the last line of the note is a paragraph of 4 words or more without an end mark **(P)** | Die Gründung der Stadt war | none | - |
| 30 | 847 | Wechsel im Schreibstil | reason | note | - | Die Bilanz ist solide. Echt jetzt, mega. | none | Needs a judgement of tone |
| 31 | 861 | Ausführliche Bearbeitungszusammenfassungen in Ich-Form | words | line | 1 hit | Ich habe einen Absatz über den Hafen ergänzt. | none (0/3) | Many false hits expected |
| 32 | 877 | Persuasive Autoritäts-Floskeln | words | line | 1 hit | Im Kern geht es um Vertrauen. | slop 4 (4/12); text-cli filler | - |
| 33 | 893 | Signposting und Ankündigungen | words | line | 1 hit | Schauen wir uns an, wie das geht. | slop 33, 1 (4/13) | - |
| 34 | 909 | Fragmentierte Überschriften | code | note, heading | a paragraph of 1 to 4 words directly after a heading [slop `dramatisches_fragment`] | ## Tempo / Tempo zählt. | slop dramatisches_fragment in part | - |
| 35 | 933 | Rhetorische Fragen als Fake-Engagement | words | line | 1 hit | Aber was bedeutet das für die Stadt? | slop hypophora; slop 35 (1/6) | - |
| 36 | 949 | Universelle Menschheitserfahrungs-Eröffnung | words | line | 1 hit | Seit Anbeginn der Zivilisation handeln Menschen. | slop 10 (2/7) | - |
| 37 | 965 | „In der heutigen X-Welt“ Framing | line | line | 1 hit | In der heutigen digitalen Welt zählt jede Seite. | slop 10 (4/7) | - |
| 38 | 981 | Aspirativer Unternehmensschluss | words | line | 1 hit | Die Möglichkeiten sind grenzenlos. | none (0/8) | - |
| 52 | 997 | Diff-verankertes Schreiben | words | line | 1 hit | Die Suche wurde jetzt ergänzt. | none (0/6) | - |
| 56 | 1023 | Aphorismus-Formeln | line | line | 1 hit | Vertrauen ist die Währung der Zusammenarbeit. | none (0/6) | - |
| 61 | 1045 | Isometrisches Dokument | code | note | 4 paragraphs or more whose sentence counts differ by at most 2 [source] | Es regnet. Es stürmt. / Es schneit. Es taut. / Es friert. Es hagelt. / Es donnert. Es blitzt. | slop gleichtakt (length part) | The form of list items and the weight of parts need understanding. Four paragraphs of one sentence also match |
| 62 | 1057 | Markerloser Schließzwang | reason | note | - | Damit ist die Grundlage gelegt. | none | Must judge if a sentence adds content |
| 67 | 1072 | Ankündigungs-Spaltsatz | line | line | 2 cleft sentences in one line **(P)** | Was fehlte, war Zeit. Was half, war Ruhe. | none (0/5) | The source says that one cleft sentence is fine |
| 71 | 1100 | Retroaktive Scheinnuance | words | line | 1 hit | Genauer gesagt war es in vielerlei Hinsicht gut. | text-cli filler (1/7) | Whether the second sentence is more exact needs understanding |
| 39 | 1130 | Passivkonstruktionen und subjektlose Fragmente | code | line | 1 passive [design `de.passive`] | Der Bericht wird geprüft. | text-cli passive | Fragments need understanding |
| 40 | 1157 | Konditional-Stapel | code | line | 3 of `wenn`, `falls`, `sofern` in one line **(P)** | Wenn das stimmt und wenn es hält, sofern niemand widerspricht, gilt es. | none | The source says "several" and gives no number |
| 41 | 1179 | Fehlkalibriertes epistemisches Vertrauen | words | line | 1 hit | Das hat die Arbeit zweifellos verändert. | slop 1 (1/7), absicherungs_stapel; text-cli modal-hedge | - |
| 53 | 1204 | Lückenfüllende Spekulation | words | line | 1 hit | Über die frühen Jahre ist wenig bekannt. | none (0/7) | Unlisted forms need understanding |
| 59 | 1236 | Erfundene Ich-Erfahrung und forcierte Lockerheit | words | line | 1 hit | Ehrlich gesagt: Mir ist genau das passiert. | slop 39, 34 (2/5) | Unlisted forms need understanding |
| 70 | 1254 | Verantwortungsverschleierung durch falsche Agency | reason | line | - | Die Kennzahl entschied den Stellenabbau. | none | Must know if the subject can act |
| 72 | 1288 | Pseudo-therapeutische Validierung | line | line | 1 hit | Du bist nicht zu sensibel. | slop 40 in part (0/4) | - |
| 42 | 1319 | Beleginkongruenz | reason | note | - | Laut der Studie stieg der Wert um 23 Prozent. | none | Needs the source |
| 43 | 1348 | Versteckte Unicode-Zeichen | line | line | 1 hit | Hafen (with U+200B in the word; write it as `Ha<U+200B>fen`) | slop artefakte | Keep the exceptions of the source: no-break space, emoji and flag sequences |
| 44 | 1374 | Standard-Kapitel ohne Substanz | reason | note, heading | - | ## Ausblick / Die Zukunft ist vielversprechend. | none | The heading alone is not the problem |
| 45 | 1411 | Anglizismus-Strukturen | words | line | 1 hit | Am Ende des Tages zählt das Ergebnis. | slop 8 (2/33); text-cli filler | False friends need understanding |
| 46 | 1452 | Falsche deutsche Anführungszeichen | line | line | 1 hit | Er sagte „Hallo” und ging. | none | Reports only `„` with a wrong closing mark. Changed: no conflict, klartext 33 has no rule now |
| 47 | 1479 | Englische Titel-Großschreibung | reason | line, heading | - | ## Der Komplette Leitfaden Für Teams | none | Needs word classes |
| 48 | 1500 | Englisches Dezimalformat und Datumsformat | line | line | 1 hit | Der Anteil liegt bei 3.5 Prozent. | none | - |
| 49 | 1516 | Apostroph-Fehler | line | line | 1 hit | Das ist Martin's Profil. | none | - |
| 50 | 1532 | Interpunktion bei Stichpunkt-Aufzählungen | code | note, list | a list of 3 items or more with and without a full stop **(P)** | - Obst. / - Brot / - Käse. | none | - |
| 51 | 1552 | Obsessive Parataxe | reason | note | - | Das Team las. Die Zahl stieg. Alle gingen. | slop anapher in part | Needs clause parsing |
| 57 | 1574 | Markdown-Struktur-Artefakte | code | note; heading, list, bold | 1 skipped heading level; 1 divider line directly before a heading [source]; 2 list items in a row with a bold lead [slop `markdown_deko`] | ## Installation / #### Voraussetzungen | slop markdown_deko in part | A table that should be one sentence needs understanding |
| 54 | 1617 | Doppelpunkt-Titel-Schema | code | note, heading | 2 headings with a colon, levels 1 to 3 [source] | ## Archive: die zweite Zeitbombe / ## Daten: der neue Hafen | none (slop doppelpunkt reads prose only) | - |
| 55 | 1652 | Gleichförmiger Satzrhythmus | code | note | 8 sentences or more with a length variation (standard deviation / mean) below 0.4; or a variation below 0.6 if more than 70 % of the sentences start with the subject; or 2 sentences that start with the same two words as one of the 2 sentences before [source] | Das Team las den Bericht. Die Chefin prüfte alle Zahlen. Der Rat wählte einen Termin. Die Firma baute ein Lager. Das Amt gab die Erlaubnis. Der Bus fuhr zum Hafen. Die Stadt zahlte die Miete. Der Verein bekam neue Räume. | slop gleichtakt, anapher | The source guesses the subject from word lists |

### klartext (36)

| # | Line | Heading | Kind | Needs | Limit | Example | Already covered by | Reason or note |
|---|---|---|---|---|---|---|---|---|
| 1 | 119 | Aufgeblähte Bedeutsamkeit, Vermächtnis und Breitentrends | words | line | 1 hit | Das Amt ebnet den Weg für neue Zahlen. | slop 13, 1, 6 (9/16) | - |
| 2 | 132 | Aufgeblähte Notabilität und Medienerwähnung | words | line | 1 hit | Sie hat eine aktive Social-Media-Präsenz. | none (0/6) | - |
| 3 | 145 | Oberflächliche Analysen mit Partizip-Konstruktionen | line | line | 1 hit | Das Dach ist grün, was die Vielfalt verdeutlicht. | slop 24; (1/7) | - |
| 4 | 158 | Werbe- und Marketingsprache | words | line | 1 hit | Das Dorf liegt eingebettet in Hügel. | slop 3, 1 (6/17) | - |
| 5 | 171 | Vage Zuschreibungen und Worthülsen | words | line | 1 hit | Experten sind sich einig, dass es hilft. | slop 36 (3/8) | - |
| 6 | 184 | Formelhaftes "Herausforderungen und Zukunftsaussichten" | words | line | 1 hit | Es bleibt abzuwarten, ob das gelingt. | slop 37, 2 (2/9) | - |
| 7 | 201 | Überstrapaziertes "KI-Vokabular" | words | line | 1 hit | Das Angebot ist facettenreich. | slop 1 (11/32) | - |
| 8 | 214 | Nominalstil und Verbvermeidung | words | line | 1 hit | Die Durchführung von Tests dauert. | slop nominalstil, text-cli nominalization (not the phrases, 0/13) | - |
| 9 | 227 | "Jedoch/allerdings"-Vermeidung von "aber" | words | line | 1 hit | Der Start gelang, jedoch spät. | slop 2 (1/8) | The absence of "aber" would need the whole note |
| 10 | 240 | Genitivketten | line | line | 3 genitive groups in a row **(P)** | die Prüfung der Folgen des Urteils des Gerichts | none | No limit in the source |
| 11 | 251 | Archaische Demonstrative und Amtsdeutsch | words | line | 1 hit | Diesbezüglich gibt es seitens der Leitung nichts. | text-cli bureaucratic (4/16); slop 2 (4/16) | - |
| 12 | 264 | "Sowohl...als auch"-Übernutzung | line | line | 2 pairs `sowohl ... als auch` in one line **(P)** | Sowohl A als auch B helfen sowohl C als auch D. | none | No limit in the source. One line needs no code |
| 13 | 275 | Abstraktionswörter | words | line | 1 hit | Im Bereich Ernährung gibt es viele Aspekte. | none (0/14) | - |
| 14 | 288 | Aufzählende Absatzanfänge | line | line, paragraph start | 1 hit | Darüber hinaus gibt es eine Suche. | slop konnektoren_sucht; text-cli bureaucratic (1/10) | - |
| 15 | 309 | Übertriebene Formalität und fehlende Umgangssprache | reason | note | - | Es empfiehlt sich, die Werte zu prüfen. | none | Depends on the register |
| 16 | 322 | Negative Parallelismen | line | line | 1 hit | Es ist nicht bloß ein Lied, es ist ein Zeichen. | slop 16 | - |
| 17 | 333 | Dreiergruppen-Übernutzung | code | line | 1 group of three [slop `trikolon`] | Es gibt Vorträge, Debatten und Kontakte. | slop trikolon | - |
| 18 | 344 | Elegante Variation (Synonym-Karussell) | reason | note | - | Der Held siegt. Die Hauptfigur kehrt heim. | none | Must know that two words name one thing |
| 19 | 359 | Falsche Spannbögen | line | line | 1 hit | Vom Urknall bis zum Frühstück erklärt er alles. | slop 29 | Whether the range is false needs understanding |
| 20 | 370 | Passivkonstruktionen und subjektlose Sätze | code | line | 1 passive [design `de.passive`] | Es wurde festgestellt, dass Daten fehlen. | text-cli passive | Phrases without a form of `werden`, such as "es sei darauf hingewiesen", need a list of phrases |
| 21 | 381 | Gedankenstrich-Übernutzung | code | line | 1 dash [slop `gedankenstrich`] | Er kam – und ging. | slop gedankenstrich | Changed: with this limit, one line is enough. Same hit as slop gedankenstrich: one rule |
| 22 | 392 | Fettdruck-Übernutzung | code | note, bold | 3 bold parts in a paragraph [design, slop `markdown_deko`] | Wir nutzen **OKRs**, **KPIs** und **BSC**. | slop markdown_deko | Changed (design): scope note |
| 23 | 403 | Listen mit fetten Inline-Überschriften | code | note, bold and list | 2 list items in a row [design, slop `markdown_deko`] | - **Leistung:** besser / - **Sicherheit:** höher | slop markdown_deko | - |
| 24 | 416 | Emojis | line | line, line start | 1 emoji in the first 4 characters [slop `markdown_deko`] | 🚀 Start im Herbst | slop markdown_deko | Changed: as humanizer-de 15 |
| 25 | 429 | Übertriebene Großschreibung in Überschriften | reason | line, heading | - | ## Globale Ziele Und Neue Partner | none | Needs word classes |
| 26 | 440 | Fragmentierte Überschriften | code | note, heading | a paragraph of 1 to 4 words directly after a heading [slop `dramatisches_fragment`] | ## Tempo / Tempo ist wichtig. | slop dramatisches_fragment in part | "Generic" needs understanding |
| 27 | 457 | Übernutzung zusammengesetzter Adjektive und Anglizismen | words | line | 1 hit | Ein datengetriebener, praxisnaher Ansatz. | slop 1 (1/13) | - |
| 28 | 474 | Chatbot-Kommunikationsartefakte | words | line | 1 hit | Lassen Sie es mich wissen. | slop 47, 40 (6/13); text-cli filler | - |
| 29 | 487 | Wissensstand-Disclaimer | words | line | 1 hit | Soweit bekannt, wurde die Firma 1994 gegründet. | slop 47, 48 (2/5) | - |
| 30 | 498 | Schmeichlerischer/unterwürfiger Ton | words | line | 1 hit | Das ist eine ausgezeichnete Frage! | slop 40 | The source gives examples, no list |
| 31 | 507 | Ankündigungen und Meta-Kommentare | words | line | 1 hit | Ohne weitere Umschweife: die Zahlen. | slop 33, 1 (4/8) | - |
| 32 | 520 | Pseudotiefe und Autoritäts-Floskeln | words | line | 1 hit | Was wirklich zählt, ist Ruhe. | slop 4, 1 (4/7); text-cli filler | - |
| 33 | 531 | Typografische Anführungszeichen | reason | line | - | Er nannte es “fertig”. | none | Changed (design): German uses its own marks (humanizer-de 46) |
| 34 | 540 | Füllphrasen | words | line | 1 hit | Aufgrund der Tatsache, dass es regnete, blieben wir. | slop 32, 6, 10 (5/13); text-cli bureaucratic (1) | - |
| 35 | 558 | Übertriebenes Hedging | code | line | 3 hedge terms in one sentence [slop `absicherungs_stapel`] | Es könnte möglicherweise unter Umständen helfen. | slop absicherungs_stapel; text-cli modal-hedge | - |
| 36 | 567 | Generische positive Schlusssätze | words | line | 1 hit | Es stehen spannende Zeiten bevor. | none (0/7) | - |

## 6. Group of every list after stage 1

Sections 6 to 10 belong to ticket ttl-dux.

**Short answer.** Every source in the design's source table gets a group below. Three rules decide the cases that the design leaves open. A list that joins a code rule takes the group of that code rule. A list goes where the group table names its content. All other lists of a source go to the group that the group table names for the source.

"Design" means `docs/designs/thymer-textlint.md`. The group IDs are at design:866-884, the stage 1 lists at design:847-854, and the code rules at design:939-952. Paths of other files start at the root of the source package.

| Source and list | File | Group | Reason when a second group fits |
|---|---|---|---|
| proselint `cliches`, `industrial_language`, `mixed_metaphors` | `proselint/checks/{cliches,industrial_language}/`, `mixed_metaphors.py` | `cliche` | design:870 names clichés and jargon |
| proselint `redundancy` | `proselint/checks/redundancy/` | `wordy` | the content is wordiness |
| proselint `hedging`, `weasel_words` | `hedging.py`, `weasel_words.py` | `weak` | design:869 |
| proselint `spelling`, `terms`, `misc.capitalization`, `typography.diacritical_marks` | `spelling/`, `terms/`, `misc/capitalization.py`, `typography/diacritical_marks.py` | `terms` | these are spelling lists (design:872). The 14 consistency pairs are code, also `terms` |
| proselint `social_awareness` (with `nword`) | `social_awareness/` | `considerate` | design:871 would give `usage`. The content is considerate language |
| proselint `typography` (other checks), `dates_times` | `typography/`, `dates_times/` | `signs` | punctuation and number format |
| proselint `lexical_illusions` | `lexical_illusions.py:20` | `repeat` | joins the code rule (design:941) |
| proselint `annotations`, `archaism`, `malapropisms`, `misc` (other checks), `mondegreens`, `needless_variants`, `nonwords`, `oxymorons`, `psychology`, `skunked_terms`, `uncomparables` | `proselint/checks/` | `usage` | design:871 |
| proselint `restricted` | `restricted/` | `usage` (with a reason) | off in the source |
| `write-good`: `too-wordy`, `there-is` | stage 1 | `wordy` | design:849 |
| `write-good`: `weasel`, `adverb`, `so` | stage 1 | `weak` | design:850 |
| `write-good`: `no-cliches`; `e-prime`; `passive`; `illusion` | stage 1 | `cliche`; `usage`; `passive`; `repeat` | design:851-853 |
| `weasel-words-german` | stage 1 | `weak` | design:850 |
| `max-comma`; `no-empty-section`; `no-unmatched-pair` | stage 1 | `length`; `sections`; `pairs` | design:854 |
| `retext-simplify` | `lib/patterns.js` | `wordy` | design:849 |
| Writing Style: weak words, extra words | `SublimeWritingStyle.sublime-settings:2-10` | `weak` | |
| Writing Style: passive voice; repeated word | same file; `SublimeWritingStyle.py` | `passive`; `repeat` | design:941-942 |
| `rousseau`: `so`, `weasel`, `adverbs` | `lib/en/so.js`, `weasel.js`, `adverbs.js` | `weak` | |
| `rousseau`: `simplicity`; `passive`; `lexical-illusion` | `lib/en/` | `wordy`; `passive`; `repeat` | design:868 |
| `rousseau`: readability | `lib/en/readibility.js` | `length` | |
| `rousseau`: three sentence checks | `lib/en/sentence-start.js`, `sentence-end.js`, `sentence-uppercase.js` | `signs` | spaces and small first letter (design:882) |
| GNU Diction, English and German | `diction.js` reader | `wordy` | design:868 |
| plainlanguage.gov | word table | `wordy` | design:868 |
| `terminology` | list | `terms` | design:872 |
| `stop-words`, `hedges`, `fillers` | lists | `weak` | design:869 |
| `alex` / `retext-equality` (all patterns) | `lib/en.js` | `considerate` | design:874 |
| `cuss`, rating 1 (285 words) and 2 (1,255) | `index.js` | `considerate` | design:874 |
| `cuss`, rating 0 (255 words) | `index.js` | `mild-words` | design:875 |
| `slopless`: `cliches`, `genre-cliches`, `self-help-cliches`, `narrative-cliches`, `corporate-speak`, `jargon-faker` | `dist/rules/phrases/`, `narrative-slop/` | `cliche` | design:870 |
| `slopless`: `redundancy`, `wordiness`, `simplicity` | `dist/rules/phrases/`, `words/` | `wordy` | same content as the `wordy` sources |
| `slopless`: `skunked-terms`, `uncomparables` | `dist/rules/phrases/` | `usage` | same as proselint |
| `slopless`: `em-dashes`, `exclamation-density`, `hidden-unicode-controls` | `dist/rules/orthography/` | `signs` | as `gedankenstrich` (design:923) |
| `slopless`: `paragraph-length`, `sentence-case`, `coleman-liau`, `flesch-kincaid`, `gunning-fog` | `dist/rules/metrics/`, `orthography/` | `length` | design:881. The three formulas are off (`dist/presets/everything.js`) |
| `slopless`: `required-terms`, `recommended-terms` | `dist/rules/term-policy/` | `terms` | the user's names |
| `slopless`: the other 56 of the 77 rules, with all templates, `smart-quotes` and `weasel-attribution` | `dist/presets/everything.js` | `machine` | design:873 and design:956 |
| Vale Microsoft, Google, Red Hat, Elastic: word lists | style folders | `company` | design:876 |
| Vale, all seven packages: files that join a code rule | design:939-952 | group of the code rule | one problem, one finding |
| Openly `A11Y`, `GenderBias` | `Openly/` | `considerate` | |
| Openly `Anthropomorphism`, `But`, `E-Prime`, `FutureTense`, `Link`, `UnclearAntecedent`, `Spelling` (reason) | `Openly/` | `usage` | design:871 |
| Openly `Clarity`, `ThereIs`, `VerbingNouns` | `Openly/` | `wordy` | `there-is` is `wordy` (design:849) |
| Openly `Hedging`, `So` | `Openly/` | `weak` | `so` joins a `weak` pattern (design:954) |
| Openly `Hyphens` | `Openly/` | `terms` | spelling list |
| Openly `QuoteType` | `Openly/` | `signs` | design:950 |
| Openly `HeadingsPunctuation`, `Titles`, `Readability`, `SentenceLength` | `Openly/` | `length` | code rules |
| Joblint `Acronyms`, `TechTerms` | `Joblint/` | `terms` | maps of names |
| Joblint: the other 15 files | `Joblint/` | `considerate` | design:874 |
| PlainLanguage `DoubleNegatives`, `HiddenVerbs`, `Legalese`, `Omit`, `Openers`, `SimpleWords`, `Wordy`, `Strict/Words`, `Will`, `NounStack` | `PlainLanguage/styles/PlainLanguage/` | `wordy` | |
| PlainLanguage `Modifiers` | same | `weak` | |
| PlainLanguage `Jargon` | same | `cliche` | design:870 |
| PlainLanguage `Pronouns` | same | `considerate` | maps "he or she" to "they" |
| PlainLanguage `CrossReferences`, `Definitions`, `ExceptionsFirst`, `LinkText`, `Only`, `PDFLinks`, `Shall`, `Slashes` | same | `usage` | |
| PlainLanguage `PassiveVoice` | same | `passive` | design:942 |
| PlainLanguage `Acronyms`, `FAQ`, `HowToHeadings`, `ParagraphLength`, `SentenceLength` | same | `length` | code rules |
| `text-cli` filler; modal hedge | `rules_de.go:20,40` | `weak` | |
| `text-cli` officialese; noun style | `rules_de.go:47,63` | `wordy` | design:868 names officialese. Noun style is wordiness, not length |
| `text-cli` passive voice | `rules_de.go:86` | `passive` | design:943 |
| `weasel-words-german` | | `weak` | |
| `remove-slop-skill`: 48 lexicon entries and the checks except `gedankenstrich` | `lexikon.json` | `machine` | design:873, 923 |
| `remove-slop-skill` `gedankenstrich` | code | `signs` | design:923 |
| `humanizer-de` 39, `klartext` 20 | headings | `passive` | design:943 |
| `humanizer-de`, `klartext`: all other numbers | headings | `machine` | design:873 |
| LanguageTool `style.xml`, German and English | stage 6 | `lt-style` | |
| LanguageTool `grammar.xml`, German and English | stage 6 | `lt-grammar` | |

The `own` group holds only the user's patterns. It has no source.

The design's source table (design:721-741) lists these sources. Each has a row above: `write-good` with its sub-packages, `weasel-words-german`, `max-comma` with `no-empty-section` and `no-unmatched-pair`, proselint, Writing Style, `alex` with `retext-equality` and `cuss`, `retext-simplify`, `hedges` and `fillers`, plainlanguage.gov, GNU Diction, `terminology`, `stop-words`, `rousseau`, `slopless`, the Vale packages, `text-cli`, `remove-slop-skill`, `humanizer-de` and `klartext`, and LanguageTool.

The proselint count is confirmed: `proselint/config/default.json` names 24 groups and only `restricted` is off. The 23 others are `annotations`, `archaism`, `cliches`, `dates_times`, `hedging`, `industrial_language`, `lexical_illusions`, `malapropisms`, `misc`, `mixed_metaphors`, `mondegreens`, `needless_variants`, `nonwords`, `oxymorons`, `psychology`, `redundancy`, `skunked_terms`, `social_awareness`, `spelling`, `terms`, `typography`, `uncomparables` and `weasel_words`.

## 7. Which code rules does LanguageTool also report by default?

**Short answer.** LanguageTool reports these by default in both languages: repeated words, unmatched brackets and quotes, a small first letter, spacing around commas and dots, a missing space between sentences, double spaces, repeated sentence beginnings, and mixed spelling variants. It does **not** report these by default: sentence length, paragraph length, passive voice, readability, headings, acronyms, empty sections, comma count, or mixed quotation marks.

Commit `d094dda29d76a4e557c3f9c36bbcc9704eaedea0`. A rule with the tag `picky` does not run at the default level (`JLanguageTool.java:1228-1229`). The Java files have no reference checksum in the counts file.

"core" is `languagetool-core/src/main/java/org/languagetool/rules/`. "en" and "de" are `English.java` and `German.java` in `languagetool-language-modules/<code>/src/main/java/org/languagetool/language/`. A number after `en:` or `de:` is the line that registers the rule.

| Code rule | English | German | Rule ID, registration | Off by default, where |
|---|---|---|---|---|
| Repeated word | yes | yes | `ENGLISH_WORD_REPEAT_RULE` en:187; `GERMAN_WORD_REPEAT_RULE` de:165 | no |
| Unmatched brackets | yes | yes | `EN_UNPAIRED_BRACKETS` en:185; `UNPAIRED_BRACKETS` de:147 | no |
| Unmatched quotes | yes | yes | `EN_UNPAIRED_QUOTES` en:186; `DE_UNPAIRED_QUOTES` de:148 | no |
| Small first letter of a sentence | yes | yes | `UPPERCASE_SENTENCE_START` en:167, de:149 | no |
| Missing space before a sentence | yes | yes | `SENTENCE_WHITESPACE` en:172, de:162 | no |
| Space before the final mark | yes | yes | `COMMA_PARENTHESIS_WHITESPACE` en:163, de:143. Code `CommaWhitespaceRule.java:148-151`. German also `LEERZEICHEN_VOR_AUSRUFEZEICHEN_ETC` `grammar.xml:78667` | no |
| Comma and space (not a code rule) | yes | yes | same rule | no |
| Double space (not a code rule) | yes | yes | `WHITESPACE_RULE` en:171, de:153; German also `DOPPELTES_LEERZEICHEN` `grammar.xml:78561` | no |
| Consistent spelling | yes, partly | yes, own list | `EN_WORD_COHERENCY` en:194; German `WordCoherencyRule` de:174 | no. English covers 6 of the 14 proselint pairs (script, `coherency.txt`) |
| Same word starts sentences (not a code rule) | yes | yes | `ENGLISH_WORD_REPEAT_BEGINNING_RULE` en:189; `GERMAN_WORD_REPEAT_BEGINNING_RULE` de:166 | no. `STYLE_REPEATED_SENTENCE_BEGINNING` de:197 is off (`StyleRepeatedSentenceBeginning.java:48`) |
| Comma count | no | no | none found in Java or XML | |
| Empty section | no | no | none. `EMPTY_LINE` is another rule and is off (`EmptyLineRule.java:46`) | |
| Sentence length | no | no | `TOO_LONG_SENTENCE` en:176, de:179, 40 words | `picky` (`LongSentenceRule.java:53`) |
| Paragraph length | no | no | `TOO_LONG_PARAGRAPH` en:177, de:157 | `setDefaultOff` and `picky` (`LongParagraphRule.java:48,60`) |
| Passive voice | no | no | English `PASSIVE_VOICE` `style.xml:6542` (`default="off"`, `picky`, line 6518), `PASSIVE_VOICE_SIMPLE` `style.xml:806` (`picky`, line 699). German `PASSIVE_SENTENCE_DE` de:181 | German off: `PassiveSentenceRule.java:37,44`, `AbstractStatisticSentenceStyleRule.java:48,80-81,106-107`. English: only narrow cases stay on, for example `ABLE_TO_PASSIVE` `style.xml:6502` |
| Readability, per paragraph | no | no | `READABILITY_RULE_*` en:200-201, de:193-194 | `setDefaultOff` (`ReadabilityRule.java:71-72`, `GermanReadabilityRule.java:41-55`) |
| Mixed quotation marks | no | no | no rule for straight and curly marks in one text. `EN_CONSISTENT_APOS` en:183 checks apostrophes only and is off (`ConsistentApostrophesRule.java:40`). `EN_QUOTES` `grammar.xml:138248` asks for curly marks, `picky` | |
| Heading rules (capitals, end, wording) | no | no | none found by ID or name in the XML files | |
| Acronyms without explanation | no | no | none found by ID or name | |
| Noun style | no | no | none found. `FOUR_NN`, `THREE_NN` `style.xml:6281,6356` are off and count noun chains | |
| Stacked hedges | no | no | none found | |
| Dashes (`gedankenstrich`, `em-dashes`) | no | no | `DASH_RULE` `grammar.xml:112166` is `picky`; `EN_DASH_RULE` en:193 is `picky` (`AbstractDashRule.java:40`). German `DashRule` de:171 is about compound words | |

The XML files are `languagetool-language-modules/<code>/src/main/resources/org/languagetool/rules/<code>/`. LanguageTool loads `style.xml` beside `grammar.xml` (`Language.java:336`).

"None found" comes from a script that searched rule IDs and names with patterns. It is not proof of absence. 
**Second comparison (ttl-zjn.37, 2026-12-23).** This one covers all 107 code rules, also those of `remove-slop-skill`, `slopless`, `humanizer-de` and `klartext`. It read the rules that `English.java` and `German.java` register at the same commit, and searched the IDs and names of the four XML files. LanguageTool itself did not run. Four more rules get the mark `lt`:

| Code rule | Default rule of LanguageTool | What only Prose reports |
|---|---|---|
| `any.same-start` | `ENGLISH_WORD_REPEAT_BEGINNING_RULE`, `GERMAN_WORD_REPEAT_BEGINNING_RULE`: three sentences in a row with the same first word (`WordRepeatBeginningRule.java`) | In English, sentences that start with "The", "A" or "An" |
| `en.repeated-sentence-starts` | The same English rule | The same articles, and sentences that do not follow each other directly |
| `en.triple-sentence-repeat` | The same English rule | Sentences with the same frame, such as "can still" |
| `en.consistent-spacing` | `WHITESPACE_RULE`: each double space (`MultipleWhitespaceRule.java`) | Nothing. A finding needs a double space in the note |

These come near, and get no mark, because they report another problem:

- `any.connector-start`, `en.formal-transition-density` and `de.connector-pile` count different connectors. LanguageTool reports only the same adverb at the start of two sentences in a row.
- `de.rhythm` reports mostly an even length of the sentences, and repeated starts only as a second sign.
- `de.cut-off` and `de.mixed-list-end`: `PUNCTUATION_PARAGRAPH_END` is `picky`.
- `any.short-sentences`, `de.hedges` and the rules that count words: `StyleRepeatedVeryShortSentences`, `SentenceWithModalVerbRule`, `GermanFillerWordsRule` and `StyleTooOftenUsed...Rule` are off by default. `EnglishRepeatedWordsRule` is `picky`.

For the `lt` mark of the design (design:273): mark repeated word, unmatched pair, small first letter, the sentence-space checks and consistent spelling, and the four rules of the second comparison. Do not mark length, passive or readability.

## 8. Data that stage 1 takes from a later source, or from a source without a list

**Short answer.** Stage 1 needs notices for `no-unmatched-pair`, `max-comma`, `no-empty-section`, `write-good`, `passive-voice` and `rousseau`. If the repeated-word rule of stage 1 carries the exceptions of design:941 and design:955, it also needs LanguageTool (LGPL) and proselint (BSD-3-Clause). Only one of the 52 English passive exceptions, `indeed`, comes from a stage 1 source.

| Code rule or helper | Data | Origin (file:line) | Licence | Copyright line | Notice in stage 1 |
|---|---|---|---|---|---|
| Unmatched pair | pair marks | `no-unmatched-pair` `src/parser/PairMaker.js:14` | MIT | Copyright (c) 2018 azu | yes |
| Comma count, English limit 4 | default | `max-comma` `src/textlint-rule-max-comma.js:10-13` | MIT | Copyright (c) 2016 azu | yes |
| Comma count, German limit 6 | number | no origin found (design:915 only) | unverified | none | none known |
| Empty section | no data; the check | `no-empty-section` `src/textlint-rule-no-empty-section.js` | MIT | Copyright (c) 2016 azu | yes |
| Repeated word | the check | `write-good` `lib/lexical-illusions.js:1` (credits a script by Matt Might). It has no exceptions | MIT | Copyright (c) 2014-2019 Brian Ford | yes |
| Repeated word | "had had", "that that" | `proselint/checks/lexical_illusions.py:25` (stage 5c). LanguageTool `EnglishWordRepeatRule.java:66-69` has wider forms | BSD-3-Clause | Copyright © 2014–2015, Jordan Suchow, Michael Pacer, and Lara A. Ross | yes, if used |
| German double words | exceptions (section 3) | LanguageTool `GermanWordRepeatRule.java` (stage 6) | LGPL-2.1-or-later | Copyright (C) 2009 Daniel Naber | yes, if used |
| Passive voice | 175 irregular participles, exception `indeed` | `passive-voice` 0.1.0 `passive.js:1,179-181` | MIT (`package.json:19`) | **none**: the package has no `LICENSE` file; author Brian Ford | yes, name the author |
| Passive voice | "beaten", "shaved", "undergone", "withdrawn" | `rousseau` 2.0.4 `lib/en/data/passive.js:8,240,332,356` (stage 5b) | Apache-2.0 | Copyright 2014 FriendCode Inc. (`LICENSE:189`) | yes, with the licence text |
| Language word lists, 88 German and 80 English words | lists | `docs/trial/language.mjs:7-13` (commit c54204f), own prototype | own | none | no. The origin of the words is not written down (unverified) |
| Abbreviations for sentence ends | two expressions | `docs/trial/language.mjs:15-18` (commit c54204f), own prototype | own | none | no. Origin unverified |

German passive voice (`text-cli`) is stage 5d, so stage 1 needs no data for it.

**Exceptions of `en.passive`.** Stage 1 has `indeed` only (`passive.js:180`). The other 51 come with stage 5c: `RedHat/PassiveVoice.yml:187` has 7 and `PlainLanguage/PassiveVoice.yml:11` has 47. The union with `indeed` is 52. So "is supported" (design:942) is still reported in stage 1.

`docs/research-2026-12-22.md` says that `rousseau` has no filled-in copyright line. `LICENSE:189` has one.

## 9. `retext-simplify` 8.0.0 entries with `omit: true`

**Short answer.** 21 of 327 entries have `omit: true`. 14 have an empty `replace` list and 7 also have replacements. The source code only changes the message; it adds no empty replacement. The reader should give deletion as the first replacement, then the listed words. So a bulk fix, which takes findings with exactly one replacement, skips these 7.

`lib/patterns.js`, line of the entry:

| Entry | Line | Replacements |
|---|---|---|
| addressees are requested | 63 | please |
| appropriate | 133 | proper, right |
| currently | 261 | now |
| in terms of | 520 | as, for, with |
| is responsible for | 586 | handles |
| on the other hand | 694 | but, so |
| procure | 771 | buy, get |
| be advised (188), in the process of (533), inter alia (564), it is (593), literally (609), overall (710), put simply (796), take action to (902), the month of (909), the use of (916), there are (920), there is (924), type (952), very (983) | | none: deletion only |

`lib/index.js:60-62` copies `pattern.replace` into `expected`. `lib/index.js:66-72` adds ", remove it" to the message when `omit` is set. `lib/index.js:83-84` hands `expected` to the message.

**`remove-slop-skill` `lexikon.json`.** 48 entries, with 276 German and 170 English expressions.

| Entries with | Count |
|---|---|
| at least one German expression | 32 |
| at least one English expression | 31 |
| both | 31 |
| German only (entry 8) | 1 |
| English only | 0 |
| neither (9, 12, 18, 19, 22, 23, 25, 26, 28, 30, 31, 41, 43, 44, 45, 46) | 16 |

The 16 without an expression are in neither language count. Five of them need understanding (9, 12, 28, 31, 46) and 11 are checks in code.

## 10. Names

### Vale `existence` files with `scope: heading`

**Short answer.** There are 11 in the seven packages without `Std`, as expected. The list of section 2 lacked two; it is corrected there.

| File | Line of `scope` |
|---|---|
| `Google/HeadingPunctuation.yml` | 6 |
| `Microsoft/HeadingAcronyms.yml` | 5 |
| `Microsoft/HeadingColons.yml` | 6 |
| `Microsoft/HeadingPunctuation.yml` | 6 |
| `RedHat/HeadingPunctuation.yml` | 7 |
| `RedHat/NoGerundsInTitles.yml` | 5 |
| `Openly/HeadingsPunctuation.yml` | 5 |
| `Elastic/EndPuntuaction.yml` | 6 |
| `Elastic/HeadingColons.yml` | 6 |
| `PlainLanguage/FAQ.yml` | 7 |
| `PlainLanguage/HowToHeadings.yml` | 7 |

Other types also use this scope: `Google/Headings.yml:5`, `Microsoft/Headings.yml:5`, `Openly/Titles.yml:5` and `RedHat/Headings.yml:7`.

### Vale keys in the seven packages

**Short answer.** 34 top-level keys, in 239 files. `Std` adds no other key.

`action`, `alpha`, `append`, `code`, `condition`, `description`, `dicpath`, `dictionaries`, `either`, `exceptions`, `exceptions+`, `extends`, `filters`, `first`, `formula`, `grade`, `ignore`, `ignorecase`, `indicators`, `level`, `link`, `match`, `matchcase`, `max`, `message`, `metrics`, `nonword`, `raw`, `scope`, `second`, `swap`, `tests`, `token`, `tokens`.

### `slopless` frames of `generic-signposting`

**Short answer.** The rule is in `dist/rules/syntactic-patterns/lead-ins/generic-signposting.js`. Most frames need no word classes. Three frame files use `compromise`, and so does one guard.

| Frame | File (`lead-ins/`) and line | Needs `compromise` |
|---|---|---|
| Phrase lists: transition, consultation, note, question, answer, frame, sequence | `generic-signposting.js:13,14,22,23,35,48,55` | no |
| "X is to Y", "what ... frame", formulaic setup, generated formula, "the fun part is:" | `generic-signposting.js:109,120,154,163,229` | no |
| Abstract cost | `private/abstract-cost-frame.js:91` | no |
| Component assignment (works on sentence pairs) | `private/component-assignment-frame.js:211` | no |
| Evaluative colon | `private/evaluative-colon-frame.js:192` | no |
| Relative discourse | `private/relative-discourse-frame.js:111` | no |
| Discourse evaluation (five matchers) | `private/discourse-evaluation.js:90,112,130,141,184,197` | no |
| Evaluative; reaction | `private/evaluative-frame.js:45`; `private/reaction-frame.js:3` | no |
| Evaluative object | `private/evaluative-object-frame.js:92` (adjective test) | yes |
| Importance | `private/importance-frame.js:79` | yes |
| Narrow | `private/narrow-frame.js:184`, `narrow-frame-constraints.js` | yes |
| Guard for measured "narrow" clauses, at the start of the phrase matching | `private/narrow-frame.js:221` | yes |

Not every frame without word classes fits a `line` expression. Component assignment looks at two sentences.

## 11. The 77 rules of slopless

**Short answer.** 19 rules are lists or templates, 51 are code, one has several forms, three have a reason, and three become one readability rule. No rule is on at first. The two halves of the code rules have about 5,639 and 5,672 lines of source code.

| Form | Rules | Ticket |
|---|---|---|
| list | 15 | ttl-zjn.32 |
| template | 2 | ttl-zjn.32 |
| list and template | 2 | ttl-zjn.32 |
| code, first half | 25 | ttl-zjn.33 |
| code, second half, with `fragment-stacking` | 26 | ttl-zjn.34 |
| line, code and reason (`generic-signposting`) | 1 | `line` in ttl-zjn.32, code in ttl-zjn.33 |
| reason | 3 | ttl-zjn.32 |
| one code rule for three formulas | 3 | ttl-zjn.32 |
| Total | **77** | |

How to read the tables:

- Source: npm package `slopless` 0.2.42, preset `presets/everything.js`. The rules come from its code, read as data. No code of the source ran, and no rule ran on text.
- Form: `list` = phrases become word patterns. `template` = a word pattern with a word list per slot. `line` = an expression for one line. `code` = a function in `src/coderules/`. `reason` = no rule.
- Scope: `line` = one Thymer line, which counts as one paragraph. `note` = the whole note, because the rule reads sections, headings or several lines.
- Limit: the count from which the rule reports. All limits come from the source, except `recommendedCount`, which comes from the design. A window of sentences never crosses a line if the scope is `line`.
- Group: from part 6.
- State: the state at first. A rule is on only if it offers a replacement or its group is in `defaultOn`. No rule of slopless offers a replacement, and none of its groups is in `defaultOn`. The three formulas are also off in the preset. A phrase that another source has too shares one rule, and that rule can be on because of the other source.
- LanguageTool: what version `d094dda2` reports by default.
  - `no` = checked in the source of LanguageTool, mostly in part 7.
  - `n of m` = a script compared the words with the default rules of `grammar.xml` and `style.xml`. It could read only the 1,850 of 5,605 rules that name plain words. So the number can be too low. Two rules about a space inside a contraction do not count, because the script did not check spaces.
  - `?` = not compared. Stage 6 compares each rule with LanguageTool again.
- Some limits differ from the summary in [section 10 of the English research](research-sources-en.md#10-slopless-0242). A script counted the lists again: 23 transitions, 17 markers of significance, and 8 fixed texts with 2 citation marks. Use the numbers of this table.

### Lists and templates (19)

| Rule | Form | Scope | Limit | Group | State | LanguageTool |
|---|---|---|---|---|---|---|
| `academic-boilerplate` | list | line | 1 hit of 20 phrases | `machine` | off | 0 of 20 |
| `academic-formula-frames` | template | line | 1 hit of 17 templates | `machine` | off | ? |
| `tortured-phrases` | list | line | 1 hit of 6 phrases | `machine` | off | 0 of 6 |
| `cliches` | list, template | line | 1 hit of 831 phrases and 16 templates | `cliche` | off | 1 of 831 (`CHOMPING_AT_THE_BIT`) |
| `corporate-speak` | list, template | line | 1 hit of 102 phrases and 20 templates. Two phrases have exceptions: "double-click on" near a word such as "button" or "file", and "next-generation growth" near a word such as "company" or "legal" | `cliche` | off | 0 of 102 |
| `genre-cliches` | list | line | 1 hit of 51 phrases | `cliche` | off | 0 of 51 |
| `humble-bragger` | list | line | 1 hit of 2 phrases | `machine` | off | 0 of 2 |
| `jargon-faker` | list | line | 1 hit of 4 phrases. No hit if the next word is a literal object: 22 words after "debug our" and "debug your", 11 words after "optimizing for" | `cliche` | off | 0 of 4 |
| `llm-disclaimer` | list | line | 1 hit of 29 phrases: 17 at the start of a sentence, also after "however," or "but", and 12 anywhere | `machine` | off | 0 of 29 |
| `prohibited-phrases` | list | line | 1 hit of 10 phrases | `machine` | off | 0 of 10 |
| `redundancy` | list | line | 1 hit of 79 phrases | `wordy` | off | 2 of 79 (`FREE_GIFT`, `CLOSE_SCRUTINY`) |
| `self-help-cliches` | list | line | 1 hit of 60 phrases | `cliche` | off | 0 of 60 |
| `seo-filler` | list | line | 1 hit of 32 phrases | `machine` | off | 0 of 32 |
| `skunked-terms` | list | line | 1 hit of 6 phrases | `usage` | off | 0 of 6 |
| `uncomparables` | list | line | 1 hit of 404 phrases: 11 comparing words with 37 adjectives, without 3 exceptions. "At least" and "at most" do not count | `usage` | off | 2 of 404 (`VERY_UNIQUE`) |
| `weasel-attribution` | list | line | 1 hit of 35 phrases | `machine` | off | 0 of 35 |
| `wordiness` | list | line | 1 hit of 53 phrases | `wordy` | off | 2 of 53 (`BECAUSE_OF_THE_FACT_THAT`, `WITH_THE_EXCEPTION_OF`) |
| `prohibited-words` | list | line | 1 hit of 9 words. No hit in a sentence about the word itself, such as "the banned word robust", or with a word of its literal field, such as "robust" with "antibiotic" | `machine` | off | 0 of 9 |
| `narrative-cliches` | template | line | 1 hit of 49 templates. The source reports only the first hit of a sentence, and only if the sentence has at most 80 words and no "because" or "since" | `cliche` | off | ? |

Together they have 1,733 phrases and 102 templates (script count).

### Code rules, first half (25)

| Rule | Form | Scope | Limit | Group | State | LanguageTool | Half |
|---|---|---|---|---|---|---|---|
| `negation-reframe` | code | note | 1 hit of "not X, it is Y". The second part may stand in one of the next 4 lines | `machine` | off | ? | first |
| `contrastive-aphorism` | code | note | 1 hit in a sentence or a pair of sentences. A pair of evidence and limitation may stand in two lines | `machine` | off | ? | first |
| `blame-reframe` | code | line | 1 sentence with a blame noun, a causal cue and a growth noun | `machine` | off | ? | first |
| `affirmation-closers` | code | note | 2 closers in the last sentence of a section, or 1 formula sentence of at most 6 words anywhere | `machine` | off | ? | first |
| `boilerplate-conclusion` | code | note | 1 closing frame, for most kinds only in the last 3 sentences of the note. A formula has at most 12 words | `machine` | off | ? | first |
| `false-question` | code | note | 1 question as the last sentence of a section | `machine` | off | ? | first |
| `formulaic-challenges` | code | line | 1 concession with a recovery in the next 4 sentences | `machine` | off | ? | first |
| `summative-closer` | code | line | 1 sentence with one of 37 starts. No hit with a digit, ":", "because" or "since" | `machine` | off | 0 of 37 starts | first |
| `response-wrapper` | code | line | 1 hit of 17 sentence starts, 9 phrases anywhere, or the frames for ability and limits | `machine` | off | ? | first |
| `actually-overuse` | code | note | 2 uses of "actually" | `machine` | off | ? | first |
| `hedge-stacking` | code | line | 2 of 8 words in one sentence | `machine` | off | no | first |
| `llm-vocabulary` | code | line | 3 of 62 words in a line of at most 90 words, or in 4 sentences of at most 65 words | `machine` | off | 0 of 62 words | first |
| `llm-vocabulary-density` | code | line | 4 hits of 75 words, in the same window as `llm-vocabulary` | `machine` | off | 0 of 75 words | first |
| `quietly-overuse` | code | note | 2 uses of "quietly" and more than 1 per 1,000 words | `machine` | off | ? | first |
| `simplicity` | code | line | 2 of 5 words, in the same window as `llm-vocabulary` | `wordy` | off | 0 of 5 words | first |
| `artifact-placeholders` | code | line | 1 hit of 8 fixed texts or 2 citation marks, outside double quotes | `machine` | off | 0 of 8 texts | first |
| `colon-dramatic` | code | line | 1 colon after one of 10 markers, with at most 5 words and no comma after it | `machine` | off | ? | first |
| `em-dashes` | code | line | each em dash without a space on both sides | `signs` | off | no | first |
| `exclamation-density` | code | line | 2 exclamation marks | `signs` | off | ? | first |
| `fake-timestamps` | code | line | 1 clock time with AM or PM in a sentence without a date word, a label or a year | `machine` | off | ? | first |
| `hidden-unicode-controls` | code | line | each of 17 characters | `signs` | off | ? | first |
| `sentence-case` | code | note | a heading of level 1 or 2 with 3 capitalized words after the first word | `length` | off | no | first |
| `smart-quotes` | code | line | 1 finding per sentence with a curly mark | `machine` | off | no; `EN_QUOTES` asks for the opposite | first |
| `paragraph-length` | code | line | 7 sentences | `length` | off | no | first |
| `word-repetition` | code | line | 6 uses of one word of 4 letters or more. "That" does not count | `machine` | off | no; `EN_REPEATEDWORDS` is `picky` and has its own word list | first |

### Code rules, second half (25)

| Rule | Form | Scope | Limit | Group | State | LanguageTool | Half |
|---|---|---|---|---|---|---|---|
| `semantic-thinness` | code | line | 1 sentence that fits one of 243 templates and has no concrete detail. Most kinds allow 12 words | `machine` | off | ? | second |
| `superficial-analysis` | code | line | 1 clause at the end of a sentence that claims significance | `machine` | off | ? | second |
| `authority-padding` | code | line | 1 hit | `machine` | off | ? | second |
| `uncited-authority` | code | line | 1 sentence of 5 words or more with no digit, citation or named source | `machine` | off | ? | second |
| `softening-language` | code | line | 2 of 5 kinds of signal in one sentence | `machine` | off | ? | second |
| `universalizing-claims` | code | line | 1 broad subject with a verb in the next 6 words. No hit in a question or with a digit | `machine` | off | ? | second |
| `boilerplate-framing` | code | line | 1 hit at the start of a sentence | `machine` | off | ? | second |
| `formal-transition-density` | code | line | 3 sentences that start with one of 23 transitions, in a line of at most 120 words or in 5 sentences of at most 80 words | `machine` | off | 0 of 23 words | second |
| `lesson-framing` | code | line | 1 hit | `machine` | off | ? | second |
| `llm-openers` | code | note | 1 hit in the first sentence of a section | `machine` | off | ? | second |
| `observer-guidance` | code | line | 1 hit | `machine` | off | ? | second |
| `significance-density` | code | note | 3 sentences that start with one of 17 markers, and 3 per 1,000 words | `machine` | off | 0 of 17 markers | second |
| `demonstrative-emphasis` | code | note | 3 sentences of 3 to 12 words, such as "That is the point." | `machine` | off | ? | second |
| `empty-emphasis` | code | line | 1 sentence | `machine` | off | ? | second |
| `repeated-predicate-end` | code | note | 3 of 7 sentences with one of 14 endings, at most 90 words together | `machine` | off | ? | second |
| `repeated-sentence-starts` | code | line | 3 sentences with the same first 2 words, in a line of at most 120 words or in 5 sentences of at most 70 words | `machine` | off | in part: `ENGLISH_WORD_REPEAT_BEGINNING_RULE` | second |
| `triple-sentence-repeat` | code | line | 3 sentences in a row with the same uncommon first word, 2 with the same frame of a list of 10, or 3 with a modal verb and "still" | `machine` | off | in part: `ENGLISH_WORD_REPEAT_BEGINNING_RULE` | second |
| `triple-word-repeat` | code | line | 1 series "A, B, and C" of listed words | `machine` | off | ? | second |
| `required-terms` | code | note | a term of `requiredTerms` is missing. The list is empty at first, so there is no finding | `terms` | off | no | second |
| `recommended-terms` | code | note | fewer than `recommendedCount` (1) terms of `recommendedTerms`. The list is empty at first, so there is no finding | `terms` | off | no | second |
| `body-action-density` | code | line | 3 cues of one group, movement or body, in a line of at most 95 words or in 4 sentences of at most 60 words | `machine` | off | ? | second |
| `emotion-telling` | code | line | 1 sentence with a person, a linking verb and an emotion word | `machine` | off | ? | second |
| `empty-beat` | code | line | 1 sentence | `machine` | off | ? | second |
| `low-information-beat-density` | code | line | 4 of 27 words in a line of at most 95 words or in 5 sentences of at most 65 words. No hit with one of 20 concrete words | `machine` | off | ? | second |
| `perception-verb-density` | code | line | 3 verbs in a line of at most 80 words, or 2 in 3 sentences of at most 45 words. "Look for", "up", "under" and "into" do not count | `machine` | off | ? | second |

### Rules that need `compromise` in the source (5)

| Rule | Form | Scope | Limit | Group | State | LanguageTool | Half |
|---|---|---|---|---|---|---|---|
| `fragment-stacking` | code | line | 2 fragments with "no" in a row, 2 fragments with a closing sentence or 3 sentences in all, or a clause with 2 short continuations. It uses the word lists of the source | `machine` | off | ? | second |
| `generic-signposting` | line, code, reason | line | 1 hit. See the table of its frames | `machine` | off | ? | first (one frame) |
| `quietly-filler` | reason: needs word classes | - | - | `machine` | no rule | - | - |
| `silently-filler` | reason: needs word classes | - | - | `machine` | no rule | - | - |
| `flat-action-cadence` | reason: needs word classes | - | - | `machine` | no rule | - | - |

The frames of `generic-signposting`. The files are in the table of [part 10](#slopless-frames-of-generic-signposting):

| Frame | Form |
|---|---|
| Phrase lists, "X is to Y", "what ... frame", formulaic setup, generated formula, "the fun part is:" | line |
| Abstract cost, evaluative colon, relative discourse, discourse evaluation, evaluative, reaction | line |
| Component assignment | code, first half, because it reads two sentences |
| Evaluative object, importance, narrow | reason: needs word classes |
| Guard for measured "narrow" clauses | Left out with the narrow frame |

### Readability (3)

| Rule | Form | Scope | Limit | Group | State | LanguageTool |
|---|---|---|---|---|---|---|
| `coleman-liau` | code, part of `en.readability-slopless` | note | index above 12 | `length` | off, also in the source | no |
| `flesch-kincaid` | code, part of `en.readability-slopless` | note | Flesch reading ease below 61 | `length` | off, also in the source | no |
| `gunning-fog` | code, part of `en.readability-slopless` | note | index above 12 | `length` | off, also in the source | no |

### The two halves

| Half | Rules | Families | Lines of source code |
|---|---|---|---|
| First | 25, and the frame "component assignment" | contrast, closers, assistant text, words, signs, length | 5,403 + 236 = 5,639 |
| Second | 25, and `fragment-stacking` | thin meaning, authority, generalization, lead-ins, repetition, terms, narrative | 4,888 + 784 = 5,672 |

- A line of source code is a line that is not empty, not a comment and not an import. Only code that a single rule uses counts. Shared helpers and JSON files do not count. The largest JSON part is the 36 files of `semantic-thinness` with 3,844 lines.
- The lines measure how much a person must read. They do not measure the time to write a rule.
- Each family stays in one half, so rules with shared helpers are built together. The one exception is "component assignment", a lead-in frame.
- After the first half, 26 temporary reasons remain: the 25 code rules of the second half and `fragment-stacking`. "Component assignment" is part of the entry `generic-signposting`, so it has no temporary reason of its own.
