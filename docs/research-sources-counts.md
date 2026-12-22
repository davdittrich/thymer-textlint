# Rule sources: item counts, single files and check scope

Date: 2026-12-22. Ticket: ttl-rg7. Versions: see `research-sources-en.md` and `research-sources-de.md`.

I ran no downloaded code. My own scripts read the files as text, with `json`, `ast`, PyYAML and small tokenisers. All numbers are at the fixed versions. LanguageTool items are not counted here.

## 1. Items per list

"Items" counts duplicates. "Unique" compares the strings exactly, inside one row. A total of "unique" values is the sum over rows, so it does not remove overlap between lists.

### Totals per source

| Source and unit | Language | Items / unique |
|---|---|---|
| write-good packages: list items | en | 1362 / 1360 |
| write-good: checks without a list | en | 3 / 3 |
| proselint, all lists (restricted included) | en | 5381 / 5378 |
| proselint, without restricted | en | 3532 / 3530 |
| Writing Style | en | 217 / 217 |
| retext-equality: patterns | en | 425 / 425 |
| retext-equality: phrases | en | 915 / 915 |
| cuss | en | 1795 / 1795 |
| retext-simplify | en | 327 / 327 |
| hedges | en | 162 / 162 |
| fillers | en | 83 / 83 |
| plainlanguage.gov | en | 237 / 237 |
| GNU Diction | en | 702 / 694 |
| GNU Diction | de | 78 / 78 |
| terminology | en | 343 / 342 |
| stop-words | en | 2015 / 2015 |
| rousseau | en | 512 / 510 |
| no-unmatched-pair | any | 13 / 13 |
| slopless: phrases (list rules) | en | 1733 / 1733 |
| slopless: templates | en | 102 / 102 |
| slopless: other rules | en | 58 / 58 |
| text-cli | de | 329 / 329 |
| weasel-words-german | de | 30 / 30 |
| remove-slop: regexes of the forms | de | 276 / 276 |
| remove-slop: regexes of the forms | en | 170 / 170 |
| remove-slop: helper word lists | de, en | 127 / 126 |
| humanizer-de: numbered patterns | de | 72 / 72 |
| humanizer-de: quoted indicators in the catalogue | de | 341 / 340 |
| humanizer-de: constants in german_pattern_lint.py | de | 55 / 55 |
| klartext: numbered patterns | de | 36 / 36 |
| klartext: listed words and phrases | de | 222 / 222 |
| Vale, without AsciiDoc folders (Std included) | en | 4671 / 4651 |

Do not add rows of different units (patterns, phrases, templates, rules, regexes).

### Differences from the two earlier files

- plainlanguage.gov, retext-equality, cuss, retext-simplify, hedges, fillers, write-good, Writing Style, terminology, stop-words, rousseau, GNU Diction, text-cli, weasel-words-german, remove-slop (276 German, 170 English), humanizer-de (72), klartext (36): the earlier numbers agree.
- proselint `dates_times`: 12, not 11. The count is 1+1 (`lowercase_periods`, `spacing`) + 5 (`midnight_noon`: 1 regex and 4 items) + 3 + 2 (`decade_apostrophes`).
- proselint `terms`: 206, not 157. `venery` generates 98 items (49 animals x the 2 generic terms `group` and `bunch`), not 49.
- proselint sum without `restricted`: 3532, not 3482 (the two lines above). `restricted.elementary` has 849 lines, 848 unique.
- Vale `tokens`: Red Hat 218, not 222. Elastic 68, not 73. PlainLanguage 45 (and `raw` 3), not 48 (and 4). The earlier table also counted `tokens` of `sequence` and `repetition` files and the `raw` of the inherited passive-voice file. Here each such file is one item.
- Vale: three PlainLanguage files extend `Std`, not two. Passive voice (`PassiveVoice.yml`) and sentence length (`SentenceLength.yml`) are two of them. `Acronyms.yml` is the third.
- Std parents: `Grammar/PassiveVoice.yml` has 176 `tokens` (earlier "about 179 lines"). `Abbreviations/Acronyms.yml` has 54 `exceptions` (earlier "56 exception lines").
- New detail: rousseau `adverbs` 200 items, 199 unique; `passive` 90 items, 89 unique. slopless `uncomparables` generates 404 phrases.

### All lists except Vale

How to read "File": the path inside the npm tarball, the repository or the Diction tarball.

| Source | Language | List | File | Items | Unique | How counted |
|---|---|---|---|---|---|---|
| write-good | en | weasel | weasel-words: weasel.js | 26 | 26 | string literals of the array, comments removed |
| write-good | en | passive-irregulars | passive-voice: passive.js | 175 | 175 | string literals of the array, comments removed |
| write-good | en | adverb | adverb-where: adverbs.js | 196 | 195 | stems; string literals |
| write-good | en | adverb-weakens | adverb-where: adverbs.js | 4 | 4 | string literals of the array, comments removed |
| write-good | en | too-wordy | too-wordy: too-wordy.js | 236 | 236 | string literals of the array, comments removed |
| write-good | en | cliches | no-cliches: cliches.js | 698 | 698 | string literals of the array, comments removed |
| write-good | en | e-prime | e-prime: e-prime.js | 27 | 26 | string literals of the array, comments removed |
| write-good | en | check-so | write-good: lib/ | 1 | 1 | one check, no list |
| write-good | en | check-thereIs | write-good: lib/ | 1 | 1 | one check, no list |
| write-good | en | check-illusion | write-good: lib/ | 1 | 1 | one check, no list |
| Writing Style | en | extra_words | SublimeWritingStyle.sublime-settings | 6 | 6 | JSON array, // lines removed |
| Writing Style | en | weasel_words | SublimeWritingStyle.sublime-settings | 28 | 28 | JSON array, // lines removed |
| Writing Style | en | passive_voice_irregulars | SublimeWritingStyle.sublime-settings | 175 | 175 | JSON array, // lines removed |
| Writing Style | en | passive_voice_linking_verbs | SublimeWritingStyle.sublime-settings | 8 | 8 | JSON array, // lines removed |
| rousseau | en | weasel | lib/en/data/weasel.js | 26 | 26 | string literals of `list` |
| rousseau | en | weasel-exceptions | lib/en/data/weasel.js | 2 | 2 | string literals |
| rousseau | en | passive | lib/en/data/passive.js | 90 | 89 | `value` strings |
| rousseau | en | simplicity | lib/en/data/simpler.js | 194 | 194 | `value` strings |
| rousseau | en | adverbs | lib/en/data/adverbs.js | 200 | 199 | stems; string literals |
| terminology | en | terms-string | terms.jsonc | 154 | 153 | JSON strings |
| terminology | en | terms-pair | terms.jsonc | 189 | 189 | JSON pairs, keyed by the regex |
| stop-words | en | stop-words | dict.txt | 2015 | 2015 | non-empty lines |
| retext-equality | en | ablist-patterns | data/en/ablist.yml | 79 | 79 | YAML list entries (PyYAML) |
| retext-equality | en | ablist-phrases | data/en/ablist.yml | 197 | 197 | `inconsiderate` phrases |
| retext-equality | en | condescending-patterns | data/en/condescending.yml | 9 | 9 | YAML list entries (PyYAML) |
| retext-equality | en | condescending-phrases | data/en/condescending.yml | 15 | 15 | `inconsiderate` phrases |
| retext-equality | en | gender-patterns | data/en/gender.yml | 257 | 257 | YAML list entries (PyYAML) |
| retext-equality | en | gender-phrases | data/en/gender.yml | 555 | 555 | `inconsiderate` phrases |
| retext-equality | en | lgbtq-patterns | data/en/lgbtq.yml | 24 | 24 | YAML list entries (PyYAML) |
| retext-equality | en | lgbtq-phrases | data/en/lgbtq.yml | 47 | 47 | `inconsiderate` phrases |
| retext-equality | en | press-patterns | data/en/press.yml | 2 | 2 | YAML list entries (PyYAML) |
| retext-equality | en | press-phrases | data/en/press.yml | 2 | 2 | `inconsiderate` phrases |
| retext-equality | en | race-patterns | data/en/race.yml | 47 | 47 | YAML list entries (PyYAML) |
| retext-equality | en | race-phrases | data/en/race.yml | 80 | 80 | `inconsiderate` phrases |
| retext-equality | en | slogans-patterns | data/en/slogans.yml | 1 | 1 | YAML list entries (PyYAML) |
| retext-equality | en | slogans-phrases | data/en/slogans.yml | 5 | 5 | `inconsiderate` phrases |
| retext-equality | en | suicide-patterns | data/en/suicide.yml | 6 | 6 | YAML list entries (PyYAML) |
| retext-equality | en | suicide-phrases | data/en/suicide.yml | 14 | 14 | `inconsiderate` phrases |
| cuss | en | profanities | cuss index.js | 1795 | 1795 | object keys |
| retext-simplify | en | simplify | lib/patterns.js | 327 | 327 | object keys |
| hedges | en | hedges | index.js | 162 | 162 | string literals of the array |
| fillers | en | fillers | index.js | 83 | 83 | string literals of the array |
| plainlanguage.gov | en | simple-words | use-simple-words-phrases.md | 237 | 237 | table rows below the ---- line, key = left cell without bold stars |
| GNU Diction | en | en-phrases | diction-1.14/en | 702 | 694 | non-empty, non-# lines, key = text before the first tab |
| GNU Diction | de | de-phrases | diction-1.14/de | 78 | 78 | non-empty, non-# lines, key = text before the first tab |
| text-cli | de | deFillers | internal/lint/rules_de.go | 15 | 15 | Go map keys |
| text-cli | de | deModalHedges | internal/lint/rules_de.go | 14 | 14 | Go string literals of the call or slice |
| text-cli | de | deBureaucratic | internal/lint/rules_de.go | 12 | 12 | Go map keys |
| text-cli | de | deNominalSuffixes | internal/lint/rules_de.go | 14 | 14 | Go string literals of the call or slice |
| text-cli | de | deNominalWords | internal/lint/rules_de.go | 4 | 4 | Go string literals of the call or slice |
| text-cli | de | deNominalExceptions | internal/lint/rules_de.go | 33 | 33 | Go string literals of the call or slice |
| text-cli | de | dePassiveAuxiliaries | internal/lint/rules_de.go | 5 | 5 | Go string literals of the call or slice |
| text-cli | de | dePrefixParticiples | internal/lint/rules_de.go | 10 | 10 | Go string literals of the call or slice |
| text-cli | de | deSeparablePrefixes | internal/lint/rules_de.go | 41 | 41 | Go string literals of the call or slice |
| text-cli | de | dePartizipIEndings | internal/lint/rules_de.go | 6 | 6 | Go string literals of the call or slice |
| text-cli | de | deParticipleExceptions | internal/lint/rules_de.go | 25 | 25 | Go string literals of the call or slice |
| text-cli | de | deFunctionWords | internal/lint/rules_de.go | 150 | 150 | Go string literals of the call or slice |
| weasel-words-german | de | weasels | weasel.js | 28 | 28 | string literals |
| weasel-words-german | de | exceptions | weasel.js | 2 | 2 | string literals |
| remove-slop | de | modewoerter | lexikon.json | 25 | 25 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | modewoerter | lexikon.json | 19 | 19 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | gespreizt | lexikon.json | 20 | 20 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | gespreizt | lexikon.json | 10 | 10 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | purple-prose | lexikon.json | 18 | 18 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | purple-prose | lexikon.json | 11 | 11 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | leere-adverbien | lexikon.json | 12 | 12 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | leere-adverbien | lexikon.json | 9 | 9 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | fast-absicherung | lexikon.json | 5 | 5 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | fast-absicherung | lexikon.json | 3 | 3 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | kopula-ausweichen | lexikon.json | 8 | 8 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | kopula-ausweichen | lexikon.json | 6 | 6 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | nominalstil | lexikon.json | 7 | 7 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | nominalstil | lexikon.json | 4 | 4 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | anglizismen | lexikon.json | 14 | 14 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | epochen-eroeffnung | lexikon.json | 8 | 8 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | epochen-eroeffnung | lexikon.json | 6 | 6 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | metaphern-kruecke | lexikon.json | 19 | 19 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | metaphern-kruecke | lexikon.json | 12 | 12 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | bedeutungs-aufblaehung | lexikon.json | 15 | 15 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | bedeutungs-aufblaehung | lexikon.json | 9 | 9 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | konzept-label | lexikon.json | 3 | 3 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | konzept-label | lexikon.json | 1 | 1 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | analogie-parade | lexikon.json | 1 | 1 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | analogie-parade | lexikon.json | 1 | 1 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | correctio | lexikon.json | 6 | 6 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | correctio | lexikon.json | 4 | 4 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | negations-countdown | lexikon.json | 1 | 1 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | negations-countdown | lexikon.json | 1 | 1 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | doppelpunkt-enthuellung | lexikon.json | 1 | 1 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | doppelpunkt-enthuellung | lexikon.json | 1 | 1 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | hypophora | lexikon.json | 2 | 2 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | hypophora | lexikon.json | 2 | 2 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | partizip-anhaengsel | lexikon.json | 4 | 4 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | partizip-anhaengsel | lexikon.json | 1 | 1 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | kontrast-ueberfluss | lexikon.json | 4 | 4 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | kontrast-ueberfluss | lexikon.json | 4 | 4 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | scheinspanne | lexikon.json | 3 | 3 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | scheinspanne | lexikon.json | 2 | 2 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | meta-hinweis | lexikon.json | 8 | 8 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | meta-hinweis | lexikon.json | 5 | 5 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | lehrer-modus | lexikon.json | 10 | 10 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | lehrer-modus | lexikon.json | 6 | 6 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | falsche-spannung | lexikon.json | 12 | 12 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | falsche-spannung | lexikon.json | 6 | 6 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | stell-dir-vor | lexikon.json | 4 | 4 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | stell-dir-vor | lexikon.json | 3 | 3 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | vage-autoritaet | lexikon.json | 8 | 8 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | vage-autoritaet | lexikon.json | 5 | 5 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | trotz-herausforderungen | lexikon.json | 4 | 4 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | trotz-herausforderungen | lexikon.json | 3 | 3 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | ausgewogenheits-reflex | lexikon.json | 8 | 8 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | ausgewogenheits-reflex | lexikon.json | 6 | 6 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | gespielte-offenheit | lexikon.json | 8 | 8 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | gespielte-offenheit | lexikon.json | 6 | 6 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | anbiederung | lexikon.json | 8 | 8 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | anbiederung | lexikon.json | 6 | 6 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | aufsatz-schluss | lexikon.json | 14 | 14 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | aufsatz-schluss | lexikon.json | 7 | 7 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | chatbot-floskeln | lexikon.json | 13 | 13 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | chatbot-floskeln | lexikon.json | 9 | 9 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | artefakte | lexikon.json | 3 | 3 | JSON array of regexes (jq-equivalent) |
| remove-slop | en | artefakte | lexikon.json | 2 | 2 | JSON array of regexes (jq-equivalent) |
| remove-slop | de | absicherung | lexikon.json | 24 | 23 | JSON array |
| remove-slop | en | absicherung | lexikon.json | 13 | 13 | JSON array |
| remove-slop | de | klammer_qualifier | lexikon.json | 17 | 17 | JSON array |
| remove-slop | en | klammer_qualifier | lexikon.json | 10 | 10 | JSON array |
| remove-slop | de | konnektoren | lexikon.json | 15 | 15 | JSON array |
| remove-slop | en | konnektoren | lexikon.json | 10 | 10 | JSON array |
| remove-slop | de+en | marken | lexikon.json | 21 | 21 | JSON array |
| remove-slop | de | trikolon_ausnahmen | lexikon.json | 17 | 17 | JSON array |
| humanizer-de | de | p01 | references/patterns.md | 5 | 5 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p02 | references/patterns.md | 10 | 10 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p03 | references/patterns.md | 7 | 7 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p04 | references/patterns.md | 5 | 5 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p05 | references/patterns.md | 5 | 5 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p06 | references/patterns.md | 2 | 2 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p07 | references/patterns.md | 3 | 3 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p08 | references/patterns.md | 13 | 13 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p09 | references/patterns.md | 1 | 1 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p10 | references/patterns.md | 5 | 5 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p11 | references/patterns.md | 7 | 7 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p12 | references/patterns.md | 4 | 4 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p58 | references/patterns.md | 8 | 8 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p60 | references/patterns.md | 2 | 2 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p63 | references/patterns.md | 1 | 1 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p65 | references/patterns.md | 19 | 19 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p66 | references/patterns.md | 5 | 5 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p68 | references/patterns.md | 6 | 6 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p15 | references/patterns.md | 3 | 3 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p16 | references/patterns.md | 7 | 7 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p69 | references/patterns.md | 4 | 4 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p17 | references/patterns.md | 4 | 4 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p18 | references/patterns.md | 16 | 15 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p19 | references/patterns.md | 4 | 4 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p20 | references/patterns.md | 4 | 4 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p21 | references/patterns.md | 5 | 5 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p22 | references/patterns.md | 2 | 2 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p24 | references/patterns.md | 9 | 9 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p26 | references/patterns.md | 1 | 1 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p29 | references/patterns.md | 1 | 1 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p31 | references/patterns.md | 3 | 3 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p32 | references/patterns.md | 12 | 12 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p33 | references/patterns.md | 13 | 13 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p35 | references/patterns.md | 6 | 6 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p36 | references/patterns.md | 7 | 7 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p37 | references/patterns.md | 7 | 7 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p38 | references/patterns.md | 8 | 8 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p52 | references/patterns.md | 6 | 6 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p56 | references/patterns.md | 6 | 6 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p61 | references/patterns.md | 1 | 1 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p67 | references/patterns.md | 5 | 5 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p71 | references/patterns.md | 7 | 7 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p39 | references/patterns.md | 7 | 7 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p40 | references/patterns.md | 3 | 3 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p41 | references/patterns.md | 7 | 7 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p53 | references/patterns.md | 7 | 7 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p59 | references/patterns.md | 5 | 5 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p70 | references/patterns.md | 4 | 4 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p72 | references/patterns.md | 4 | 4 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p43 | references/patterns.md | 1 | 1 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p44 | references/patterns.md | 8 | 8 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p45 | references/patterns.md | 23 | 23 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p47 | references/patterns.md | 2 | 2 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p48 | references/patterns.md | 6 | 6 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p49 | references/patterns.md | 9 | 9 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p51 | references/patterns.md | 5 | 5 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | p54 | references/patterns.md | 1 | 1 | quoted strings in the indicator block of the pattern |
| humanizer-de | de | numbered-patterns | references/patterns.md | 72 | 72 | headings `#### N.` |
| humanizer-de | de | AI_MARKERS | scripts/german_pattern_lint.py | 17 | 17 | Python tuple elements / dict keys (ast) |
| humanizer-de | de | AI_ARTIFACT_PATTERNS | scripts/german_pattern_lint.py | 3 | 3 | Python tuple elements / dict keys (ast) |
| humanizer-de | de | AD_SOCIAL_PROOF_RES | scripts/german_pattern_lint.py | 3 | 3 | Python tuple elements / dict keys (ast) |
| humanizer-de | de | AD_CTA_RES | scripts/german_pattern_lint.py | 5 | 5 | Python tuple elements / dict keys (ast) |
| humanizer-de | de | COPULA_AVOIDANCE | scripts/german_pattern_lint.py | 8 | 8 | Python tuple elements / dict keys (ast) |
| humanizer-de | de | ABSTRACTA | scripts/german_pattern_lint.py | 8 | 8 | Python tuple elements / dict keys (ast) |
| humanizer-de | de | MARKER_PATTERNS | scripts/german_pattern_lint.py | 6 | 6 | Python tuple elements / dict keys (ast) |
| humanizer-de | de | NEGATION_PARALLELISM_RES | scripts/german_pattern_lint.py | 2 | 2 | Python tuple elements / dict keys (ast) |
| humanizer-de | de | ANTITHESIS_RES | scripts/german_pattern_lint.py | 3 | 3 | Python tuple elements / dict keys (ast) |
| klartext | de | numbered-patterns | SKILL.md | 36 | 36 | headings `### N.` |
| klartext | de | p01 | SKILL.md | 16 | 16 | the word line, parentheses removed, split at commas |
| klartext | de | p02 | SKILL.md | 6 | 6 | the word line, parentheses removed, split at commas |
| klartext | de | p03 | SKILL.md | 7 | 7 | the word line, parentheses removed, split at commas |
| klartext | de | p04 | SKILL.md | 17 | 17 | the word line, parentheses removed, split at commas |
| klartext | de | p05 | SKILL.md | 8 | 8 | the word line, parentheses removed, split at commas |
| klartext | de | p06 | SKILL.md | 9 | 9 | the word line, parentheses removed, split at commas |
| klartext | de | p07 | SKILL.md | 32 | 32 | the word line, parentheses removed, split at commas |
| klartext | de | p08 | SKILL.md | 13 | 13 | the word line, parentheses removed, split at commas |
| klartext | de | p09 | SKILL.md | 8 | 8 | the word line, parentheses removed, split at commas |
| klartext | de | p11 | SKILL.md | 16 | 16 | the word line, parentheses removed, split at commas |
| klartext | de | p13 | SKILL.md | 14 | 14 | the word line, parentheses removed, split at commas |
| klartext | de | p14 | SKILL.md | 10 | 10 | the word line, parentheses removed, split at commas |
| klartext | de | p27 | SKILL.md | 13 | 13 | the word line, parentheses removed, split at commas |
| klartext | de | p28 | SKILL.md | 13 | 13 | the word line, parentheses removed, split at commas |
| klartext | de | p29 | SKILL.md | 5 | 5 | the word line, parentheses removed, split at commas |
| klartext | de | p31 | SKILL.md | 8 | 8 | the word line, parentheses removed, split at commas |
| klartext | de | p32 | SKILL.md | 7 | 7 | the word line, parentheses removed, split at commas |
| klartext | de | p36 | SKILL.md | 7 | 7 | the word line, parentheses removed, split at commas |
| klartext | de | p34-filler-pairs | SKILL.md | 13 | 13 | `- "a" → b` bullets, key = left side |
| slopless | en | academic-boilerplate | academic-boilerplate.json | 20 | 20 | JSON array |
| slopless | en | academic-formula-frames templates | academic-slop/data/academic-formula-frames.json | 17 | 17 | `templates` strings in 12 groups; 3610 expansions |
| slopless | en | tortured-phrases | tortured-phrases.json | 6 | 6 | JSON array |
| slopless | en | cliches | cliches.json | 831 | 831 | JSON array |
| slopless | en | corporate-speak | corporate-speak.json | 102 | 102 | JSON array |
| slopless | en | genre-cliches | genre-cliches.json | 51 | 51 | JSON array |
| slopless | en | prohibited-phrases | prohibited-phrases.json | 10 | 10 | JSON array |
| slopless | en | redundancy | redundancy-patterns.json | 79 | 79 | JSON array |
| slopless | en | self-help-cliches | self-help-cliches.json | 60 | 60 | JSON array |
| slopless | en | seo-filler | seo-filler.json | 32 | 32 | JSON array |
| slopless | en | skunked-terms | skunked-terms.json | 6 | 6 | JSON array |
| slopless | en | weasel-attribution | weasel-attribution.json | 35 | 35 | JSON array |
| slopless | en | wordiness | wordiness-patterns.json | 53 | 53 | JSON array |
| slopless | en | cliches templates | phrases/data/cliche-templates.json | 16 | 16 | `templates` strings in 2 groups; 37104 expansions |
| slopless | en | corporate-speak templates | phrases/data/corporate-abstraction-patterns.json | 20 | 20 | `templates` strings in 8 groups; 11774 expansions |
| slopless | en | humble-bragger | phrases/humble-bragger.js | 2 | 2 | JS array |
| slopless | en | jargon-faker | phrases/jargon-faker.js | 4 | 4 | JS array |
| slopless | en | llm-disclaimer start | llm-disclaimer.js + expansions JSON | 17 | 17 | JS array + `startsWith` |
| slopless | en | llm-disclaimer contains | llm-disclaimer.js + expansions JSON | 12 | 12 | JS array + `contains` |
| slopless | en | uncomparables | uncomparables.json | 404 | 404 | generated: (9+2) x 37 minus exceptions |
| slopless | en | prohibited-words | prohibited-words.json | 9 | 9 | JSON array |
| slopless | en | narrative-cliches templates | narrative-slop/data/narrative-cliches.json | 49 | 49 | `templates` strings in 17 groups; 417 expansions |
| slopless | en | other:metrics | metrics/ | 5 | 5 | rules (not list rules): coleman-liau, flesch-kincaid, gunning-fog, paragraph-length, word-repetition |
| slopless | en | other:narrative-slop | narrative-slop/ | 6 | 6 | rules (not list rules): body-action-density, emotion-telling, empty-beat, flat-action-cadence, low-information-beat-density, perception-verb-density |
| slopless | en | other:orthography | orthography/ | 8 | 8 | rules (not list rules): artifact-placeholders, colon-dramatic, em-dashes, exclamation-density, fake-timestamps, hidden-unicode-controls, sentence-case, smart-quotes |
| slopless | en | other:semantic-thinness | semantic-thinness/ | 2 | 2 | rules (not list rules): semantic-thinness, superficial-analysis |
| slopless | en | other:syntactic-patterns/authority | syntactic-patterns/authority/ | 2 | 2 | rules (not list rules): authority-padding, uncited-authority |
| slopless | en | other:syntactic-patterns/closers | syntactic-patterns/closers/ | 5 | 5 | rules (not list rules): affirmation-closers, boilerplate-conclusion, false-question, formulaic-challenges, summative-closer |
| slopless | en | other:syntactic-patterns/contrast | syntactic-patterns/contrast/ | 3 | 3 | rules (not list rules): blame-reframe, contrastive-aphorism, negation-reframe |
| slopless | en | other:syntactic-patterns/generalization | syntactic-patterns/generalization/ | 2 | 2 | rules (not list rules): softening-language, universalizing-claims |
| slopless | en | other:syntactic-patterns/lead-ins | syntactic-patterns/lead-ins/ | 7 | 7 | rules (not list rules): boilerplate-framing, formal-transition-density, generic-signposting, lesson-framing, llm-openers, observer-guidance, significance-density |
| slopless | en | other:syntactic-patterns/llm-artifacts | syntactic-patterns/llm-artifacts/ | 1 | 1 | rules (not list rules): response-wrapper |
| slopless | en | other:syntactic-patterns/repetition | syntactic-patterns/repetition/ | 7 | 7 | rules (not list rules): demonstrative-emphasis, empty-emphasis, fragment-stacking, repeated-predicate-end, repeated-sentence-starts, triple-sentence-repeat, triple-word-repeat |
| slopless | en | other:term-policy | term-policy/ | 2 | 2 | rules (not list rules): recommended-terms, required-terms |
| slopless | en | other:words | words/ | 8 | 8 | rules (not list rules): actually-overuse, hedge-stacking, llm-vocabulary, llm-vocabulary-density, quietly-filler, quietly-overuse, silently-filler, simplicity |
| no-unmatched-pair | any | pairs | src/parser/PairMaker.js | 13 | 13 | `key:` entries of PAIR_MARKS |
| proselint | en | annotations.misc | annotations.py | 6 | 6 | tuple elements (ast) |
| proselint | en | archaism | archaism.py | 47 | 47 | tuple elements (ast) |
| proselint | en | cliches.hell | cliches/hell.py | 1 | 1 | regex patterns |
| proselint | en | cliches.misc.garner | cliches/misc.py | 79 | 79 | non-empty lines of cliches/garner |
| proselint | en | cliches.misc.gnu_diction | cliches/misc.py | 27 | 27 | non-empty lines of cliches/diction |
| proselint | en | cliches.misc.write_good | cliches/misc.py | 697 | 697 | non-empty lines of cliches/write-good |
| proselint | en | dates_times.am_pm.lowercase_periods | dates_times/am_pm.py | 1 | 1 | regex patterns |
| proselint | en | dates_times.am_pm.spacing | dates_times/am_pm.py | 1 | 1 | regex patterns |
| proselint | en | dates_times.am_pm.midnight_noon | dates_times/am_pm.py | 5 | 5 | regex patterns; tuple elements (ast) |
| proselint | en | dates_times.dates.dash_and_from | dates_times/dates.py | 1 | 1 | regex patterns |
| proselint | en | dates_times.dates.month_year_comma | dates_times/dates.py | 1 | 1 | regex patterns |
| proselint | en | dates_times.dates.month_of_year | dates_times/dates.py | 1 | 1 | regex patterns |
| proselint | en | dates_times.dates.decade_apostrophes | dates_times/dates.py | 2 | 2 | 2 regexes |
| proselint | en | hedging | hedging.py | 3 | 3 | tuple elements (ast) |
| proselint | en | industrial_language.airlinese | industrial_language/airlinese.py | 3 | 3 | tuple elements (ast) |
| proselint | en | industrial_language.bureaucratese | industrial_language/bureaucratese.py | 1 | 1 | regex patterns |
| proselint | en | industrial_language.chatspeak | industrial_language/chatspeak.py | 23 | 22 | tuple elements (ast) |
| proselint | en | industrial_language.commercialese | industrial_language/commercialese.py | 26 | 26 | tuple elements (ast) |
| proselint | en | industrial_language.corporate_speak | industrial_language/corporate_speak.py | 25 | 25 | tuple elements (ast) |
| proselint | en | industrial_language.jargon | industrial_language/jargon.py | 6 | 6 | tuple elements (ast) |
| proselint | en | lexical_illusions | lexical_illusions.py | 1 | 1 | regex patterns |
| proselint | en | malapropisms | malapropisms.py | 3 | 3 | tuple elements (ast) |
| proselint | en | misc.apologizing | misc/apologizing.py | 1 | 1 | regex patterns |
| proselint | en | misc.back_formations | misc/back_formations.py | 1 | 1 | dict keys (ast, duplicates kept) |
| proselint | en | misc.but | misc/but.py | 1 | 1 | one regex |
| proselint | en | misc.capitalization.terms | misc/capitalization.py | 4 | 4 | dict keys (ast, duplicates kept) |
| proselint | en | misc.capitalization.seasons | misc/capitalization.py | 2 | 2 | dict keys (ast, duplicates kept) |
| proselint | en | misc.capitalization.months | misc/capitalization.py | 10 | 10 | dict keys (ast, duplicates kept) |
| proselint | en | misc.capitalization.days | misc/capitalization.py | 7 | 7 | dict keys (ast, duplicates kept) |
| proselint | en | misc.composition | misc/composition.py | 23 | 23 | dict keys (ast, duplicates kept) |
| proselint | en | misc.currency | misc/currency.py | 1 | 1 | regex patterns |
| proselint | en | misc.debased | misc/debased.py | 4 | 4 | tuple elements (ast) |
| proselint | en | misc.false_plurals.misc | misc/false_plurals.py | 2 | 2 | dict keys (ast, duplicates kept) |
| proselint | en | misc.false_plurals.kudos | misc/false_plurals.py | 1 | 1 | regex patterns |
| proselint | en | misc.greylist | misc/greylist.py | 2 | 2 | dict keys |
| proselint | en | misc.illogic | misc/illogic.py | 9 | 9 | tuple elements (ast) |
| proselint | en | misc.illogic.coin | misc/illogic.py | 1 | 1 | regex patterns |
| proselint | en | misc.illogic.collusion | misc/illogic.py | 1 | 1 | regex patterns |
| proselint | en | misc.inferior_superior | misc/inferior_superior.py | 2 | 2 | dict keys (ast, duplicates kept) |
| proselint | en | misc.institution_name | misc/institution_name.py | 1 | 1 | dict keys (ast, duplicates kept) |
| proselint | en | misc.latin | misc/latin.py | 4 | 4 | dict keys (ast, duplicates kept) |
| proselint | en | misc.many_a | misc/many_a.py | 3 | 3 | dict keys (ast, duplicates kept) |
| proselint | en | misc.metadiscourse | misc/metadiscourse.py | 5 | 5 | tuple elements (ast) |
| proselint | en | misc.narcissism | misc/narcissism.py | 1 | 1 | regex patterns |
| proselint | en | misc.not_guilty | misc/not_guilty.py | 1 | 1 | regex patterns |
| proselint | en | misc.phrasal_adjectives.ly | misc/phrasal_adjectives.py | 1 | 1 | regex patterns |
| proselint | en | misc.phrasal_adjectives.examples | misc/phrasal_adjectives.py | 99 | 99 | dict keys (ast, duplicates kept) |
| proselint | en | misc.preferred_forms | misc/preferred_forms.py | 138 | 138 | dict keys (ast, duplicates kept) |
| proselint | en | misc.pretension | misc/pretension.py | 4 | 4 | tuple elements (ast) |
| proselint | en | misc.professions | misc/professions.py | 2 | 2 | dict keys (ast, duplicates kept) |
| proselint | en | misc.scare_quotes | misc/scare_quotes.py | 1 | 1 | regex patterns |
| proselint | en | misc.suddenly | misc/suddenly.py | 1 | 1 | regex patterns |
| proselint | en | misc.tense_present | misc/tense_present.py | 10 | 10 | tuple elements (ast) |
| proselint | en | misc.waxed | misc/waxed.py | 64 | 64 | generated: modifiers x 4 forms |
| proselint | en | misc.whence | misc/whence.py | 1 | 1 | regex patterns |
| proselint | en | mixed_metaphors.bottleneck | mixed_metaphors.py | 7 | 7 | tuple elements (ast) |
| proselint | en | mixed_metaphors.misc | mixed_metaphors.py | 5 | 5 | dict keys (ast, duplicates kept) |
| proselint | en | mondegreens | mondegreens.py | 8 | 8 | dict keys (ast, duplicates kept) |
| proselint | en | needless_variants | needless_variants.py | 361 | 361 | lines of needless-variants, key = text before the first comma |
| proselint | en | nonwords | nonwords.py | 32 | 32 | dict keys (ast, duplicates kept) |
| proselint | en | oxymorons | oxymorons.py | 17 | 17 | tuple elements (ast) |
| proselint | en | psychology.lie_detector | psychology.py | 2 | 2 | dict keys (ast, duplicates kept) |
| proselint | en | psychology.p_equals_zero | psychology.py | 1 | 1 | regex patterns |
| proselint | en | psychology.mental_telepathy | psychology.py | 1 | 1 | regex patterns |
| proselint | en | redundancy.misc.wallace | redundancy/misc.py | 2 | 2 | dict keys (ast, duplicates kept) |
| proselint | en | redundancy.misc.garner | redundancy/misc.py | 90 | 89 | dict keys (ast, duplicates kept); lines of redundancy/garner, key = text before the first comma |
| proselint | en | redundancy.misc.nordquist | redundancy/misc.py | 4 | 4 | dict keys (ast, duplicates kept) |
| proselint | en | redundancy.misc.after_the_deadline | redundancy/misc.py | 361 | 361 | lines of redundancy/after-the-deadline, key = text before the first comma |
| proselint | en | redundancy.ras_syndrome | redundancy/ras_syndrome.py | 20 | 20 | dict keys (ast, duplicates kept) |
| proselint | en | restricted.elementary | restricted/elementary.py | 849 | 848 | allow-list lines (off by default) |
| proselint | en | restricted.top1000 | restricted/top1000.py | 1000 | 1000 | allow-list lines (off by default) |
| proselint | en | skunked_terms | skunked_terms.py | 8 | 8 | tuple elements (ast) |
| proselint | en | social_awareness.lgbtq.terms | social_awareness/lgbtq.py | 10 | 10 | dict keys (ast, duplicates kept) |
| proselint | en | social_awareness.lgbtq.offensive | social_awareness/lgbtq.py | 9 | 9 | tuple elements (ast) |
| proselint | en | social_awareness.nword | social_awareness/nword.py | 1 | 1 | regex patterns |
| proselint | en | social_awareness.sexism | social_awareness/sexism.py | 43 | 43 | dict keys (ast, duplicates kept) |
| proselint | en | spelling.able_atable | spelling/able_atable.py | 68 | 68 | dict keys (ast, duplicates kept) |
| proselint | en | spelling.able_ible | spelling/able_ible.py | 156 | 156 | dict keys (ast, duplicates kept) |
| proselint | en | spelling.ally_ly | spelling/ally_ly.py | 8 | 8 | dict keys (ast, duplicates kept) |
| proselint | en | spelling.ance_ence | spelling/ance_ence.py | 3 | 3 | dict keys (ast, duplicates kept) |
| proselint | en | spelling.athletes | spelling/athletes.py | 17 | 17 | dict keys (ast, duplicates kept) |
| proselint | en | spelling.consistency | spelling/consistency.py | 14 | 14 | tuple elements (ast) |
| proselint | en | spelling.ely_ly | spelling/ely_ly.py | 3 | 3 | dict keys (ast, duplicates kept) |
| proselint | en | spelling.em_im_en_in | spelling/em_im_en_in.py | 49 | 49 | dict keys (ast, duplicates kept) |
| proselint | en | spelling.er_or | spelling/er_or.py | 24 | 24 | dict keys (ast, duplicates kept) |
| proselint | en | spelling.in_un | spelling/in_un.py | 4 | 4 | dict keys (ast, duplicates kept) |
| proselint | en | spelling.misc | spelling/misc.py | 129 | 129 | dict keys (ast, duplicates kept) |
| proselint | en | spelling.ve_of | spelling/ve_of.py | 3 | 3 | dict keys (ast, duplicates kept) |
| proselint | en | terms.animal_adjectives | terms/animal_adjectives.py | 46 | 46 | dict keys (ast, duplicates kept) |
| proselint | en | terms.denizen_labels.garner | terms/denizen_labels.py | 41 | 41 | dict keys (ast, duplicates kept) |
| proselint | en | terms.denizen_labels.norris | terms/denizen_labels.py | 19 | 19 | dict keys (ast, duplicates kept) |
| proselint | en | terms.eponymous_adjectives | terms/eponymous_adjectives.py | 2 | 2 | dict keys (ast, duplicates kept) |
| proselint | en | terms.venery | terms/venery.py | 98 | 98 | generated: TERM_MAP x 2 generic terms |
| proselint | en | typography.diacritical_marks | typography/diacritical_marks.py | 80 | 80 | dict keys (ast, duplicates kept) |
| proselint | en | typography.punctuation.misplaced | typography/punctuation.py | 2 | 2 | tuple elements (ast) |
| proselint | en | typography.punctuation.exclamation | typography/punctuation.py | 1 | 1 | regex patterns |
| proselint | en | typography.punctuation.hyperbole | typography/punctuation.py | 1 | 1 | regex patterns |
| proselint | en | typography.punctuation.spacing | typography/punctuation.py | 1 | 1 | tuple elements (ast) |
| proselint | en | typography.symbols.ellipsis | typography/symbols.py | 1 | 1 | regex patterns |
| proselint | en | typography.symbols.copyright | typography/symbols.py | 1 | 1 | regex patterns |
| proselint | en | typography.symbols.trademark | typography/symbols.py | 2 | 2 | regex patterns |
| proselint | en | typography.symbols.sentence_spacing | typography/symbols.py | 1 | 1 | regex patterns |
| proselint | en | typography.symbols.multiplication | typography/symbols.py | 1 | 1 | regex patterns |
| proselint | en | typography.symbols.curly_quotes | typography/symbols.py | 1 | 1 | regex patterns |
| proselint | en | uncomparables | uncomparables.py | 405 | 405 | generated: comparators x adjectives minus exceptions |
| proselint | en | weasel_words.very | weasel_words.py | 1 | 1 | regex patterns |

Limits of these counts:

- proselint: one row per `path` of a `Check`. A single regular expression is one item. Generated lists (`waxed`, `venery`, `uncomparables`) show the generated items. `exceptions` are not counted.
- textlint rules `max-comma`, `no-empty-section` and `textlint-rule-write-good` hold no list, so they have no row.
- humanizer-de: the catalogue has no machine-readable word lists. The `pNN` rows count quoted strings in the indicator block of pattern NN. A block can also quote a correction or an exception (pattern 45 does). Patterns with no quoted string have no row. Do not build a word list from these rows without reading the pattern.
- klartext: the split at commas is my rule. "ein Zeugnis/Beweis für" counts as one item.
- slopless: context and exception sets (for example literal objects of `jargon-faker`, or domain words of `prohibited-words`) are not items. Templates are counted as written; the "how" column gives the number of expansions.

### Vale: one row per package and rule type

`existence` and `substitution` files count their `tokens`, `swap` and `raw` entries (`swap` by key). A file of any other type is one item. Std is listed because PlainLanguage needs it.

| Package | Language | Type | Files | Items | Unique | Item kinds |
|---|---|---|---|---|---|---|
| Microsoft | en | capitalization | 1 | 1 | 1 | whole file 1 |
| Microsoft | en | conditional | 1 | 1 | 1 | whole file 1 |
| Microsoft | en | existence | 44 | 640 | 640 | tokens 636, raw 4 |
| Microsoft | en | occurrence | 1 | 1 | 1 | whole file 1 |
| Microsoft | en | substitution | 9 | 424 | 424 | swap 424 |
| Google | en | capitalization | 2 | 2 | 2 | whole file 2 |
| Google | en | conditional | 1 | 1 | 1 | whole file 1 |
| Google | en | existence | 42 | 263 | 263 | tokens 262, raw 1 |
| Google | en | substitution | 5 | 131 | 131 | swap 131 |
| RedHat | en | capitalization | 1 | 1 | 1 | whole file 1 |
| RedHat | en | conditional | 1 | 1 | 1 | whole file 1 |
| RedHat | en | existence | 19 | 219 | 219 | tokens 218, raw 1 |
| RedHat | en | occurrence | 1 | 1 | 1 | whole file 1 |
| RedHat | en | readability | 1 | 1 | 1 | whole file 1 |
| RedHat | en | repetition | 1 | 1 | 1 | whole file 1 |
| RedHat | en | sequence | 1 | 1 | 1 | whole file 1 |
| RedHat | en | spelling | 1 | 1 | 1 | whole file 1 |
| RedHat | en | substitution | 11 | 1298 | 1282 | swap 1298 |
| Elastic | en | existence | 18 | 69 | 68 | tokens 68, raw 1 |
| Elastic | en | repetition | 1 | 1 | 1 | whole file 1 |
| Elastic | en | sequence | 1 | 1 | 1 | whole file 1 |
| Elastic | en | spelling | 1 | 1 | 1 | whole file 1 |
| Elastic | en | substitution | 11 | 326 | 326 | swap 326 |
| Joblint | en | existence | 15 | 138 | 137 | tokens 138 |
| Joblint | en | substitution | 2 | 4 | 4 | swap 4 |
| Openly | en | capitalization | 1 | 1 | 1 | whole file 1 |
| Openly | en | consistency | 1 | 1 | 1 | whole file 1 |
| Openly | en | existence | 11 | 71 | 69 | tokens 65, raw 6 |
| Openly | en | metric | 1 | 1 | 1 | whole file 1 |
| Openly | en | occurrence | 1 | 1 | 1 | whole file 1 |
| Openly | en | spelling | 1 | 1 | 1 | whole file 1 |
| Openly | en | substitution | 4 | 57 | 57 | swap 57 |
| PlainLanguage | en | Std.* (inherited) | 3 | 3 | 3 | whole file 3 |
| PlainLanguage | en | existence | 14 | 48 | 48 | tokens 45, raw 3 |
| PlainLanguage | en | occurrence | 1 | 1 | 1 | whole file 1 |
| PlainLanguage | en | sequence | 1 | 1 | 1 | whole file 1 |
| PlainLanguage | en | substitution | 7 | 527 | 527 | swap 527 |
| PlainLanguage Strict | en | substitution | 1 | 145 | 145 | swap 145 |
| Std | en | capitalization | 1 | 1 | 1 | whole file 1 |
| Std | en | conditional | 1 | 1 | 1 | whole file 1 |
| Std | en | existence | 12 | 210 | 210 | tokens 209, raw 1 |
| Std | en | occurrence | 1 | 1 | 1 | whole file 1 |
| Std | en | substitution | 3 | 72 | 72 | swap 72 |

Left out (AsciiDoc markup rules): `AsciiDoc` 14 files, 14 items, 14 unique; `OpenShiftAsciiDoc` 16 files, 104 items, 104 unique. Together 30 files and 118 items.

## 2. Addresses and checksums

I computed each sha256 from a download of 2026-12-22.

### npm tarballs

npm never changes a published version. Address form: `https://registry.npmjs.org/<name>/-/<base name>-<version>.tgz`.

| Source | Version | Address | sha256 |
|---|---|---|---|
| write-good | 1.0.8 | https://registry.npmjs.org/write-good/-/write-good-1.0.8.tgz | f54db3db8db0076fd1c05411c7f3923f055176632c51dc4046ab216e51130221 |
| weasel-words | 0.1.1 | https://registry.npmjs.org/weasel-words/-/weasel-words-0.1.1.tgz | e733a3257e64716220ba1a58a9fad82135488f8278aed9543569476ae514b03d |
| passive-voice | 0.1.0 | https://registry.npmjs.org/passive-voice/-/passive-voice-0.1.0.tgz | dd4cb61d1ac7a44308214e2e6b78f608217ccefb6984f80a3d0e09da4130ee95 |
| adverb-where | 0.2.6 | https://registry.npmjs.org/adverb-where/-/adverb-where-0.2.6.tgz | 8431b147f87f0a038d51b96e9a41299558b9cddcd2d0ed570091ff8085c94754 |
| too-wordy | 0.3.6 | https://registry.npmjs.org/too-wordy/-/too-wordy-0.3.6.tgz | fa789ec6e653a5bf4238de629146cdf28cc11053bf381c89da5db08f2520b2f1 |
| no-cliches | 0.3.6 | https://registry.npmjs.org/no-cliches/-/no-cliches-0.3.6.tgz | 5c9013c53c9d1a20cca15459ff60cf8e94ccd0c96fc0c27ba34696b78336d484 |
| e-prime | 0.10.4 | https://registry.npmjs.org/e-prime/-/e-prime-0.10.4.tgz | 35d663ffbcacaf8a6f20da60eabf4042b932214789f8ca9482058dc8974b9785 |
| textlint-rule-max-comma | 4.0.0 | https://registry.npmjs.org/textlint-rule-max-comma/-/textlint-rule-max-comma-4.0.0.tgz | 96b517bc365a7119bcd702a06c3a01bd0d27af55d6a5c31ec71247843ebed220 |
| textlint-rule-no-empty-section | 1.1.0 | https://registry.npmjs.org/textlint-rule-no-empty-section/-/textlint-rule-no-empty-section-1.1.0.tgz | e6bc4e28990c9f1a45007172f4104a9021d459abab43ee8c34fbf4fcc66334d1 |
| @textlint-rule/textlint-rule-no-unmatched-pair | 2.0.4 | https://registry.npmjs.org/@textlint-rule/textlint-rule-no-unmatched-pair/-/textlint-rule-no-unmatched-pair-2.0.4.tgz | 50b8938e4515a85165e218b09c96165bb83561237a90f5ebb2caae9004c5ee2b |
| textlint-rule-terminology | 5.2.16 | https://registry.npmjs.org/textlint-rule-terminology/-/textlint-rule-terminology-5.2.16.tgz | dce0b56ac048963b6ba7f229fc402600aab237928f16e2883dbe048c4fde19b6 |
| textlint-rule-stop-words | 5.2.0 | https://registry.npmjs.org/textlint-rule-stop-words/-/textlint-rule-stop-words-5.2.0.tgz | 3cc1ad7f0a6d8a2c0a2026f9fc778840aa6540a49c502588061f1cce33a715a3 |
| textlint-rule-rousseau | 1.4.8 | https://registry.npmjs.org/textlint-rule-rousseau/-/textlint-rule-rousseau-1.4.8.tgz | 41818e508019f67f96b5156013a8a128063f8eb7e1fa89c3c760d79af46b4e99 |
| @textlint-rule/rousseau | 2.0.4 | https://registry.npmjs.org/@textlint-rule/rousseau/-/rousseau-2.0.4.tgz | c6e4838a3fd7ab3a0f9cc633ee8f2d78ab06a8e189e2413c5635ac4b56e2c753 |
| textlint-rule-write-good | 2.0.0 | https://registry.npmjs.org/textlint-rule-write-good/-/textlint-rule-write-good-2.0.0.tgz | aac60b0e34226c2ab7fb2a76dd35cce6ab9ad0c626abb8daf8960883823e1ad0 |
| slopless | 0.2.42 | https://registry.npmjs.org/slopless/-/slopless-0.2.42.tgz | b2b811f5d319308bab7ea315362a467d1dd65245863cef258513ef4f263b9677 |
| retext-equality | 6.6.0 | https://registry.npmjs.org/retext-equality/-/retext-equality-6.6.0.tgz | 286c3d0008e0eb21bf2de668da78b44219226b8e0c7c698fa1c138adf706ce42 |
| retext-profanities | 7.2.2 | https://registry.npmjs.org/retext-profanities/-/retext-profanities-7.2.2.tgz | 0cafe31e7bb74da22df1ca6ee319aa8518d775dc7ac683fa460ab1a9a0b2df13 |
| cuss | 2.2.0 | https://registry.npmjs.org/cuss/-/cuss-2.2.0.tgz | 66b19c6086d3fb3eac3769daf97dd695290ecc24b0fddbc30688418c629b776f |
| retext-simplify | 8.0.0 | https://registry.npmjs.org/retext-simplify/-/retext-simplify-8.0.0.tgz | f41fd1f992e0a3ace267699a8705d333c8742f6a36149f132c7d989b5e9ced6c |
| hedges | 2.0.1 | https://registry.npmjs.org/hedges/-/hedges-2.0.1.tgz | 5042a5e130372a18a0d5a71d34f0f2f2980475c600e5794fc7d58178abcf0a28 |
| fillers | 2.0.1 | https://registry.npmjs.org/fillers/-/fillers-2.0.1.tgz | 5766b141625647eaa4f7feb48310dfac5148961210b2f777d3750041c4caa75e |
| weasel-words-german | 0.1.0 | https://registry.npmjs.org/weasel-words-german/-/weasel-words-german-0.1.0.tgz | 66219520dcc19841a93472acd8fe1db92259954b22369ba903367bb6d4432c93 |

For hedges, fillers and retext-simplify these npm tarballs replace the GitHub archives of the earlier file. The item counts are the same.

### Single files

All 107 raw GitHub files matched the file in the commit archive byte for byte.

| Source | Version or commit | Address | sha256 |
|---|---|---|---|
| GNU Diction | 1.14 | http://deb.debian.org/debian/pool/main/d/diction/diction_1.14.orig.tar.gz | da012fb3a5cba6566d238cda869b0cecdbef0452780c4d368100a840472fd7fc |
| plainlanguage.gov | fd7694740f19c0ed20ed71c2dd1dc92699e920fa | https://raw.githubusercontent.com/GSA/plainlanguage.gov/fd7694740f19c0ed20ed71c2dd1dc92699e920fa/_pages/guidelines/words/use-simple-words-phrases.md | cede672a89387c9041ad755e8b1241ec769388103fe012a2d40abc1cd341c452 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/config/default.json | 3da37d1a9f4b9de3cbaac9af73c0b59a772cb1374e19be56636a15eed88ac4f2 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/registry/checks/types.py | b1d308f6a2c3db97ba3377b6dab3d8419101e70863f41b655615105407007225 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/registry/checks/__init__.py | bea54a81bbc48f4e81b26e444450a5d5c9a2cdb925a1926a6ee8dd57502e8731 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/annotations.py | b7b77ea3f1a724484535e1f2097961792166679a362d2829ed536262f5b4b7dd |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/archaism.py | 354bdba228227d0adc8b910fcfed3f4638a74659c1278606fd0c3fa4996b88a0 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/cliches/diction | a0c90a8267239fa17cc97621a66f896a2ebace9e12d72240ec8244208fbb5703 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/cliches/garner | 06108c9d775328b3ab98ef639ffa90659f8c0108d55091c2679d41aaff1e8a43 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/cliches/hell.py | d3fd8566feef523b2782b49717480487321ffda480768b8fa417219ed54f11ab |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/cliches/misc.py | fdf3da060780d7a1102e2d37cf451d21966fa15ff2e869570471c9699c77995f |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/cliches/write-good | 998afd7672ed77a4deddfd9e74ee4932c12c08b49740a8d8e1b2960dc74c0df4 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/dates_times/am_pm.py | 841f7ac6b1432a5c63591424565494daec4b250524b0235e36db605d8c3684a8 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/dates_times/dates.py | 344346112c46fed05e435a88ff310115ab2377de7e41cc3047e7226cedff6618 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/hedging.py | 65ec7d1d3cca8e7de49b1ce203b789b9fc3fd27918642348e57112bd379506e5 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/industrial_language/airlinese.py | 760e4b9ae756f00883fe307cf8c12656f74a1357960eac235f1cda400b36f06d |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/industrial_language/bureaucratese.py | 9e729457f14dd0dbc52f322c48b137f7845864e9aa81cbff6b0c5cd60e956839 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/industrial_language/chatspeak.py | 71726541d65182c9abca4e8ff26a01a6f4898683565f5c3db314e51e643ccd30 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/industrial_language/commercialese.py | 584e4c172d6057910ef59a0dcb38eb7f441762b822b8049ae935a1cb180bf5fa |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/industrial_language/corporate_speak.py | 0abb1552208a69fea21492b06a3beab507485ef679f6c0a9c08f8e055436ee29 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/industrial_language/jargon.py | 8569650002fc42b68a93cd6a5ca734fde3df1a57a5de267abae0ea4f8835a19c |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/lexical_illusions.py | 3064e8b0497cac8bdbe701b47a8525dea7d00f2917f06cd0fc5f8f13290b4831 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/malapropisms.py | 35af1384024767ed27f2c7fb33f312c2e86cdf86d10b8986b87024b1e4b90ccc |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/misc/apologizing.py | 593c2547d6cbaa0f9f5c5e2926dd230edd8706793c2ac3bfa9432efd39a11c7e |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/misc/back_formations.py | 49a799a5a940fde2181ab0b6dcc5168cc75035d91c459304147effe1839cd92b |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/misc/but.py | 043300f6f32ee8c70a53cd8fc521615090c79fc94f05465d903c5dfe1c0f9620 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/misc/capitalization.py | f0a82e12f90dc43d97ab0dfac6af0551bfe7d3b88727b1df99740aadb91ae980 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/misc/composition.py | 4ec07030155d12cd047f4df88a6d4f90e4c92256dcbfd552f94698c39442d241 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/misc/currency.py | 0a959cc2c851cfafb8633fb7f170e5b9b466598cf8100f1658dc6df50185ec36 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/misc/debased.py | aefad68b9a7bd56d6d5c2c306cc0574471054029402901f7bdaf5790219da4d0 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/misc/false_plurals.py | 7bd86ba10b40911e59342c6497704a166cd973fc6d013044c3a39571fe2633d9 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/misc/greylist.py | 81ef7591b28277b98983b271e7bbfc30e19ff35fecf606c58e4272de8c7c66f7 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/misc/illogic.py | 5cd0984fe752ced525c3a6dd6b9cfff4a55107b5b02b2b55d34cd771a4c6f86d |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/misc/inferior_superior.py | 1fd822788a56cf995871a5e5c4a1747c98b6147cafe559278033c83b7d010f2a |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/misc/institution_name.py | acd64f68690a7032356886ec1e3929ae26e992a1c59092bccf14b24e83e4a619 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/misc/latin.py | 4b6152dac1ab8f5b4f51b6f73f10d8d6196a1b3ef216aa8d0bbe948f97c60d11 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/misc/many_a.py | b73b5208651117d59cd788639ca818562530571f484f95a39c570554541c1f7e |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/misc/metadiscourse.py | dafb106dd70ef51e15f1da5843f81637b89760b65197f753a0fbebc56472ba76 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/misc/narcissism.py | 216e705bfa5d9dc6d7971e0e627dc266bd76dddfa93143c52f7a411aeb27ce23 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/misc/not_guilty.py | 670d261df9897965f9967e4f9dba97a60fa2e11626db1a3ec7e94af610e57407 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/misc/phrasal_adjectives.py | 01f338dac1566f964d578031c78addc3eb3de854d18385ba027cf36e231d89fc |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/misc/preferred_forms.py | fefea51f8bf915b9ef8c4463d54e8fe83ea29d167d42410490a217167c526e2b |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/misc/pretension.py | 968b514b8a754090637e85b22c8e549cfce47a23ad189463b8103ca029398a7b |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/misc/professions.py | aaacf3046ba6c72849698acbba3024064b3bb9755491f24a309d29489a0ca24d |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/misc/scare_quotes.py | 1ac11bd1b35d88cb2eb7620b3ef605189604fb16e2a3e342d43e0cbd700b3d4b |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/misc/suddenly.py | bddb81cc0a18524787cd3634532afe784fad80fc8c0725d6f3e0284470b9ef89 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/misc/tense_present.py | a9c9b317c5423834b9673604f59ef1b30b6824686e6d98a94f1fbf4936e819bf |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/misc/waxed.py | 142bbcf67cf0ea1975f625deb546382f7c76ba60bb043634951c64618f059420 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/misc/whence.py | ae33b9efb8bc91a0d2bfa422dc9d0665ebbcdd9b1e1cad3cfef19d7ad3c43424 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/mixed_metaphors.py | 6d48ef76b7fb2293f5fb8000287f3734443aeb1b3caa6aae98994f27670d0825 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/mondegreens.py | e9e30efead06f5044df9a56190963ab9e43760ee92b055cb4be345131f39d2b0 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/needless-variants | 3148f8a2f3ba09eee6a6a8284a2d709611d2f51b228afab74db37160adae3316 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/needless_variants.py | 62917b81d08024ba7fe8566756cfaf8f167537eb4d9f8faf9415cfdc64a63910 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/nonwords.py | 997f1834b3b2b9aa83e7f1f3891d7445698894eec0355665e0b52c9c1834773d |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/oxymorons.py | 7c29cae2eff122ea7711f7b1fe803ee95c855c5a31cd81ecdb91f5a7fcedc068 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/psychology.py | f64989cc9866273b082f5173d93063ced284ca6050952c046b500b05fb9b3e78 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/redundancy/after-the-deadline | 283b47da43f477e8f7457b66e5f065d40516f1e668a69bd1446f28fb3a0353e3 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/redundancy/garner | 226db81fbdd7361b2ba08096d72670b69cd7ebe952c27c12f389a24809735d53 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/redundancy/misc.py | 2c5ee65541f0e43a021b7a4d457cd0ed59a1f2bfde53289e28c90df1a31acf92 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/redundancy/ras_syndrome.py | 110ecf450cf88ab3e6cd7647dd56016c65b00ea99307260433fc1bf196d24399 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/restricted/elementary | 7e793e661ec22f7f345254a5fbd6e16d4309f94a26673587f068594d681b340e |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/restricted/elementary.py | 7d7b49f39fd8afc4e01ce66b20d8d5d59889d6b7f4e08d3038a0b14b828bf8c0 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/restricted/top1000 | d9e05490d10f0426e5e3ce0a720892fbeb6b8c6c6df90432f8fb4b461b5f398f |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/restricted/top1000.py | 84d32b89cfe250e10cb278e923681a8b17e28ebe22ad60e10ab85730ad02a140 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/skunked_terms.py | e7c17d92ab29d7ec6d2bba7a818fb11b2724150f514886d48b50f1b72093178d |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/social_awareness/lgbtq.py | f7243e6b14bfac628dc1ab75e11152cd56ac493f426ba9f5c2bd69ee2fd80ae7 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/social_awareness/nword.py | 8881cc975e5fb043a4b3a62e890cc39299e274bd36e398b380dd8df61a835e5c |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/social_awareness/sexism.py | c74ec0ce707f07c472a90bd3d6a90945a3ca517cd555d3277a61c6c3c163a3f3 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/spelling/able_atable.py | a13cb4045f35993421f423968c65efe4f666d3e6b4fbbedd509ae84841b9aae4 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/spelling/able_ible.py | 15f2531a8156ec27c6a363a63fe042cd08277c7e5033b135cb8ed499b5749f92 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/spelling/ally_ly.py | 457e6c18084676027a4a80bdda942181a722b2804fd9b925354e49f5f6197ea2 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/spelling/ance_ence.py | 2c5bd357297dcbbdda6bde5eeb6b6a5f331121a0ef7c7f11fafae0119615cf68 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/spelling/athletes.py | 8c9f057dba6e0f3e9f2f268e893a6cb34cde36112266b0ced15431688d8b037f |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/spelling/consistency.py | 0b6ab3f4cdb53be07ced653ec2791208e5f45ba4ff82b66984c30b643b00ad49 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/spelling/ely_ly.py | c7ad0b2f4cfefe272b7d5f4a8ca4c7bfcccbad98f8c3632fe32633f48dd7e174 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/spelling/em_im_en_in.py | 8251d4e1a37d179a6384b881a17e49d9a591ee9c86029c968bf22b6276adb8a3 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/spelling/er_or.py | 8fc90295dd76dd5c397b9f2be9fa40efc6149b7b51eaf0ac49e2a43766901590 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/spelling/in_un.py | bcc59b5da875558b8e87cb8cd843e7e8d49c1a5b1402005fd2700224b84514f0 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/spelling/misc.py | 05f0777984407bdc6c98549bab59629293af01ff00ff24ccf1d2cd90a4ea85ab |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/spelling/ve_of.py | 691b5cc1d4fdd4c585dd0c98827e3f5f3e92a0a51d83ce33c61fd91a29e970a6 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/terms/animal_adjectives.py | b5fc1decf6e8b73636255a2a3148caf270018c803be30265fec95035f29c2f86 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/terms/denizen_labels.py | e99fccff2bf84ea5b34420c05433f6cdf26b8ebc1169e775de07eba5ec582534 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/terms/eponymous_adjectives.py | 7746b8f3795f94dc1205ea88e04dadadeccfcaa0d1246295d8d903a8e421f3c6 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/terms/venery.py | 1b85842d38173b4f39f79e7a1e3691da025c9412b9f9a2c102b8f7afce9012ec |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/typography/diacritical_marks.py | a1243bbde51eadbac62acde0c99b547d611cf2f058a8efb18ac77faf162ee7d2 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/typography/punctuation.py | 48c271c00f14769ee8318201650e0d9860353cf6ae63b98ef6d86a8d9258cfec |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/typography/symbols.py | 180b993040fe71a33579c284022bef7aa80a32c7a1a7c3ffab730889bb75a9e1 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/uncomparables.py | e6842c6cf15f2ee47782fa9d48d04ad3a9e5b5f29b6d3c89db6d02cedfd61582 |
| proselint | a83a6164999803909f69eb3274d783c7070e73c1 | https://raw.githubusercontent.com/amperser/proselint/a83a6164999803909f69eb3274d783c7070e73c1/proselint/checks/weasel_words.py | 8abd95ac8337c59d2a9ea18c3b5dcf51eab9dc488ef99781e86e5ad11910a600 |
| Writing Style | a8771565bfca721b60db145399399fe9b109e5e6 | https://raw.githubusercontent.com/thedataking/SublimeWritingStyle/a8771565bfca721b60db145399399fe9b109e5e6/SublimeWritingStyle.sublime-settings | 340de9cdb90f4e192c5a0fdef7e420279ecc365757bfa00b3963aab2e17d8547 |
| Writing Style | a8771565bfca721b60db145399399fe9b109e5e6 | https://raw.githubusercontent.com/thedataking/SublimeWritingStyle/a8771565bfca721b60db145399399fe9b109e5e6/SublimeWritingStyle.py | 1d099194fb846c5a0a89d4daf88491eeddeedc6f2bf45ac91641a1087d658b4c |
| text-cli | 99e3c3843e9e71b37efe51af8402be512295d59d | https://raw.githubusercontent.com/KLIXPERT-io/text-cli/99e3c3843e9e71b37efe51af8402be512295d59d/internal/lint/rules_de.go | 3f5b3c284a5823d0a1db87aecb3ea884411b5438aa20c7f121bb1bc632f37738 |
| text-cli | 99e3c3843e9e71b37efe51af8402be512295d59d | https://raw.githubusercontent.com/KLIXPERT-io/text-cli/99e3c3843e9e71b37efe51af8402be512295d59d/internal/lint/lint.go | bc09634ba6c6538d5ad39916e6dd07c58ea217135a45be68ccf084efb5e1aee2 |
| text-cli | 99e3c3843e9e71b37efe51af8402be512295d59d | https://raw.githubusercontent.com/KLIXPERT-io/text-cli/99e3c3843e9e71b37efe51af8402be512295d59d/internal/textproc/segment.go | 1a09191820d4e213898fbe571823b8e50d256fa615953d340d85d7d9b9f03d37 |
| remove-slop-skill | 3006c5d5836e3b909c45fe5416ad375b1329385b | https://raw.githubusercontent.com/Ultra-Smashed/remove-slop-skill/3006c5d5836e3b909c45fe5416ad375b1329385b/skills/remove-slop-skill/lexikon.json | 76f7c06062a11fc2bfc6a70f3da370a70d1851bc838f280e0dd9ace12272b1c8 |
| remove-slop-skill | 3006c5d5836e3b909c45fe5416ad375b1329385b | https://raw.githubusercontent.com/Ultra-Smashed/remove-slop-skill/3006c5d5836e3b909c45fe5416ad375b1329385b/skills/remove-slop-skill/slop.py | e432ccc67ec3cf9358da1a581dbf954516b827a29ca165ce93f0c510a3af43ad |
| humanizer-de | 0d6f4f9e93ae6475eb4a7a7b3b2da8687ff12158 | https://raw.githubusercontent.com/marmbiz/humanizer-de/0d6f4f9e93ae6475eb4a7a7b3b2da8687ff12158/references/patterns.md | 3bdad5f467d442472e4e095de6d9ab8fcb85a3221f8cb9d9c8eb32258d8ed70e |
| humanizer-de | 0d6f4f9e93ae6475eb4a7a7b3b2da8687ff12158 | https://raw.githubusercontent.com/marmbiz/humanizer-de/0d6f4f9e93ae6475eb4a7a7b3b2da8687ff12158/scripts/german_pattern_lint.py | 4f509490b57be213d34ad4fa7e50f3c4b64539b31e5b1a1918b4ad18a4586842 |
| humanizer-de | 0d6f4f9e93ae6475eb4a7a7b3b2da8687ff12158 | https://raw.githubusercontent.com/marmbiz/humanizer-de/0d6f4f9e93ae6475eb4a7a7b3b2da8687ff12158/scripts/unicode_lint.py | 9ce4cddfc297c3d13d3726c12957aae3ca663decac9eb2cfda3a0130d12d4f27 |
| humanizer-de | 0d6f4f9e93ae6475eb4a7a7b3b2da8687ff12158 | https://raw.githubusercontent.com/marmbiz/humanizer-de/0d6f4f9e93ae6475eb4a7a7b3b2da8687ff12158/scripts/rhythm_lint.py | fa2f1dedd0ac3f7c4a5c1b355b5a9adee762537fe0633b9dd274104760f5a084 |
| klartext | d000b739f74e6c90f966353d93816a5326b15661 | https://raw.githubusercontent.com/severinschweiger/klartext/d000b739f74e6c90f966353d93816a5326b15661/SKILL.md | 86f109e55a59869f456f3303b846fb2f5163b819d403a6c34a8956f4b6f52229 |
| retext-equality YAML | a94a6521e987bbf6cbf4d362e7e35244aa086311 | https://raw.githubusercontent.com/retextjs/retext-equality/a94a6521e987bbf6cbf4d362e7e35244aa086311/data/en/ablist.yml | 175ddb7ae6ad57fb0ccc18f9b89e0dfdea083cb66934bc3b73fc4abb34d161f8 |
| retext-equality YAML | a94a6521e987bbf6cbf4d362e7e35244aa086311 | https://raw.githubusercontent.com/retextjs/retext-equality/a94a6521e987bbf6cbf4d362e7e35244aa086311/data/en/condescending.yml | d553fb042887eec0f614aa14ed83b7f7dd6ca18ff83b4dc46ecaf7b154f33418 |
| retext-equality YAML | a94a6521e987bbf6cbf4d362e7e35244aa086311 | https://raw.githubusercontent.com/retextjs/retext-equality/a94a6521e987bbf6cbf4d362e7e35244aa086311/data/en/gender.yml | 910afe6d9aae592cbb0e1d89d87ffc92da2abd5171c71726e984f39e456bea31 |
| retext-equality YAML | a94a6521e987bbf6cbf4d362e7e35244aa086311 | https://raw.githubusercontent.com/retextjs/retext-equality/a94a6521e987bbf6cbf4d362e7e35244aa086311/data/en/lgbtq.yml | 6415f1b970f4267676a2cfb6f89f3d2b1d0e3001882a043ee3f3fd7ec405f27a |
| retext-equality YAML | a94a6521e987bbf6cbf4d362e7e35244aa086311 | https://raw.githubusercontent.com/retextjs/retext-equality/a94a6521e987bbf6cbf4d362e7e35244aa086311/data/en/press.yml | 2eba9f2ffb70924a60b430c2edc0998973a13fd33148a2b63bf03451185a4c8d |
| retext-equality YAML | a94a6521e987bbf6cbf4d362e7e35244aa086311 | https://raw.githubusercontent.com/retextjs/retext-equality/a94a6521e987bbf6cbf4d362e7e35244aa086311/data/en/race.yml | 59b3a26bd9ef97a58eaf3bebe7af3f99e722c9825e5bf8b5902ade32af18db4c |
| retext-equality YAML | a94a6521e987bbf6cbf4d362e7e35244aa086311 | https://raw.githubusercontent.com/retextjs/retext-equality/a94a6521e987bbf6cbf4d362e7e35244aa086311/data/en/slogans.yml | 5ef249180972d66990b579ff9bfc73bd22bd8b63fc71e4b0a8ac2dbee1e7ef2c |
| retext-equality YAML | a94a6521e987bbf6cbf4d362e7e35244aa086311 | https://raw.githubusercontent.com/retextjs/retext-equality/a94a6521e987bbf6cbf4d362e7e35244aa086311/data/en/suicide.yml | dad7fd14338e5d9f64b442f3e2638fe597ffa757d2791edb0848685c0fc79644 |

`moria.de` did not resolve again. The Diction file is Debian's `orig` tarball. I did not compare it with the upstream file.

### Vale: release assets

The Vale packages have too many files for single rows. Use the release asset. The checksum belongs to the zip file. All `.yml` files in each zip are byte-identical to files in the archive of the fixed commit. A maintainer can replace a GitHub release asset, so the checksum is the guard.

| Package | Version | Address | sha256 |
|---|---|---|---|
| Microsoft | v0.16.0 | https://github.com/vale-cli/Microsoft/releases/download/v0.16.0/Microsoft.zip | ea6d6cea67410996754ac856df365568c0c2f069eef8fb57e25a7d0be7919123 |
| Google | v0.8.0 | https://github.com/vale-cli/Google/releases/download/v0.8.0/Google.zip | b30d78b6a574c998dacb96a42c67b7820160ec570d8ea19dc2d322b227ca78f1 |
| Red Hat | v688 | https://github.com/redhat-documentation/vale-at-red-hat/releases/download/v688/RedHat.zip | d22fe8c5440dc71dbd52d5758d3f8db705a9896f85f0a4c215e1fbfb05795f93 |
| Red Hat AsciiDoc | v688 | https://github.com/redhat-documentation/vale-at-red-hat/releases/download/v688/AsciiDoc.zip | ec2c9c8fe17d73acab9c33856d7ac35d6b20696da234d98ce96ad8cc2d09d7c4 |
| Red Hat OpenShiftAsciiDoc | v688 | https://github.com/redhat-documentation/vale-at-red-hat/releases/download/v688/OpenShiftAsciiDoc.zip | 5bc5adae96b53abae260cf326a24ede2ec347da624e64cdde1d414bc50db848e |
| Elastic | v1.7.3 | https://github.com/elastic/vale-rules/releases/download/v1.7.3/elastic-vale.zip | 1641b49d6ed2f033039ac783286ae325e11616d821abe466cf6e834a1cd2156a |
| Joblint | v0.4.1 | https://github.com/vale-cli/Joblint/releases/download/v0.4.1/Joblint.zip | a4322a76582dff1017a7d0965e6c50aacb5df95b28f0f31616ed09d41b1581e5 |
| Openly | 0.4.6 | https://github.com/ChrisChinchilla/Openly/releases/download/0.4.6/Openly.zip | 7a4aac73d570c648566f8b629ac7c8f1b697acb7cfef816ae1553c995d73a899 |
| PlainLanguage (with Strict) | v0.1.0 | https://github.com/vale-cli/PlainLanguage/releases/download/v0.1.0/PlainLanguage.zip | 64657de3e00f902a6e73ad66badb2da05bec62aa9cb1b7e7e5f0a9596bd071b2 |
| Std | v0.2.2 | https://github.com/vale-cli/Std/releases/download/v0.2.2/Std.zip | 02897dd9d428b31aec77c587c6b689b164f77b8da3d3cffe0cb931f301820bf3 |

### LanguageTool

These repeat the checksums of `research-sources-de.md`. All five match.

| File | Address | sha256 |
|---|---|---|
| de/grammar.xml | https://raw.githubusercontent.com/languagetool-org/languagetool/d094dda29d76a4e557c3f9c36bbcc9704eaedea0/languagetool-language-modules/de/src/main/resources/org/languagetool/rules/de/grammar.xml | 8401c612261b1334b1693083e003b3cc584050ad1d91d64263ddd934a477cb2d |
| de/style.xml | https://raw.githubusercontent.com/languagetool-org/languagetool/d094dda29d76a4e557c3f9c36bbcc9704eaedea0/languagetool-language-modules/de/src/main/resources/org/languagetool/rules/de/style.xml | 9dbcecc685bba8537fdec49b28ad78200bc07b10c757d291892f6018970ca780 |
| en/grammar.xml | https://raw.githubusercontent.com/languagetool-org/languagetool/d094dda29d76a4e557c3f9c36bbcc9704eaedea0/languagetool-language-modules/en/src/main/resources/org/languagetool/rules/en/grammar.xml | bad38929a31d4e180086d7adc50e8e1d04d347a6766ad61cb0dc93b406da99f7 |
| en/style.xml | https://raw.githubusercontent.com/languagetool-org/languagetool/d094dda29d76a4e557c3f9c36bbcc9704eaedea0/languagetool-language-modules/en/src/main/resources/org/languagetool/rules/en/style.xml | 8ce7467ecb838255ede0be6e0fe32040b1598e96c2a0c8003ce1b8fcf26638cd |
| segment.srx | https://raw.githubusercontent.com/languagetool-org/languagetool/d094dda29d76a4e557c3f9c36bbcc9704eaedea0/languagetool-core/src/main/resources/org/languagetool/resource/segment.srx | 93c166d02f9461d037e93d207429594396a0aaf24e249b161150646e5b60b5e6 |

## 3. The 17 checks of remove-slop-skill

Source: `skills/remove-slop-skill/slop.py` at `3006c5d5`. The 17 checks are the `rule_*` methods. Line numbers below are in that file.

Words used:

- **line**: one Thymer line (one paragraph) is enough. **note**: the check needs several lines.
- **prose**: the source runs the check only on prose. `blocks()` (93-108) marks list and heading blocks, and `prose()` (187-188) removes them. The plugin then needs the line type.

Facts for all checks:

- `run()` (164-175) also applies the regular expressions of `lexikon.json`. They are not part of this table.
- The language is chosen once per text from hint words (82-86, 432). The option `beide` uses both (152).
- The input is masked: front matter, code, URLs, and text in `„…“` or `»…«` (69-79). Only `artefakte` and most of `markdown_deko` read the raw text.
- Overlapping hits of the same form are merged: the first one stays (177-185).
- A sentence ends at `. ! ? …` and a space, with an abbreviation list (42-43, 111-139).

| Check | Languages in the source | Scope | Bold or line type | Limits and notes |
|---|---|---|---|---|
| `trikolon` (209-238) | de, en (`und, oder, sowie, and, or`) | line | prose | Three items of 1-3 words. Skips digits, 2+ words of `trikolon_ausnahmen` (German words), comma continuation (220-225) and particles (231). German and `beide`: all last words capitalised, or all single lower-case words (235-238). English: each item at most 2 words (233-234). |
| `gedankenstrich` (240-245) | any | line | none | Every `—`, and every spaced `–`, `-`, `--` between word characters (36-37). No minimum. The hit is a window of 25 characters on each side, so two close dashes merge into one. |
| `doppelpunkt` (247-257) | any | note | prose | At most 5 words before `:`, at least 6 after, no time such as `1:2`. Reports only if 2 or more sentences in the text match (255). |
| `hypophora` (259-268) | any | line | prose | A question of at most 8 words, then a sentence without `?` in the same paragraph (263-267). |
| `stakkato` (270-272, 190-205) | any | line | prose | 3 or more sentences in a row of 1-5 words, no `?`. A blank line ends the run (196). |
| `anapher` (274-287) | any | note | prose | 3 or more sentences in a row with the same first two words. No paragraph break ends the run (278-287). |
| `negations_countdown` (289-294, 49) | de, en (one set) | line | prose | 2 or more sentences in a row that start with `kein, keine, keinen, keiner, keines, nicht, ohne, no, not, never, nie`, each at most 10 words. |
| `absicherungs_stapel` (296-306) | de, en (`absicherung`) | line | prose | 3 or more hedge terms in one sentence. German has `gewissermaßen` twice, so one use counts 2 (298). |
| `klammer_nuance` (308-314, 40) | de, en (`klammer_qualifier`) | line | none | A bracket of 3-140 characters on one line with at least 1 qualifier. |
| `nominalstil` (316-323, 41) | de only (317) | line | prose | 4 or more capitalised nouns on `ung, heit, keit, ion, ität, ierung, ismus, nahme` (+`en`), and at least 0.2 of the words. |
| `gleichtakt` (325-339) | any | note | prose | 8+ sentences (of 3+ words) with coefficient of variation < 0.3; or 4+ paragraphs (15+ words) with < 0.15. |
| `analogie_parade` (343-348) | any (21 brand names) | line | prose | 3 or more different brands in one sentence. Case matters. |
| `konnektoren_sucht` (352-360) | de, en (`konnektoren`) | note | prose | 2 or more sentences in the text start with a connector followed by a space or comma. Case matters. |
| `listen_reflex` (362-394) | de, en (ordinal words) | note | list items for part 1; none for part 2 | Part 1: a list of exactly 3, 5, 7 or 10 items at one indent, longest at most 1.5 times the shortest (381). Nested items enter the length test (379), and list numbers count as words. Part 2: `Erstens`/`Zweitens`, `First`/`Second`, `Der erste`/`Der zweite`, `The first`/`The second`, anywhere in the text (387-394). |
| `markdown_deko` (396-412) | any | note | bold, list items, headings | (a) 2+ adjacent list items with a bold lead: several lines. (b) Emoji in the first 4 characters of a line, or anywhere in a heading: one line, needs heading type. (c) Arrows: one line. (d) 3+ bold spans in a prose paragraph: one line, needs bold. Only (a) needs the note. |
| `dramatisches_fragment` (414-421) | any | note | prose | A paragraph of one line with 1-4 words that ends `. ! ? …`, and that is not the first block. One line is enough except for the test "not the first". |
| `artefakte` (423-427, 27-33) | any | line | none | Invisible characters and citation or tracking marks, in the raw text. The invisible set includes U+200D, which emoji sequences use, and the soft hyphen. |

"Any" means that the code has no language branch and no word list for the check. It can still depend on punctuation or capitals.

### humanizer-de heading 13, klartext headings 22 and 23

| Heading | Languages | Scope | Bold or line type | Limits |
|---|---|---|---|---|
| humanizer-de 13, too much bold (`references/patterns.md:506-518`) | de | note | bold | `scripts/german_pattern_lint.py:246-247, 676-693`: 5 or more `**…**` spans in the whole document. `__…__` does not count. The catalogue also names several bold words in one paragraph, with no number (lines 511-514). |
| klartext 22, bold overuse (`SKILL.md:392-401`) | de | not fixed by the source; line is possible | bold | Prose only, no code and no number. The design must set the limit and so the scope. |
| klartext 23, lists with bold lead words (`SKILL.md:403-413`) | de | line if each such item is reported; note if a whole list must match | bold and list item | No number. The text describes lists where each item starts with a bold heading and a colon. The example has 3 items. |

## Not determined

- Whether the Diction tarball of Debian equals the file on `moria.de`.
- The limits of klartext 22 and 23: the source gives none.
- Exact word lists for humanizer-de: the catalogue is prose.
- I did not load any source with its own loader, so no count is checked against it.
