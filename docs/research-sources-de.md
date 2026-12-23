# German rule sources and LanguageTool files

Ticket: `ttl-2b5`. Date: 2026-12-22.
Licences: see `research-2026-12-22.md`. This file does not repeat that work.
All counts come from the files at the fixed versions below. Downloads were read only. Nothing from them was run.

Conversion words used here:

- **W**: word or phrase pattern.
- **R**: regular expression on a line.
- **C**: code rule (scope `line` or `note`).
- **N**: no pattern. The reader records a reason.

## Summary

| Source | Fixed version | Entries | Conversion |
|---|---|---|---|
| GNU Diction, `de` | 1.14 | 78 | 74 W or R, 4 R (inside a word) |
| text-cli | `99e3c3843e9e71b37efe51af8402be512295d59d` (= v0.7.0) | 5 named rules, 27 phrases in two of them | 2 lists to W, 3 C |
| weasel-words-german | npm 0.1.0 | 28 | W |
| remove-slop-skill | `3006c5d5836e3b909c45fe5416ad375b1329385b` | 48 | R, C, 5 N |
| humanizer-de | `0d6f4f9e93ae6475eb4a7a7b3b2da8687ff12158` | 72 | W, R, C, N |
| klartext | `d000b739f74e6c90f966353d93816a5326b15661` | 36 | W, R, C, N |
| LanguageTool | `d094dda29d76a4e557c3f9c36bbcc9704eaedea0` | 4718 / 512 / 5572 / 535 rules | existing trial mapping |

GitHub archive form: `https://codeload.github.com/<owner>/<repo>/tar.gz/<sha>`. The top folder in the archive is `<repo>-<sha>/`.

## 1. GNU Diction 1.14, German list

**Version and URL.** 1.14. Project URL: `https://moria.de/~michael/comp/diction/diction-1.14.tar.gz`.
`moria.de` did not resolve from the research machine. The file was taken from
`https://deb.debian.org/debian/pool/main/d/diction/diction_1.14.orig.tar.gz`
(sha256 `da012fb3a5cba6566d238cda869b0cecdbef0452780c4d368100a840472fd7fc`).
It was not compared byte by byte with the moria file.

**Files.** `diction-1.14/de` (the list). `diction.c` defines the matching. `sentence.c` splits sentences.

**Format.** ISO-8859-1, LF. One entry per line: `[space]phrase<TAB>suggestion<TAB>beginner flag`.

**Entry and count.** One line. Name: the phrase. `grep -avc '^#\|^$' de` gives **78**. No comment lines, no empty lines, no duplicate phrases, no third column. 18 entries have no suggestion.

**Matching in the source** (`diction.c`):

- A line with a leading space (74 lines) matches at a word start and must end at a word end. The space is not part of the phrase.
- A line without a leading space (4 lines: `Und`, `faktor`, `instanz`, `verbrauch`) matches only **inside** a word: the two characters before it are letters. It never matches a whole word.
- A lower-case letter in the pattern matches both cases. An upper-case letter matches only itself.
- `~` at the end is a wildcard. The German list has none.
- Longer entries are tried first.
- A suggestion that starts with `!` reports nothing but consumes the text. `so dass` and `so daß` use this. They stop the entry `so`.
- A suggestion `=phrase` points to another entry. The German list has none.

**Conversion.**

| Entries | Conversion |
|---|---|
| Leading space, lower-case | W, whole words, any case. The suggestion goes into the message. It is advice text, so no fix |
| Leading space, capital (`Abnahme`, `Zunahme`, `Paradigma`, `Seiteneffekt`, `Kontrollstruktur`) | R or a case-bound test: the first letter must be a capital |
| `faktor`, `instanz`, `verbrauch` | R: `(?<=[A-Za-zÄÖÜäöüß]{2})faktor(?![A-Za-zÄÖÜäöüß])` |
| `Und` | N. The capital `U` must stand inside a word, so it matches almost nothing |
| `so` | W with the exception `so dass` / `so daß` |
| Phrases with a comma (`bekannt, dass`) | R if a word pattern cannot hold a comma |

**Old spelling.** Ten phrases contain `daß`. Seven of them already have a `dass` twin in the list. Three have no twin, so the reader must add one:

- `konnte gezeigt werden, daß`
- `nicht anzunehmen, daß`
- `zu berücksichtigen, daß`

Suggestions also use old spelling (`muß`, `so daß`). The reader must write `muss` and `so dass`.

**Quirks.** Decode as Latin-1. `größer wie`, `bzw.` (with dot) and `macht Sinn` are ordinary entries. The abbreviations that `sentence.c` knows for German are only `Dr`, `bzw`, `etc`, `sog`, `usw`.

## 2. text-cli

**Version.** `KLIXPERT-io/text-cli` at `99e3c3843e9e71b37efe51af8402be512295d59d` (tag v0.7.0).
URL: `https://codeload.github.com/KLIXPERT-io/text-cli/tar.gz/99e3c3843e9e71b37efe51af8402be512295d59d`.
The npm package `text-cli` is a different project. No `@klixpert/text-cli` was found on npm.

**Files.** `internal/lint/rules_de.go` (German rules and word lists), `internal/lint/lint.go` (limits), `internal/textproc/segment.go` (words and sentences). All are Go.

**Entry and count.** One named rule. The design names five: `passive`, `nominalization`, `filler`, `modal-hedge`, `bureaucratic`. List sizes (counted with a `python3 -I` script over the string literals of each variable):

| Variable | Size |
|---|---|
| `deFillers` | 15 |
| `deBureaucratic` | 12 |
| `deModalHedges` | 14 |
| `deNominalSuffixes` / `deNominalWords` / `deNominalExceptions` | 14 / 4 / 33 |
| `dePassiveAuxiliaries` / `dePrefixParticiples` / `deSeparablePrefixes` | 5 / 10 / 41 |
| `dePartizipIEndings` / `deParticipleExceptions` / `deFunctionWords` | 6 / 25 / 150 |

**Conversion.**

- `filler` (W, severity info): eigentlich, gewissermaßen, sozusagen, quasi, im Grunde, letztendlich, durchaus, relativ, sehr, wirklich, natürlich, selbstverständlich, praktisch, im Prinzip, gegebenenfalls. The suggestion is advice ("streichen" = delete).
- `bureaucratic` (W, severity warn): im Rahmen von/der/des, zum Zwecke der/des, unter Berücksichtigung, in Bezug auf, hinsichtlich, bezüglich, seitens, aufgrund der Tatsache, nicht zuletzt. The suggestion is advice.
- `passive` (C, scope line, warn). Function: `passive(sentence)`.
  1. Auxiliaries: werden, wird, wurde, wurden, worden.
  2. For each, look forward up to **12** words. Stop at a clause break (one of `, ; : – — ( )`).
  3. Take the last participle in that window. If there is none, take the word directly before the auxiliary, if it is a participle.
  4. Use each participle once.
  - A participle is not capitalised, ends in `t` or `en`, is not in `deParticipleExceptions`, and does not end in end/ende/enden/endem/ender/endes. It also must do one of: start with `ge` and have 5+ characters; start with a prefix of `dePrefixParticiples` and have prefix length + 4; start with a separable prefix + `ge` and have prefix length + 5.
- `nominalization` (C, **scope note**, warn). A hit is a capitalised word that is in `deNominalWords`, or has 6+ characters, is not in `deNominalExceptions` and ends in a suffix of `deNominalSuffixes`. A following `von` belongs to the span.
- `modal-hedge` (C, **scope note**, info). Words: könnte, könnten, würde, würden, sollte, sollten, müsste, müssten, dürfte, dürften, hätte, hätten, wäre, wären.
- Limits of the two density rules: report only if the text has **3+** hits, **40+** words and a density of at least **0.06** (nouns) or **0.025** (hedges). Report the first **5**.

**Quirks.**

- Phrases are matched on lower-case words, longest first, inside one sentence.
- A word is letters and digits, with `' ’ ‘ ´ - ‐` inside, and `.` or `,` only between digits.
- A sentence ends at `. ! ? …` before a space and a non-lower-case character, or at a empty line. A dot after 1-2 digits, after one letter, or after an abbreviation does not end it. The abbreviation list is in `segment.go`.
- `rules_any.go` also has language-neutral rules (long sentence, readability). The design does not name them.

## 3. weasel-words-german

**Version.** npm 0.1.0: `https://registry.npmjs.org/weasel-words-german/-/weasel-words-german-0.1.0.tgz`.
Git: `TimKam/weasel-words-german` at `22745de90be4a13fb7d6f1c4e41aedf686a56f53` (no tags). `weasel.js` is the same in both. `LICENSE` differs in the year (2016 / 2017).

**Files.** `package/weasel.js`: the arrays `weasels` and `exceptions`.

**Entry and count.** One word or phrase. Name: itself. `sed -n "/weasels *=/,/\]/p" weasel.js | grep -oE "'[^']*'" | wc -l` gives **28**:

äußerst, diverse, einige, enorm, exzellent, extrem, ganz schön, gewöhnlich, größtenteils, interessant, interessanterweise, komplett, meistens, offensichtlich, riesig, sehr, selbstverständlich, signifikant, substantiell, überaus, überraschend, überraschenderweise, viel, viele, weitgehend, wenige, winzig, ziemlich.

**Conversion.** W, any case, no replacement. `viele` and `wenige` have an exception: no report after `zu ` (`zu viele`).

**Quirks.** The source uses an ASCII `\b`. So `äußerst`, `überaus`, `überraschend` and `überraschenderweise` do not match after a space. Use the Unicode word boundary. Inflected forms (`enorme`) are not in the list and do not match.

## 4. remove-slop-skill

**Version.** `Ultra-Smashed/remove-slop-skill` at `3006c5d5836e3b909c45fe5416ad375b1329385b` (no tags).

**Files.** In `skills/remove-slop-skill/`: `lexikon.json` (data), `slop.py` (logic), `formen.md` (prose), `SKILL.md`.

**Entry and count.** One form in `lexikon.json`. Name: its `id`. `jq '.formen|length' lexikon.json` gives **48**. Keys: `nr, id, name, gruppe, kurz, de, en`. `de` and `en` hold regular expressions (276 German, 170 English in total).

**Entries.** "R n" = the number of German expressions.

| nr | ID | Meaning | Conversion |
|---|---|---|---|
| 1 | modewoerter | Words that claim weight | R 25 |
| 2 | gespreizt | Stiff or officialese word for a simple one | R 20 |
| 3 | purple-prose | Flowery language | R 18 |
| 4 | leere-adverbien | Adverbs that signal importance | R 12 |
| 5 | fast-absicherung | "almost", "quasi" as a hedge | R 5 |
| 6 | kopula-ausweichen | "fungiert als" for "ist" | R 8 |
| 7 | nominalstil | Noun style | R 7 + C |
| 8 | anglizismen | Literal English calques | R 14 (no English) |
| 9 | synonym-karussell | A new name for the same thing each sentence | N: needs understanding |
| 10 | epochen-eroeffnung | "In today's fast world" opening | R 8 |
| 11 | metaphern-kruecke | Worn images | R 19 |
| 12 | wiederkehrendes-bild | One image repeated | N |
| 13 | bedeutungs-aufblaehung | Inflated importance | R 15 |
| 14 | konzept-label | Invented term with article | R 3 |
| 15 | analogie-parade | Row of famous brands | R 1 + C |
| 16 | correctio | "Not X but Y" | R 6 |
| 17 | negations-countdown | Several negations in a row | R 1 + C |
| 18 | trikolon | Always three | C |
| 19 | gedankenstrich | Dash for everything | C |
| 20 | doppelpunkt-enthuellung | Short lead, colon, reveal | R 1 + C |
| 21 | hypophora | Question answered at once | R 2 + C |
| 22 | stakkato | Very short sentences in a row | C |
| 23 | anapher | Same sentence start in a row | C |
| 24 | partizip-anhaengsel | Tail clause that claims meaning | R 4 |
| 25 | absicherungs-stapel | Three hedges in one sentence | C |
| 26 | klammer-nuance | Bracket that shows nuance only | C |
| 27 | kontrast-ueberfluss | Contrast that repeats the obvious | R 4 |
| 28 | nachklapp | Sentence says its point again | N |
| 29 | scheinspanne | "From X to Y" with no scale | R 3 |
| 30 | gleichtakt | Same sentence and paragraph length | C |
| 31 | raeuspern | First paragraph says nothing | N |
| 32 | meta-hinweis | "It is important to note" | R 8 |
| 33 | lehrer-modus | "Let us look closer" | R 10 |
| 34 | falsche-spannung | "And now comes the point" | R 12 |
| 35 | stell-dir-vor | "Imagine a world" | R 4 |
| 36 | vage-autoritaet | "Studies show", no source | R 8 |
| 37 | trotz-herausforderungen | "Despite some challenges" | R 4 |
| 38 | ausgewogenheits-reflex | Each claim is softened at once | R 8 |
| 39 | gespielte-offenheit | "To be honest" as a pose | R 8 |
| 40 | anbiederung | Flattery and empathy phrases | R 8 |
| 41 | konnektoren-sucht | Sentences start with "Moreover" | C |
| 42 | aufsatz-schluss | "In summary" endings | R 14 |
| 43 | listen-reflex | Lists of 3, 5, 7, 10 | C |
| 44 | markdown-deko | Bold leads, arrows, emoji | C |
| 45 | dramatisches-fragment | Paragraph of 1-4 words | C |
| 46 | ein-punkt-verwaesserung | One idea over many paragraphs | N |
| 47 | chatbot-floskeln | Chat leftovers | R 13 |
| 48 | artefakte | Invisible characters, citation marks | R 3 + C |

Five forms (9, 12, 28, 31, 46) have no pattern. 43 can be checked.

**Code logic and limits** (from `slop.py`):

| Form | Function and logic |
|---|---|
| trikolon | `item, item (,) und/oder/sowie item`; an item has 1-3 words. Skip digits, 2+ words from `trikolon_ausnahmen` (17), list continuation, particles. All three last words are nouns, or all single lower-case words |
| gedankenstrich | Each em dash; each spaced `–`, `-` or `--` between words |
| doppelpunkt | Lead of at most 5 words before `:`, 6+ words after, not a time. Report only if 2+ |
| hypophora | Question of at most 8 words, then a non-question in the same paragraph |
| stakkato | 3+ sentences in a row of 1-5 words, no questions |
| anapher | 3+ sentences in a row with the same first two words |
| negations-countdown | 2+ sentences in a row that start with kein*, nicht, ohne, nie, with at most 10 words |
| absicherungs-stapel | 3+ terms of `absicherung` (German 24, 23 unique) in one sentence |
| klammer-nuance | Bracket of 3-140 characters with a `klammer_qualifier` (German 17) |
| nominalstil | 4+ capital nouns ending ung, heit, keit, ion, ität, ierung, ismus, nahme (en), and ratio 0.2 or more |
| gleichtakt | 8+ sentences with coefficient of variation < 0.3, or 4+ paragraphs (15+ words) with < 0.15 |
| analogie-parade | 3+ different `marken` (21) in one sentence |
| konnektoren-sucht | 2+ sentences that start with a `konnektoren` word (German 15) |
| listen-reflex | List of exactly 3, 5, 7 or 10 items, longest at most 1.5 times shortest; or "Erstens … Zweitens" |
| markdown-deko | 2+ bold-lead bullets in a row; emoji in a heading or at line start; arrows; 3+ bold spans in a paragraph |
| dramatisches-fragment | Not the first paragraph; one line of 1-4 words ending `. ! ? …` |
| artefakte | Invisible characters; `oaicite`, `contentReference`, `turnNsearchN`, `【…】`; `utm_source=` of chat tools |

**Quirks.**

- Python regular expressions: `re.IGNORECASE` on all patterns, inline `(?m)`, lookaheads, Unicode `\b` and `\w`. Rewrite `\b` and `\w` for JavaScript.
- Because of ignore-case, the capital letter in `konzept-label` has no effect.
- The source masks front matter, code, URLs and quoted text (`„…“`, `»…«`) before matching. `artefakte` reads the raw text.
- The source picks the language from hint words, and removes overlaps of the same form.
- Its credits name slop-cop, Wikipedia and humanizer-de. Some text may come from the CC BY-SA catalogue. This was not checked.

## 5. humanizer-de

**Version.** `marmbiz/humanizer-de` at `0d6f4f9e93ae6475eb4a7a7b3b2da8687ff12158`. The newest tag seen is v5.28.4 (`09f57620b034412d912f96a2de3963e141fbeb16`). The catalogue header says v5.28.4.

**Files.** `references/patterns.md` (catalogue, CC BY-SA 4.0). `scripts/german_pattern_lint.py` (expressions and limits, MIT). `scripts/unicode_lint.py`, `rhythm_lint.py`.

**Entry and count.** One numbered pattern `#### N. name [SEVERITY]`. Name: the number and title. `grep -cE '^#### [0-9]+\. ' references/patterns.md` gives **72**. The sections are not in number order. The first table of the file lists all of them with key words.

**Entries.** Constant names are in `german_pattern_lint.py`. "W: §n" means: take the word list from section n of the catalogue.

| # | Meaning | Conversion |
|---|---|---|
| 1 | Overstated symbolism | W §1 |
| 2 | Advertising words, superlatives | W §2; C `AD_*` cluster |
| 3 | Editorial meta comments | W §3 |
| 4 | Mechanical connectors | W §4 (C for density) |
| 5 | Section summaries | W §5, at paragraph start |
| 6 | Unfitting "Fazit" heading | R on the heading |
| 7 | "Trotz X … steht Y vor" | R; the three-part outline is N |
| 8 | Negative parallelism | R `NEGATION_PARALLELISM_RES`, `ANTITHESIS_RES`; cluster 4+ and 3 per 1000 words |
| 9 | Rule of three | C, as slop `trikolon` |
| 10 | Shallow analysis with participle I | W §10 (gewährleistend, hervorhebend …) |
| 11 | Vague authorities | W §11 |
| 12 | False "von … bis" range | R |
| 13 | Too much bold | C `BOLD_SPAN_RE`, 5+ |
| 14 | Wrong list bullets | R; made for Wikipedia |
| 15 | Emoji before headings | R |
| 16 | Dash clusters | C: 5+ in a paragraph and 15 per 1000 words, or 3+ spread over 4+ paragraphs |
| 17 | Letter style | W §17 |
| 18 | Assistant phrases | W §18 |
| 19 | Knowledge limit notes | W §19 |
| 20 | Prompt refusal | R |
| 21 | Placeholder text | R |
| 22 | Search links as references | R |
| 23 | Markdown instead of wikitext | N: only for Wikipedia; wrong in a note app |
| 24 | Tool artefacts | R `AI_ARTIFACT_PATTERNS` |
| 25 | Broken links | N: needs the network |
| 26 | Invented citations | N; only the `utm_source` part is R |
| 27 | Reference format | R for English dates; made for Wikipedia |
| 28 | English categories | R `[[Category:` |
| 29 | Abrupt end | C: last line has no end mark. Many false hits |
| 30 | Change of style | N: needs understanding |
| 31 | Edit summaries in first person | W §31 |
| 32 | Authority phrases | W §32 |
| 33 | Signposting | W §33 |
| 34 | One-liner after a heading | C: very short paragraph after a heading (limit not given) |
| 35 | Rhetorical questions | W §35 |
| 36 | "Seit jeher" openings | W §36 |
| 37 | "In der heutigen Welt" | R |
| 38 | Aspirational closing | W §38 |
| 39 | Passive and subjectless fragments | C: reuse text-cli `passive`; fragments are N |
| 40 | Stacked conditions | C: count wenn, falls, sofern (the source gives no limit) |
| 41 | Wrong confidence | W §41 |
| 42 | Source does not support claim | N |
| 43 | Hidden Unicode | R (`unicode_lint.py`); keep emoji sequences and U+00A0 |
| 44 | Empty standard sections | R `AD_SECTION_RE` for headings; the content is N |
| 45 | Anglicism structures | W §45; false friends are N |
| 46 | Wrong German quote marks | R: `„` closed by `”` or `"` |
| 47 | English title case | N: needs word classes |
| 48 | English decimal and date format | R for dates; decimals give false hits |
| 49 | Apostrophe genitive | R `\w's`, not after s, x, z, ce |
| 50 | Bullet punctuation | C: mixed style in one list |
| 51 | Endless main clauses | N |
| 52 | Text written as a diff | W §52 |
| 53 | Gap-filling speculation | W §53 |
| 54 | Colon title scheme | C: 2+ headings with `:` |
| 55 | Uniform sentence rhythm | C (`rhythm_lint.py`; limits not read) |
| 56 | Aphorism formulas | R |
| 57 | Markdown structure artefacts | C: one-row table, skipped heading level, `---` before heading, bold inline lists |
| 58 | Stacks of abstract nouns | W `ABSTRACTA`, cluster 3+ |
| 59 | Invented experience | W §59 (partial) |
| 60 | Synonym rotation | N |
| 61 | Document with equal-sized parts | N (length part could be C; no limit given) |
| 62 | Closing sentence without content | N |
| 63 | Modal particle anomaly | N: depends on register |
| 64 | AI marker words | W `AI_MARKERS` (17), `MARKER_PATTERNS`, cluster 3+ |
| 65 | Copula avoidance | W `COPULA_AVOIDANCE`, R `STELLT_DAR_RE`, cluster 2+ |
| 66 | Fake analysis tail | R |
| 67 | Announcing cleft sentence | R |
| 68 | "weniger X als vielmehr Y" | R |
| 69 | Register collapse | N |
| 70 | False agency | N |
| 71 | Fake later nuance | W §71 (partial) |
| 72 | Therapy-style validation | R `ADDRESS_VALIDATION_RE` |

**Quirks.** Examples in the catalogue contain the bad phrases on purpose, so do not take example text as word lists. Several patterns are for Wikipedia (14, 23, 27, 28). The expressions in the MIT script and the text in the CC BY-SA catalogue have different licences; record which one a rule comes from.

## 6. klartext

**Which repository.** `severinschweiger/klartext` at `d000b739f74e6c90f966353d93816a5326b15661`.
Reasons: its name is `klartext`; its `README` and `SKILL.md` say it removes AI writing patterns from German text, with German-only patterns marked `★`; the research file names it.
The other close candidate is `lord-helicon/daitsch` (`94dd155487790b8960da2f16dfff057ccaf2bd98`, v1.3.0). It has 76 patterns and machine-readable rules, but its name is not klartext. It is richer, so the author may want it as an extra source.
A GitHub repository search for "klartext skill" and "klartext KI deutsch" showed no other German AI-pattern tool with this name. Other hits use "klartext" for plain-language style or contracts.

**Files.** `SKILL.md` only (prose). `README.md` is the description.

**Entry and count.** One numbered pattern `### N. title`. `grep -cE '^### [0-9]+\. ' SKILL.md` gives **36**; 7 carry `★`. The "Quick-Check" list of 10 repeats these and adds no entries. Word lists stand after "Wörter/Phrasen, auf die man achten muss:".

| # | Meaning | Conversion |
|---|---|---|
| 1 | Inflated importance | W |
| 2 | Inflated notability and media mentions | W |
| 3 | Tail clause of fake analysis | W/R (`, was … unterstreicht`) |
| 4 | Advertising language | W |
| 5 | Vague attribution | W |
| 6 | Formula "challenges and outlook" | W |
| 7 | AI vocabulary | W |
| 8 | Noun style | W (the listed phrases); general noun style: reuse `nominalization` |
| 9 ★ | jedoch/allerdings instead of aber | W |
| 10 ★ | Genitive chains | C: count `der/des` genitives in a chain. The source gives no limit |
| 11 ★ | Officialese demonstratives | W |
| 12 ★ | Too much "sowohl … als auch" | R (C for a count limit) |
| 13 ★ | Abstract container words | W |
| 14 ★ | Additive paragraph openers | W at paragraph start |
| 15 ★ | Too formal, no spoken words | N: depends on register |
| 16 | Negative parallelisms | R |
| 17 | Groups of three | C, as slop `trikolon` |
| 18 | Synonym rotation | N |
| 19 | False range "von X bis Y" | R; whether it is false is N |
| 20 | Passive and impersonal sentences | C (text-cli `passive`); "Es sei darauf hingewiesen" is W |
| 21 | Too many dashes | C (no limit given) |
| 22 | Too much bold | C (no limit given) |
| 23 | Lists with bold lead words | C |
| 24 | Emoji | R |
| 25 | Title case in headings | N: needs word classes |
| 26 | Generic sentence after a heading | C; "generic" is N |
| 27 | Compound adjectives and anglicisms | W |
| 28 | Chat leftovers | W |
| 29 | Knowledge-date disclaimer | W (`Stand [Datum]` is R) |
| 30 | Flattery | W (examples only, no word list) |
| 31 | Announcements | W |
| 32 | Fake-depth phrases | W |
| 33 | English or wrong quote marks | R. The text advises straight quotes in plain text; this conflicts with humanizer 46 |
| 34 | Filler phrases with replacements | W with replacement (13 pairs); "Streichen" means delete |
| 35 | Too much hedging | C (hedge count; no limit given) |
| 36 | Generic positive ending | W |

**Quirks.** The file is one skill prompt with before/after examples. Examples are not word lists. Where the table says "no limit given", the implementer needs a value from the design owner or from the slop rules.

## 7. LanguageTool

Base: `https://raw.githubusercontent.com/languagetool-org/languagetool/d094dda29d76a4e557c3f9c36bbcc9704eaedea0/`

| File | Path after the base | sha256 |
|---|---|---|
| de/grammar.xml | `languagetool-language-modules/de/src/main/resources/org/languagetool/rules/de/grammar.xml` | `8401c612261b1334b1693083e003b3cc584050ad1d91d64263ddd934a477cb2d` |
| de/style.xml | `…/de/…/rules/de/style.xml` | `9dbcecc685bba8537fdec49b28ad78200bc07b10c757d291892f6018970ca780` |
| en/grammar.xml | `languagetool-language-modules/en/…/rules/en/grammar.xml` | `bad38929a31d4e180086d7adc50e8e1d04d347a6766ad61cb0dc93b406da99f7` |
| en/style.xml | `…/en/…/rules/en/style.xml` | `8ce7467ecb838255ede0be6e0fe32040b1598e96c2a0c8003ce1b8fcf26638cd` |

**Format.** XML with entities in an internal DTD: `category > (rulegroup > rule) | rule`, each with `pattern` (`token`) or `regexp`, `antipattern`, `message`, `suggestion`, `example`.

**Entry.** One `<rule>`. Name: its `id`, or for a rule in a group the group `id` plus its position (1, 2, …) in the group. No duplicate group or rule IDs were found.

**Method.** A `python3 -I` script with `xml.etree` (which expands the internal entities) counted the parsed tree. A plain `grep '<rule[ >]'` gives more (for example 4774 for de/grammar) because it also counts commented rules.

### a. Rules and references

| File | Rules | Groups / rules in groups | Messages with `\1` or `<match>` outside `<suggestion>` | … inside `<suggestion>` | … both |
|---|---|---|---|---|---|
| de/grammar | 4718 | 1171 / 3698 | 374 | 1537 | 108 |
| de/style | 512 | 91 / 445 | 104 | 194 | 26 |
| en/grammar | 5572 | 973 / 4069 | 817 | 1517 | 276 |
| en/style | 535 | 75 / 320 | 93 | 125 | 18 |

Each rule has its own `<message>`. Some `<suggestion>` elements stand outside `<message>` (1229, 370, 2108, 327). The reader must collect them too.

### b. Several `skip="-1"` tokens in rules without word-class data

"Without word-class data" means: no `inflected="yes"`, `chunk`, `unify`, `filter`, `and`, `phraseref` or `postag` anywhere in the rule or its group antipatterns. The loose reading also allows `postag="SENT_START"` and `"SENT_END"`.

| File | Such rules (strict / loose) | With 2+ `skip="-1"` in one pattern or antipattern (strict / loose) | … of these in the main pattern (loose) | Maximum in such rules (strict / loose) | Maximum in any pattern of the file |
|---|---|---|---|---|---|
| de/grammar | 2281 / 2416 | 2 / 14 | 11 | 2 / 4 | 4 |
| de/style | 353 / 365 | 2 / 5 | 3 | 2 / 2 | 6 |
| en/grammar | 1672 / 1766 | 2 / 10 | 1 | 2 / 2 | 4 |
| en/style | 277 / 282 | 1 / 1 | 0 | 2 / 2 | 2 |

In the strict reading no main pattern has 2+. All strict cases are antipatterns.

### c. Attributes that change behaviour

All attribute names on the three elements (`id`, `name` are on all):

| File | category | rulegroup | rule |
|---|---|---|---|
| de/grammar | type 3, default 2 | default 21, tags 11 | default 51, tags 8, type 1 |
| de/style | type 5, tags 1 | tone_tags 89, tags 7, default 4 | tone_tags 59, default 30, tags 7, is_goal_specific 1 |
| en/grammar | type 8, default 1 | default 31, tags 10, type 9 | default 67, tags 16, type 7 |
| en/style | type 7, default 3 | tags 11, default 9, min_prev_matches 2, type 1, distance_tokens 1 | default 25, tags 20 |

Not present in these four files: `prio`, `premium`, `raw_pos`.

Values:

- `default`: `off`, `temp_off`, `on`. A category can be `off`: `WIKIPEDIA` (de/grammar), `PLAIN_ENGLISH`, `WIKIPEDIA`, `CREATIVE_WRITING` (en/style). `GENDER_NEUTRALITY` (de/style) has `tags="picky"`. **Children inherit these.**
- `tags`: only `picky`.
- `tone_tags` (de/style): formal, clarity, general, professional, objective, academic, positive (space-separated).
- `min_prev_matches`: `4` and `1` (report only after earlier matches). `distance_tokens`: `80`.
- `is_goal_specific`: `true`. `type`: typographical, misspelling, grammar, style, inconsistency, whitespace, locale-violation.

`docs/trial/convert.py` (commit c54204f) already treats `off`, `temp_off`, `picky` and `is_goal_specific` as off, and inherits them. It inherits an `off` even if a child says `default="on"`.

### d. `case_conversion` and `regexp type`

| File | `<match>` without case_conversion | startupper | alllower | startlower | allupper | preserve | firstupper | `regexp` no type / `exact` |
|---|---|---|---|---|---|---|---|---|
| de/grammar | 691 | 975 | 479 | 182 | 5 | 4 | 1 | 191 / 3 |
| de/style | 218 | 23 | 21 | 10 | 0 | 1 | 0 | 118 / 0 |
| en/grammar | 1430 | 165 | 266 | 16 | 9 | 6 | 0 | 8 / 2 |
| en/style | 169 | 8 | 26 | 14 | 0 | 0 | 0 | 5 / 0 |

`notashkeel` does not occur.

### e. Abbreviations for sentence splitting

File: `segment.srx`, URL: base + `languagetool-core/src/main/resources/org/languagetool/resource/segment.srx` (sha256 `93c166d02f9461d037e93d207429594396a0aaf24e249b161150646e5b60b5e6`).

- Format SRX 2.0. A `<rule break="no">` holds a `beforebreak` and `afterbreak` regular expression (Java syntax).
- `<languagerule languagerulename="German">`: 57 rules, 50 of them no-break. `"English"`: 113 rules, 108 no-break.
- `cascade="yes"`: the sets `GeneralImportant` (12) and `TwoDots` (1) also apply to German and English.
- The abbreviations are long alternations inside the regular expressions, with character classes. They are not a plain list.
- **Licence line: the file has none** (no hit for "copyright", "licen", "LGPL"). The repository `COPYING.txt` at the same commit is the GNU Lesser General Public License.

### Quirks of the XML files

- de/grammar and de/style declare one `SYSTEM` entity `UserRules` with a `file:///lt/git/…` path (a test file). Do not load it.
- `<pattern>`-less rules use `<regexp>` (194, 118, 10, 5 rules).
- A back reference in a pattern token (`<match>` inside `token`) occurs in 15, 0, 19 and 1 rules.
- `<filter>` occurs 78 times in de/grammar and 71 in en/grammar (commented ones not counted). `phraseref` occurs 4 times, only in en/grammar.
- Examples: an incorrect sentence has a `correction` attribute or `type="triggers_error"` (18, 182, 9 cases). An `example` without both is a correct sentence, even with a `<marker>`.

| File | Examples with correction | Correct sentences | triggers_error |
|---|---|---|---|
| de/grammar | 6853 | 4414 | 18 |
| de/style | 668 | 378 | 0 |
| en/grammar | 9042 | 13414 | 182 |
| en/style | 855 | 1138 | 9 |

## Places where the sources differ from the design

- "GNU Diction, German list, 76 entries." The file has 78.
- Code file table, `src/coderules/de.js`, limits "None". The source rules have limits (12 words, 3 hits, 40 words, 0.06, 0.025, 5 reports). Two of the three rules need scope `note`.
- The rule format table says nothing about `is_goal_specific`, `min_prev_matches`, `distance_tokens`, `tone_tags` or category `default="off"`.

## Not checked

- The moria.de Diction archive (see section 1).
- `klartext` candidates outside GitHub repository search and one web search.
- `rhythm_lint.py`, `unicode_lint.py` and the other humanizer scripts, except `german_pattern_lint.py` constant names.
- The class (W, R, C, N) of each catalogue entry is a judgement from the prose. No pattern was tested on text.
- No LanguageTool code was read or run.
