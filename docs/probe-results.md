# Probe results

## T3, part 1: trial engine outside Thymer (2026-12-22)

**Setup:** Node 26.15.1, one core of an AMD Ryzen 9 9950X3D. LanguageTool rules at commit `d094dda29d76a4e557c3f9c36bbcc9704eaedea0`. The code of this first trial was not kept. Its successor is in `docs/trial/` of commit c54204f.

**Text:** 500 lines of Wikipedia articles per language, up to two sentences per line, about 110,000 characters. A second text used 500 wrong example sentences of LanguageTool.

**Phrase rules:** 6,000 simulated phrases of one to three words, taken from the same articles. They match far more often than real style rules would.

### Conversion of LanguageTool rules

| File | Converted | Wrong examples found | Same place and same fix | Correct examples with a false finding |
| --- | --- | --- | --- | --- |
| German grammar | 2,372 of 4,718 | 96.6% | 92.8% | 3.1% |
| German style | 365 of 512 | 95.9% | 85.6% | 7.4% |
| English grammar | 1,740 of 5,572 | 92.4% | 91.0% | 6.4% |
| English style | 280 of 535 | 95.5% | 94.3% | 2.1% |

Most rules that did not convert need word-class data. The converted rules include some that LanguageTool has off by default. All four files together take 1.2 MB as JSON.

### Speed and memory

| Measure | German, phrases only | German, with LanguageTool rules | English, phrases only | English, with LanguageTool rules |
| --- | --- | --- | --- | --- |
| Rules | 6,000 | 8,737 | 6,000 | 8,020 |
| Read rules (ms) | 2.6 | 5.6 | 2.7 | 5.8 |
| Build index (ms) | 12.7 | 19.6 | 12.8 | 25.2 |
| First check of 500 lines (ms) | 53 | 493 | 67 | 400 |
| Second check, warm (ms) | 23 | 228 | 36 | 233 |
| Longest line in the first check (ms) | 7.6 | 26.1 | 11.8 | 29.0 |
| One edited line, median (ms) | 0.04 | 0.46 | 0.06 | 0.38 |
| Memory (MB) | 8.0 | 17.9 | 7.9 | 13.4 |

### Language detection

Method: count about 80 common short words per language. Text: LanguageTool's example sentences, joined in groups.

| Sentences | German right | German undecided | German wrong | English right | English undecided | English wrong |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 92.0% | 7.2% | 0.8% | 94.6% | 5.4% | 0.0% |
| 3 | 97.1% | 2.3% | 0.6% | 99.2% | 0.8% | 0.0% |
| 5 | 98.0% | 1.2% | 0.8% | 99.8% | 0.2% | 0.0% |

### Not measured

- Any value inside Thymer, on a slow computer, or with `thymer-languagetool` active.
- The real phrase lists, and rules written as code.
- Detection of languages other than English and German.

## Reuse of the released code of thymer-languagetool 0.2.0 (2026-12-22)

Run in Node with the test stand-ins of that plugin. Nothing ran inside Thymer.

| Case | Result |
| --- | --- |
| `text.js` with a small local engine | One segment and text after a link: underline and fix. Across segments and in the title: finding without a fix |
| Install as a Git dependency at `v0.2.0` | Imports run. The type check needs `maxNodeModuleJsDepth: 1` |
| `marks.js` with an own highlight list | The highlight is `prose-issue`. `lt-issue` stays unchanged, also after the stop |
| `card.js` with an own class and position | Class `prose-card`. Below the word without LT, above it with LT, and below it near the top edge. The card stays open after a redraw |

## Prototype for revision 5 (2026-12-22)

Code and commands: `docs/trial/`. Browser: Chromium 159 without a window. Nothing ran inside Thymer.

### Can one small rule format hold the LanguageTool rules?

Yes. It holds 4,744 of the 4,757 converted rules. The other 13 are: 5 with a mark inside a line expression, 3 with an exception to an exception, and 5 with an expression that JavaScript cannot read in Unicode mode.

| File | In the format | Wrong examples found | Same place and same fix | Correct examples with a false finding | Pass all own examples | Of these, on by default in LanguageTool |
| --- | --- | --- | --- | --- | --- | --- |
| German grammar | 2,364 of 2,372 | 96.1% | 94.5% | 1.4% | 2,218 | 2,181 |
| German style | 365 of 365 | 98.4% | 91.4% | 2.0% | 328 | 310 |
| English grammar | 1,735 of 1,740 | 96.3% | 94.9% | 3.4% | 1,649 | 1,640 |
| English style | 280 of 280 | 98.8% | 96.7% | 0.5% | 271 | 163 |
| Sum | 4,744 of 4,757 | | | | 4,466 | 4,294 |

"Same place and same fix" now compares capital letters too. The first trial did not. The passing rules take 1.36 MB as JSON.

### Which LanguageTool behaviour matters?

`research-2026-12-22.md` lists how LanguageTool reads a pattern. Each behaviour was measured alone. The number is the count of rules that pass all own examples, from 4,369 without any of them.

| Behaviour | Rules | Used |
| --- | --- | --- |
| English contractions are two words: do + n't, it + 's | 4,445 | Yes, for English only. German lost 3 rules |
| `after` also tests the word that would fit the next position | 4,386, and about half the false findings | Yes |
| `\b` and `\w` know letters such as "ä" | 4,370 | Yes. Words such as "über" need it |
| A curly apostrophe counts as a straight one | 4,369 | Yes. The examples hold only straight ones |
| An optional position is skipped if possible | 4,365 | No |

`\p{L}` in the line expressions made the first German line take 320 ms. A fixed range of Latin letters gives the same results in 26 ms.

### Speed of the new engine

500 lines, only LanguageTool rules, one processor core, fresh process, three runs:

| Measure | German | English |
| --- | --- | --- |
| Rules | 2,729 | 2,015 |
| Build the index (ms) | 11 to 14 | 13 to 14 |
| First check (ms) | 302 to 328 | 166 to 205 |
| One line, median (ms) | 0.28 | 0.10 |
| Longest line (ms) | 26 to 31 | 19 to 20 |
| First check with the first trial's engine (ms) | 373 | 187 to 202 |

### Can a bundled expression hang?

`stress.mjs` ran each of the 764 expressions against texts of 5,000 characters, made from the characters of the expression. None needed 100 ms. Two controls, such as `(a+)+$`, hung and were stopped. The run took 5 seconds.

### Worker, open card, two cards

`drive.mjs` ran 23 checks. All passed.

| Question | Answer |
| --- | --- |
| Does a worker from a Blob URL answer? | Yes, in a page from a local file |
| Does a card stay open during a check? | Yes, if the checker keeps the old finding object. In a control run without this, the card closed |
| Does a hanging expression stop the checks? | No. After the time limit, the expression is off. The other findings, also those of a second own expression, are back |
| Two crashes without an answer in between? | Checking stops with an error. "Check this note" starts it again |
| Can two cards on one word cover each other? | No, at the middle, top and bottom of a window of 800, 420 and 260 pixels. Without 120 pixels of room, our card stays closed |
| Does a click in our card work beside LT's card? | Yes. LT's card closes when the pointer reaches ours |

## Prototype for revision 6 (2026-12-22)

Code and commands: `docs/trial/`. These numbers replace the ones for revision 5. Browser: Chromium without a window. Nothing ran inside Thymer.

### LanguageTool rules

| File | In the format | Wrong examples found | Same place and same fix | Correct examples with a false finding | Pass all own examples | Of these, on by default in LanguageTool |
| --- | --- | --- | --- | --- | --- | --- |
| German grammar | 2,364 of 2,372 | 97.2% | 95.9% | 0.5% | 2,258 | 2,189 |
| German style | 365 of 365 | 98.9% | 95.3% | 2.0% | 342 | 289 |
| English grammar | 1,735 of 1,740 | 96.4% | 95.5% | 0.6% | 1,668 | 1,637 |
| English style | 280 of 280 | 98.8% | 96.7% | 0.0% | 272 | 145 |
| Sum | 4,744 of 4,757 | | | | 4,540 | 4,260 |

The passing rules take 1,451,893 bytes as JSON. The number "on by default" fell, because the converter now counts `picky` rules as off.

**Capital letters:** a replacement copies the form of the matched text. The table shows how many rules failed an example, with and without this. It was measured before the German exception existed:

| Replacement | German grammar | German style | English grammar | English style |
| --- | --- | --- | --- | --- |
| Written as in the rule | 201 | 48 | 176 | 40 |
| Copies the form | 163 | 25 | 71 | 8 |

In German, a replacement now copies the capital letter only at the start of a sentence, or if the whole text is in capitals. Copying it everywhere turned adjectives into nouns.

### Speed

500 lines, only LanguageTool rules, one processor core, fresh process, several runs:

| Measure | German | English |
| --- | --- | --- |
| Rules | 2,600 | 1,940 |
| Build the index (ms) | 2 to 5 | 2 to 5 |
| First check (ms) | 114 to 161 | 43 to 55 |
| One line, median (ms) | 0.21 to 0.30 | 0.08 to 0.10 |
| Longest line (ms) | 1.6 to 3.9 | 1.1 to 1.8 |

### Slow rules

`stress.mjs` runs each expression alone and each complete rule through the engine, on lines of 5,000 characters. The first run found about 40 rules that needed 0.1 to over 2 seconds. The cause was the engine: it tested the exceptions again for each match, and repeated failed attempts in gaps without a limit. After the change, none of 792 expressions and 4,429 word rules needed 100 ms. Both controls, which must be slow, were caught. The run takes about 8 seconds.

### Lines that hang, cards, fixes

`cases.mjs` passed. `drive.mjs` ran 33 checks, and all passed.

| Question | Answer |
| --- | --- |
| Does a line that always hangs stop the checks? | No. The line is skipped, and the other lines keep their findings. With a time limit of 1,000 ms this took 2,017 ms once, and 25 ms at the next check |
| Does a hanging expression of the user stop the checks? | No. It is off after 1,021 ms, with the same limit |
| What if the worker itself is broken? | An empty request gets no answer either, and checking stops |
| Can two cards cover each other if the underlines are nested, or if LT's finding arrives late? | No. Ours closes and opens again on the other side. It keeps its side after a check |
| Does deleting a word leave correct text? | "Actually this works." becomes "This works." Before a comma there is no fix |

### Note language

Text: LanguageTool's examples, joined in groups, and Wikipedia text in six other languages. Each cell shows "right, wrong". For the six other languages, each answer is wrong, so there is one number.

| Text | Sentences | Majority | At least 2, twice as many | At least 5, twice as many | Majority and 15% of all words |
| --- | --- | --- | --- | --- | --- |
| German | 1 | 92.0%, 0.8% | 72.8%, 0.1% | 8.8%, 0.0% | 90.0%, 0.8% |
| German | 2 | 95.8%, 0.9% | 93.1%, 0.6% | 53.5%, 0.0% | 93.3%, 0.9% |
| German | 3 | 97.1%, 0.6% | 95.4%, 0.2% | 81.1%, 0.0% | 94.5%, 0.6% |
| German | 20 | 100.0%, 0.0% | 100.0%, 0.0% | 99.0%, 0.0% | 98.6%, 0.0% |
| English | 1 | 94.6%, 0.0% | 80.5%, 0.0% | 21.2%, 0.0% | 91.5%, 0.0% |
| English | 2 | 98.6%, 0.0% | 95.9%, 0.0% | 67.9%, 0.0% | 96.0%, 0.0% |
| English | 3 | 99.2%, 0.0% | 98.4%, 0.0% | 90.4%, 0.0% | 97.0%, 0.0% |
| English | 20 | 100.0%, 0.0% | 100.0%, 0.0% | 100.0%, 0.0% | 100.0%, 0.0% |
| French | 1 | 35.6% | 10.2% | 0.0% | 5.5% |
| French | 20 | 91.3% | 73.9% | 65.2% | 0.0% |
| Spanish | 1 | 39.1% | 10.8% | 0.4% | 0.5% |
| Spanish | 20 | 94.6% | 75.7% | 70.3% | 0.0% |
| Dutch | 1 | 37.8% | 8.3% | 0.0% | 5.4% |
| Dutch | 20 | 100.0% | 55.6% | 50.0% | 0.0% |
| Italian | 1 | 42.2% | 14.2% | 0.7% | 2.1% |
| Italian | 20 | 100.0% | 85.7% | 71.4% | 0.0% |
| Portuguese | 1 | 58.4% | 25.3% | 2.6% | 5.4% |
| Portuguese | 20 | 100.0% | 94.7% | 94.7% | 0.0% |
| Swedish | 1 | 49.1% | 16.6% | 0.2% | 5.6% |
| Swedish | 20 | 87.5% | 58.3% | 58.3% | 0.0% |

The design uses the last column.

### Key for the live tests

LT 0.2.0 sent its request with the key "placeholder", and sent none with an empty key. The test ran in Node with a local answer. So the live tests need no real key if the runner answers the requests itself.

## Prototype for revision 7 (2026-12-22)

Code and commands: `docs/trial/`. Nothing ran inside Thymer. Each new case failed before the change.

| Question | Answer |
| --- | --- |
| Do exceptions work in a `line` rule? | Yes, as a list of expressions. A match that overlaps a hit gives no finding |
| Can a rule match inside `<seg/>`? | Not any more. Before, "see <" and "seg" matched there, also in own expressions |
| Do own expressions know German letters? | Yes. `\büber\b` finds "über", and `\w+heit` finds "Schönheit" |
| Which of two equal findings wins? | The first rule. Before, it depended on the position of the index word |
| Does a short English heading decide the language of a German note? | No. The checker keeps a decision only from 80 characters on |
| What if two expressions of the user hang? | Both go off after one time limit each. The checker blames no line, and the client reports each expression once |
| How many lines does a check send after one edit? | 1 of 40. New settings send all 40, and both open cards stay open |
| Can a revert lose its list? | No. If the note closes during the revert, the other lines stay on the list. A closed note blocks no older list. A double-click reverts one list |

`cases.mjs` ran 48 cases and `drive.mjs` ran 34 checks. All passed. `run.sh` gave the same number of rules as for revision 6: 4,744 in the format, 4,540 that pass all own examples, 4,260 of them on by default, and 1,451,893 bytes. The first check of 500 lines took 128 ms in German and 48 ms in English. No rule needed 100 ms in the stress test, and it caught both controls.

## Prototype for revision 8 (2026-12-22)

Code and commands: `docs/trial/`. Nothing ran inside Thymer. Each new case failed before the change. For the panel and the card, a control run with the old forms failed three checks.

| Question | Answer |
| --- | --- |
| Does the panel get the styles of the page inside its shadow root? | No. It needs its own `<style>` element. Its styles do not reach the page either |
| Does a redraw keep the focus there? | Yes, if the code reads `activeElement` of the shadow root. `document.activeElement` is only the host |
| Can the panel start twice on one element? | Yes, if it uses the existing shadow root. A second `attachShadow` throws `NotSupportedError` |
| Can a deleted line block older revert lists? | Not any more. The writer asks whether the note is open. Before, a deleted line came back to the list after each click |
| Does the fix of an own expression work with a look at its neighbours? | Yes. `(?<=foo )bar` with the fix "baz" gives "baz". Before, it offered "bar" |
| Can a changed setting look like a broken worker? | Not any more. The checker tests after each answer whether the check is still current |
| Which finding does the card show if two have equal length? | The one with a fix, because it comes first |

`cases.mjs` ran 58 cases and `drive.mjs` ran 39 checks. All passed. After a line that hangs, the next check took 27 ms (26 ms in the run for revision 7). `run.sh` gave the same number of rules as before: 4,744 in the format, 4,540 that pass all own examples, 4,260 of them on by default, and 1,451,893 bytes. The first check of 500 lines took 134 ms in German and 46 ms in English. The stress test found no slow rule and caught both controls.

### Templates of `slopless` 0.2.42

| File | Templates | Phrases if expanded | Rules without expansion |
| --- | --- | --- | --- |
| `academic-formula-frames` | 17 | 3,610 | 93 |
| `cliche-templates` | 16 | 37,104 | 16 |
| `corporate-abstraction-patterns` | 20 | 11,774 | 36 |
| `narrative-cliches` | 49 | 417 | 60 |
| **Sum** | 102 | 52,905 | 205 (47 KB) |

`template.mjs` gives a pattern to values of a slot that differ in only one word. One word list per position for all values of equal length would need fewer rules, but it would also accept mixtures: "in terms of" and "as part of" would give "in part of". A test with 40 phrases per template, 4,080 in all, found each phrase.

### Many underlines

One redraw with `marks.js` of LT, a note of 500 lines in a test page in Chromium, median:

| Findings | Full speed | A quarter of the speed |
| --- | --- | --- |
| 25 | 0.2 ms | Not measured |
| 500 | 0.9 ms | 2.8 ms |
| 2,000 | 2.2 ms | 7.8 ms |
| 5,000 | 4.9 ms | 18.9 ms, longest 21.0 ms |

### Tools

- GNU tar 1.35 refuses a `.zip` file.
- In Node, a test with its own limit of 60 seconds ran 4 seconds under `--test-timeout=2000` and passed.

## Prototype for revision 9 (2026-12-22)

Code and commands: `docs/trial/`. Nothing ran inside Thymer. Before the change, 14 of the 20 new cases and one of the two new browser checks failed. The other seven describe behaviour that must stay.

| Question | Answer |
| --- | --- |
| Do the styles of the panel stay after a redraw? | Yes, if the redraw changes only an inner `<div>`. Before, the first redraw removed the `<style>` element |
| Is the note visible again if Thymer uses the same element for it? | Yes, because the shadow root is on a `<div>` of our own |
| When is a deletion safe? | If a word follows directly, or if a word stands before and no comma, semicolon or colon follows. Before, the prototype wrote "It works,." |
| How often can "a" or "an" become wrong? | The first letter changes between vowel and consonant in 128 of 313 entries of `retext-simplify`. The engine now leaves out the replacement if "a" or "an" stands before the word and does not fit |
| Can a worker that fails at its start loop? | Not any more. Before, it started 200 times in 0.6 seconds without a request. Now it starts only for a request |
| What does a note full of lines that hang cost? | About 20 seconds per check. The search stops after three lines |
| Does the writer see text that the editor replaced after a write? | Yes, at the second reading 500 ms later. It counts the change as unknown |

`cases.mjs` ran 78 cases and `drive.mjs` ran 41 checks. All passed.

`run.sh` gave 4,744 rules in the format, 4,539 that pass all own examples, 4,260 of them on by default, and 1,406,814 bytes. For revision 8, 4,540 passed. The difference is the English style rule `PROFANITY_XML` for one word: LanguageTool's own replacement gives "a African American", and the new check for "a" and "an" leaves it out. The bundle is smaller, because it holds the short form of `\b` and `\w`.

**Speed.** Another program used 29 of the 32 processor threads during this run. The first check of 500 lines took 175 ms in German and 67 ms in English. So these two numbers do not count. A second test ran the old and the new engine in turn, nine times each, with 2,364 German grammar rules on 500 lines. The old engine took at least 101 ms and the new one 100 ms, with the same 12 findings.

**Stress test.** It caught both controls. Two forms of the rule `ANFUEHRUNG_VERSCHACHTELT` needed 134 and 130 ms, above the limit of 100 ms. The old and the new engine take the same time for them, and earlier runs without the other program found no slow rule. So the load is the likely cause. A line of 5,000 opening quotation marks without spaces takes 0.4 seconds with this rule. The stress test does not contain this line. It is far below the time limit of 5 seconds.

## GNU Diction against the other sources

Measured on 2026-12-22 with the 660 active entries of the English list of Diction 1.11. Each entry stood in a neutral sentence, and the other rule sets checked it. proselint and the textlint versions of `write-good`, `rousseau`, `stop-words`, `terminology` and `slopless` ran as programs. The other word lists were matched as text. The code was not kept.

| Rule sets | Whole entry flagged | Only its base form flagged | Only part flagged | Not flagged |
| --- | --- | --- | --- | --- |
| Named linters | 145 (22%) | 29 | 77 | 409 |
| Plus `retext-simplify`, `hedges`, `fillers`, plainlanguage.gov, and Vale Microsoft, Google and Joblint | 187 (28%) | 39 | 115 | 319 |
| Plus Vale Red Hat, Elastic, Openly and PlainLanguage | 202 (31%) | 42 | 118 | 298 (45%) |

"Base form" means that Diction lists an inflected word and the other source flags only its base word. proselint ran without its check that names GNU Diction as its source. Generic patterns of the Vale packages were left out, so their numbers are a lower bound.

## Empty section in the source

The rule `no-empty-section` 1.1.0 ran in textlint on 2026-12-22, during review round 2.

| Headings | The rule reports |
| --- | --- |
| `# A`, `## B`, `# C`, text | A |
| `## A`, `# B`, text | Nothing |

## After the Deadline: which GPL version (ttl-zjn.4, checked 2026-12-22)

The owner decided not to ask the LanguageTool project, and to check the project's own site. Nothing was posted.

- https://open.afterthedeadline.com/ says "GNU General Public License" and links the text of version 2.
- https://open.afterthedeadline.com/download/download-source-code/ says: "After the Deadline Server is released under the GNU General Public License v.2."
- `LICENSE.txt` at https://openatd.svn.wordpress.org/atd-server/ (revision 450) is the text of version 2.
- No "or later" grant was found in the pages of the site, `README.txt`, `CREDITS.txt`, `CREDITS.rules.txt`, `lib/engine.sl`, `lib/neural.sl`, `utils/rules/rules.sl`, `service/src/site.sl` and two rule files. The rest of the source tree was not read.

## Live-test runner (ttl-zjn.1, 2026-12-22, Thymer 1.0.20)

- Desktop: `npm run test:live` passes without a manual step. A run that was killed after it created a note was cleaned up by the next run.
- Web: passes since ttl-zjn.45. See [Web client](#web-client-ttl-zjn45-2026-12-22).
- Left in the workspace: the empty plugin "Prose helper" with hot reload, and about 23 trashed notes named "Prose scratch".

## Trials T1, T6 and the large bundle (ttl-zjn.2, 2026-12-22, Thymer 1.0.20)

Command: `npm run test:live -- test/live/start.live.js`

| Trial | Desktop | Web |
| --- | --- | --- |
| T1: worker from a Blob URL in plugin code | Passes. It starts, answers with an umlaut, and sends nothing after `terminate()` | Passes (ttl-zjn.45) |
| T6: `lt-issue` exists only while LT runs | Passes. The name goes when LT stops and comes back when LT starts. LT has the same configuration, code and CSS afterwards, also after a restart of the app | Passes (ttl-zjn.45) |
| Bundle of 5,240,811 bytes (limit 5,242,880) with umlauts | Passes. The saved code equals the sent code, and the running plugin has the same text | Passes (ttl-zjn.45) |
| `createGlobalPlugin`, `savePlugin`, `saveCSS` | Work as the SDK types say, with the two exceptions below | Passes (ttl-zjn.45) |

Control for T6: while LT was stopped, the check that expects LT failed with `AssertionError: lt-issue should exist, false !== true`.

A separate run saved a bundle of 5,240,821 bytes and started the app again. The code was unchanged and ran. This does not show that the bundle reached the server or a second device. No bundle above the limit was tried.

**What the SDK types do not say**

- An object from `createGlobalPlugin` or `getPluginByGuid` keeps the old configuration after `savePlugin`. Its `saveCSS` then puts the old configuration back in the open page, so the plugin loses its name there. Get a new object with `getPluginByGuid` before `saveCSS`.
- `getAllGlobalPlugins` leaves out a trashed plugin. `getPluginByGuid` finds it, and `untrashPlugin` brings back its configuration, code and CSS, but only until the app restarts. After a restart, `getPluginByGuid` gives null.

**What follows for the runner**

- If the app ends while LT is stopped, the runner cannot start LT again. So the page itself starts LT 30 seconds after a stop, also without the runner. This was tried with a test plugin and a killed runner, not with LT.
- The runner uses a trashed "Prose (test)" again until the app restarts. After a restart it creates a new one.
- The runner empties "Prose (test)" before it goes to the trash.

Left in the trash of the workspace: a few plugins named "Prose (test)" and three named "Prose (probe)". None holds a large bundle.

## Web client (ttl-zjn.45, 2026-12-22)

**All eight live tests pass in the web client**, in one run of `PROSE_WEB=1 npm run test:live`, with Thorium on the hidden screen and Thymer signed in. The sections below that say "the web is not tested" describe the time before this run. No test showed a defect of the plugin.

Four defects of the tests and the runner stopped the web before:

| Defect | Change |
| --- | --- |
| The runner took the address of Thymer only from a restored tab, and the session had none | It takes the address from the desktop app |
| The second client was a tab that hid the first one. The first page was `hidden` and drew no frame, so no underline came | Focus emulation of the debugger keeps the tab behind drawn. Both pages were then `visible` and drew frames |
| The scroll helper of `two-plugins.live.js` failed in a short note, where nothing scrolls | It stops at the page |
| The size helper of `two-plugins.live.js` waited for a second change of the size. Thorium has no zoom here, so the first size was right | It changes the size again only if it is wrong |

| Measured in the web client | Result |
| --- | --- |
| T1, T6, bundle of 5,240,811 bytes | Pass. Control for T6: `AssertionError: lt-issue should exist` |
| T4a, T4b, T5, CUJ 1 to 4 | Pass |
| Last finding of LT alone, and beside Prose, start settings | 734 and 739 ms |
| Last finding of Prose beside LT, 550 and 1,565 findings | 379 and 441 ms |
| Longest block during "Check this note" at a quarter of the speed, 550 and 1,565 findings, median | 19 and 36 ms |

The session of the owner had 1 tab at each of the 10 starts of Thorium, and none showed Thymer. So the runs left no tab behind.

**Not proven:**

- Why a page stopped answering when the second client was a window of its own. It happened in 1 of 1 run of `quiet.live.js`. The main thread waited and the compositor thread used a full processor. The runner no longer opens such a window.
- The tab of the runner beside a Thymer tab of the owner. Only a Node test covers it.
- Why two files failed on the desktop, once each, in runs before the last one. `two-plugins.live.js` waited in vain for the card of LT, and passed in the 3 runs after that. Its cause stays unknown. Since ttl-zjn.54, a stop there says what the page did since the last movement of the mouse. `quiet.live.js` waited in vain for the plugins after a reload, and passed in the 3 runs after that. All eight files pass on the desktop in the last run.


Chrome's code refuses a debugger port on the default profile, and Thorium 159.0.8154.74 contains the text of that message. So the port was tried with an empty home directory, without a window and without a network, away from the owner's browser:

| Profile | `http://127.0.0.1:9222/json/version` |
| --- | --- |
| Default, no `--user-data-dir` | Answers, 200 |
| Default, named with `--user-data-dir` | Answers, 200 |
| Another directory (control) | Answers, 200 |

This Thorium accepts the port on its default profile.

## T2: sources and licences (ttl-zjn.3, 2026-12-22)

`rules/sources.json` names 36 entries and 153 files. `node rules/fetch.js` downloads them into `rules/cache/`, which Git ignores. The licence column comes from a read of the licence file, or of the file header, at the fixed version. This is not legal advice.

| Entry | Licence | Copyright lines | Where it was read | Result |
| --- | --- | --- | --- | --- |
| `write-good` (with 6 word lists) | MIT | Brian Ford 2014-2019; Matt Blair 2014 (`adverb-where`, `too-wordy`), 2021 (`no-cliches`); Paul J. Miller 2015 (`e-prime`) | `LICENSE` in each archive | `weasel-words` and `passive-voice` have no licence file and no copyright line. Only `package.json` says MIT. Decision list |
| `weasel-words-german` | MIT | Timotheus Kampik 2016 | `LICENSE` in the archive | OK. The npm year is 2016, the research file says 2017 |
| `max-comma`, `no-empty-section`, `no-unmatched-pair` | MIT | azu 2016, 2016, 2018 | `LICENSE` in each archive | OK |
| `retext-simplify` | MIT | Titus Wormer 2016 | `license` in the archive | OK |
| `writing-style` | MIT | Per Larsen 2012-2015 | `LICENSE.md` | OK |
| `alex` (`retext-equality`, `cuss`) | MIT | Titus Wormer 2015, 2015, 2016 | `license` of each | The readme of `cuss` names outside sources of the English list. Decision list |
| `hedges`, `fillers` | MIT | Titus Wormer 2014 | `license` in each archive | OK |
| `plainlanguage` | US public domain, CC0-1.0 | None required | `LICENSE.md` | OK |
| `diction-en`, `diction-de` | GPL-3.0-or-later | Michael Haardt 1997-2017 | `COPYING` and `diction.c` | OK. The list files have no header |
| `terminology`, `stop-words` | MIT | Artem Sapegin 2019, 2018 | `License.md` in each archive | OK. `NOTICE.md` names the sources of the word list |
| `rousseau`, `rousseau-notice` | MIT (textlint rule), Apache-2.0 (`rousseau`) | azu 2016; FriendCode Inc. 2014 | `LICENSE` in each archive | OK |
| `proselint`, `proselint-notice` | BSD-3-Clause | Jordan Suchow, Michael Pacer, Lara A. Ross 2014-2015 | `LICENSE.md` | OK. After the Deadline list: see the section above |
| `vale-microsoft`, `vale-google` | MIT | Joseph Kato 2018-2019 | `LICENSE` in the ZIP file | OK |
| `vale-redhat` | MIT | Rolfe Dlugy-Hegwer 2021 | `LICENSE` of the repository. The ZIP files hold none | OK |
| `vale-elastic` | Apache-2.0 | Elasticsearch B.V. 2025 | `LICENSE`, `NOTICE.txt` of the repository. The ZIP file holds none | OK |
| `vale-joblint` | MIT | errata.ai 2019; Rowan Manning 2015 | `LICENSE` of both repositories. The ZIP file holds none | OK. The origin repository has no fixed commit in the research file. Decision list |
| `vale-openly` | MIT | TestTheDocs - Incubator 2019 | `LICENSE` of the repository. The ZIP file holds none | OK |
| `vale-plainlanguage` (with `Std`) | MIT | errata.ai 2020; Joseph Kato 2026 | `LICENSE` and `NOTICE` in both ZIP files | OK |
| `text-cli` | MIT | KLIXPERT 2026 | `LICENSE` | OK |
| `remove-slop-skill-de`, `-en` | MIT with credit lines | Christopher Thanisch 2026; awnist | `LICENSE` | OK |
| `humanizer-de` | MIT (scripts), CC BY-SA 4.0 (catalogue) | Martin Moeller 2026; Siqi Chen 2025 | `LICENSE`, `NOTICE` | OK as the owner decided: GPL version 3 only for the bundle |
| `klartext` | MIT | Severin Schweiger 2026 | `LICENSE` | OK |
| `slopless` | MIT; CC BY 4.0 and WordNet licence (scene words) | websmasher 2026; Open English WordNet 2025; Princeton University 2011 | `LICENSE`, `WORDNET-LICENSE` | OK |
| `languagetool-de`, `languagetool-en`, `languagetool-notice` | LGPL-2.1-or-later | In `rules/sources.json`, from the header of each file; Daniel Naber 2009 (German double words) | `COPYING.txt` and the four headers | OK. `en/grammar.xml` names After the Deadline: see the section above |
| `thymer-languagetool` | MIT | davdittrich 2026 | `LICENSE` at `38e48033` (tag `v0.2.0`) | OK |

**Must the notices be in the bundle?** Yes. An installed plugin is a copy that holds only the bundle. MIT demands the notice "in all copies or substantial portions of the Software". BSD-3-Clause demands it for binary forms, "in the documentation and/or other materials provided with the distribution". GPL, LGPL and Apache-2.0 demand that each recipient gets the licence. So the text of `NOTICE.md`, with the licence texts, goes into `dist/plugin.js`. The size of that text was not measured. The bundle ticket counts it against the limit of 5 MiB.

**Format of `rules/sources.json`, beyond the design:**

- An entry for a notice only also has `files`, so the compiler has the licence text.
- A notice has the key `archive` if the entry has several archives.
- `count` holds the first values of the design. The reader tickets correct them. For `vale-redhat`, the 1,524 do not include the AsciiDoc files.

**Not downloaded**, because no reader of the design takes data from them: `segment.srx`, the eight YAML files of `retext-equality` (the reader takes `lib/en.js`), `retext-profanities` and `textlint-rule-write-good` (wrappers).

**Verification.** Of the 153 files, 136 have a checksum in `research-sources-counts.md`. All 136 match. The other 17 are licence files, recorded with `--record`.

```
== run 1, empty cache
153 files checked, 153 downloaded
== run 2, full cache
153 files checked, 0 downloaded
== one changed checksum
checksum differs for .../rules/cache/registry.npmjs.org/write-good/-/write-good-1.0.8.tgz: expected 054db3db..., got f54db3db...
exit 1
```

## First findings in the panel (ttl-zjn.5, 2026-12-22)

An open note with "in order to" shows one finding in the panel of the desktop app. The same note without the phrase shows none. The web half is not tested: Thorium ran without the debugger port (ttl-zjn.45).

```
$ npm run test:live -- test/live/panel.live.js
NOT TESTED web: Thorium runs without debugger port 9222
panel without LT: English: 1 finding | Wordy phrases (1) | Wordy phrases: consider another word for "in order to". (136014 bytes)
control: English: 0 findings
pass desktop .../test/live/panel.live.js
```

- **LT.** The runner stops LT for the first half of the test, and starts it again before the control. The workspace itself has LT, so a Thymer where LT was never installed is not tested live. `test/plugin.test.js` runs the bundle with no trace of LT.
- **Network (G3) and writes (G5).** `test/plugin.test.js` runs the real bundle and the real worker code. Each network function throws there, and so does each SDK member that is not an allowed read. It finds the same as without these limits. The live test also compares the lines of the note before and after the check.
- **Size.** `dist/plugin.js`, `plugin.css` and `plugin.json` have 136,014 of 5,242,880 bytes. `NOTICE.md` takes 7,438 of them.
- **Rules.** `write-good` has 1,191 entries. They give 1,168 rules, of which 233 are on (group "Wordy phrases").
- **After the run.** "Prose (test)" is empty and in the trash. LT runs. The runner closed the app.
- **Found.** After a new note, `getRecord` can give null again for a moment, even if it gave the note before. The plugin then shows "Thymer did not give the note." and does not try again before the note opens again. ttl-zjn.6 owns the recovery.
- **Not run.** `npm run dev` loads the plugin into the notes that are open, so it was not started here.

The line "a request of LT was not answered (Error)" can stand in the output. LT cancels its own request when a note changes or closes. The runner never forwards such a request.

## Checks that continue after edits, hangs and crashes (ttl-zjn.6, 2026-12-22)

The panel of the desktop app follows the edits of an open scratch note, and it works again after a second start of the plugin. The web half is not tested: Thorium ran without the debugger port (ttl-zjn.45).

```
$ node premise.mjs        (before the change: one of two lines was edited)
request: l1,l2
request: l1,l2

$ npm run test:live -- test/live/panel.live.js
NOT TESTED web: Thorium runs without debugger port 9222
panel without LT: English: 1 finding | Wordy phrases (1) | Wordy phrases: consider another word for "in order to". (148449 bytes)
edits of the open note: finding gone, finding back
"Go to line": Thymer found the line
second start: {"open":true,"commands":3,"hosts":1,"same":true,"styles":1}
control: English: 0 findings
pass desktop .../test/live/panel.live.js
```

- **A panel stays open across a second start.** Thymer keeps our open panel when the plugin starts again, but does not call the function of `registerCustomPanelType` for it. Without a change, it stayed empty, and the command opened a second one. The plugin now looks for its own open one at the start. Its `subId` is `<workspace ID>-<plugin ID>-<type>`.
- **An open panel also stays after a restart of the app,** even if its plugin is in the trash. Two failed runs left two empty panels. They were closed, and the live test now closes each panel of the plugin at its end.
- **The panel itself can have the focus.** Then no event names the note beside it. The panel now shows the first open note.
- **Compared with `docs/trial/check-lines.mjs`:** the same order of requests (batch, empty request, single lines, stop after three). One difference: an edit during a check does not stop the search for a line that hangs. The checker first ends the batch and then reads the note again. So a user who types without a pause cannot hide the line.
- **Only in Node:** a line that hangs, a broken worker, an edit from another device, the setting for checking, and a rule that fails. The live test does not open the command palette. It calls the function of "Open panel" and sees that the three commands were added.

## The language of a note (ttl-zjn.7, 2026-12-22)

In the desktop app, a German scratch note gets only German rules and an English one only English rules. The language that was chosen in the panel stays after the page loads again. The web half is not tested: Thorium ran without the debugger port (ttl-zjn.45).

```
$ ls src/language.js        (before the change)
ls: cannot access 'src/language.js': No such file or directory

$ npm run test:live -- test/live/panel.live.js
NOT TESTED web: Thorium runs without debugger port 9222
panel without LT: English: 1 finding | Wordy phrases (1) | Wordy phrases: consider another word for "in order to". (157219 bytes)
German note: German: 1 finding | Weak and vague words (1) | Weak and vague words: consider another word for "sehr". (the English note does not report "Sehr")
language "English" chosen, page loaded again: English: 1 finding | Wordy phrases (1) | Wordy phrases: consider another word for "in order to".
"Automatic": German again
stored settings as before: 0 entries
pass desktop .../test/live/panel.live.js
```

- **German rules in the live test.** They are off in the plugin (see the decision list). The test turns them on in its own copy.
- **The stored language.** The test reads the two settings of Prose first, and puts them back at the end. There were none before, and there are none now.
- **Loading the page again.** The test waits 10 seconds first, because Thymer drops a write when the page closes right after it. The panel, the helper plugin and "Prose (test)" came back without a person.
- **Rules.** `weasel-words-german` has 28 entries and gives 28 rules. "zu viele" and "zu wenige" give no finding.
- **`detect`** has the 88 German and 80 English words of the prototype. `test/language.test.js` has one own text of four sentences in each of the six other languages, and each is undecided. The measurement with Wikipedia was not repeated.
- **Only in Node:** an undecided note, a damaged setting, a browser that does not save, and the stored language for undecided notes. No neutral rule is built yet, so the Node test adds one.

## Safe replacements and one finding per problem (ttl-zjn.8, 2026-12-22)

The panel of the desktop app offers "to" for "in order to". The web half is not tested: Thorium ran without the debugger port (ttl-zjn.45).

The rules that are on by default, in Node, before and after the change:

| Text | Before | After |
| --- | --- | --- |
| "We utilize it in order to win." | Two times advice | `Use "use" instead of "utilize".` and `Use "to" instead of "in order to".` |
| "UTILIZE it" | Advice | `Use "USE" instead of "UTILIZE".` |
| "There is a very good reason." | Advice for "There is" | `Delete "There is".` and `Delete "very".` |
| "It works (literally)." | Nothing | Advice for "literally" |
| "Basically, we go.", "It works ()" | Nothing | Nothing. "Basically" is advice without a replacement and off. With a test rule that deletes it, the finding is advice too |

```
$ npm run test:live
NOT TESTED web: Thorium runs without debugger port 9222
panel without LT: English: 1 finding | Wordy phrases (1) | Use "to" instead of "in order to". (177549 bytes)
language "English" chosen, page loaded again: English: 1 finding | Wordy phrases (1) | Use "to" instead of "in order to".
stored settings as before: 0 entries
pass desktop .../test/live/panel.live.js
pass desktop .../test/live/scratch.live.js
pass desktop .../test/live/start.live.js
```

- **Rules.** 1,294 English and 28 German rules, 326 of them on. `retext-simplify` has 327 entries, and `rules/built/coverage.json` names a rule for each. 201 of its rules have a second source entry. "in order to" is one rule with the entries of `write-good` and `retext-simplify`. Only "and/or" has no replacement, because its text is a remark.
- **Deletions.** 22 rules delete first: the 21 entries with `omit: true`, and "aforementioned", whose replacement is the instruction "remove".
- **Size.** `dist/plugin.js`, `plugin.css` and `plugin.json` have 177,549 of 5,242,880 bytes.
- **Speed.** In Node, a line of 5,000 characters with 833 findings takes 10 ms, with the comparison of the overlaps.
- **Not covered by the design.** A word inside an address in plain text, such as "interface" in "src/interface.js", is a word for the engine and gets a replacement. Repaired in ttl-zjn.47.

## The first checks written as code (ttl-zjn.9, 2026-12-22)

A note in the desktop app shows one finding for each of the five problems. The web half is not tested: Thorium ran without the debugger port (ttl-zjn.45).

Before the change, the engine with all rules on gave no finding for "The cat was chased.", "We saw the the cat.", "A cat (black sat." and "Cats, dogs, birds, fish, cows, pigs.". It had no function for the whole note.

```
$ npm run test:live
NOT TESTED web: Thorium runs without debugger port 9222
the first code rules: any.empty-section Later | en.passive was chased | any.repeated-word the | any.unmatched-pair ( | any.comma-count We
stored settings as before: 0 entries
pass desktop .../test/live/panel.live.js
pass desktop .../test/live/scratch.live.js
pass desktop .../test/live/start.live.js
```

| Question | Result |
| --- | --- |
| Where does Thymer store the lines of a section? | Under the heading. A script made eight lines in a row: headings of size 1, 2 and 1, then five texts. At once, all had the note as their parent. After 200 ms, the second heading was under the first, and the five texts were under the third |
| In which order does `getLineItems(false)` give them? | One depth after the other, so the third heading came before the second. The screen kept the order of the note |

- **The order of the lines.** `read` in `plugin.js` puts them back into the order of the note. Without this, the empty section was only right in notes without nested headings, and the panel listed findings in the wrong order.
- **Many commas.** The plugin has this rule off, for the reason in the decision list, and the live test turns it on in its own copy.
- **Speed.** In Node, each code rule takes at most 13 ms for a line of 5,000 characters of repeated marks or words.
- **Size.** `dist/plugin.js`, `plugin.css` and `plugin.json` have 231,010 of 5,242,880 bytes. Most of the growth is the licence texts in `NOTICE.md`.
- **Only in Node:** a section that holds only an embedded note, because no script can create such a line. Also only there: no answer for the whole note, and the second case of the table for empty sections (`## A`, `# B`, text).
- **No finding:** an empty section whose heading holds only a link, because the finding needs a word to mark.

## T3 at stage 1: findings, size and speed (ttl-zjn.11, 2026-12-22)

Before the change, `rules/report.js` and `test/live/speed.live.js` did not exist. The web half is not tested: Thorium ran without the debugger port (ttl-zjn.45).

**Limits.** The size holds (G10). The speed holds with the start settings (G4). With all groups on, one part fails: the panel blocks the page for too long at a quarter of the processor speed. The noise limit is only proposed (G13).

### Findings

`node rules/report.js` ran on public texts. No collection was named, and no note of the owner was read.

| Text | Version | Licence |
| --- | --- | --- |
| en.wikipedia.org: Bicycle, Coffee, Project management, Sleep | Revisions 1391606886, 1392147729, 1389772573, 1391768194 | CC BY-SA 4.0 |
| de.wikipedia.org: Fahrrad, Kaffee, Projektmanagement, Schlaf | Revisions 272944453, 272651883, 267419653, 272417979 | CC BY-SA 4.0 |
| en.wikivoyage.org: Kyoto, Lisbon | Revisions 5463478, 5463699 | CC BY-SA 4.0 |
| de.wikivoyage.org: Lissabon, Wien | Revisions 1816935, 1807865 | CC BY-SA 4.0 |
| Project Gutenberg 205: Thoreau, "Walden", 300 paragraphs | Fetched 2026-12-22 | Public domain in the USA |
| Project Gutenberg 22367: Kafka, "Die Verwandlung" | Fetched 2026-12-22 | Public domain in the USA, and the author died in 1924 |

They were fetched as data into a temporary folder and deleted. A line is a paragraph. The marks of headings were removed.

| Measure | Start settings | All rules on |
| --- | --- | --- |
| Findings in 3,543 lines (1,572 English, 1,971 German) | 2,616, 73.8 per 100 lines | 8,449, 238.5 per 100 lines |
| English rules alone, in the English texts | 2,606, 166 per 100 lines, or 24 per 1,000 words | Not counted alone |

The rules above 2 findings per 100 lines of their language, with the start settings:

| Rule | Findings | Per 100 lines |
| --- | --- | --- |
| `en.passive` | 1,268 | 80.7 |
| `en.it-is` | 239 | 15.2 |
| `en.very` | 112 | 7.1 |
| `en.there-is` | 95 | 6.0 |
| `en.there-are` | 83 | 5.3 |
| `en.however` | 66 | 4.2 |
| `en.shall` | 34 | 2.2 |

159 other rules gave at most 1.7 each. Rules that gave nothing are not in the output. With all rules on, the groups with the most findings per 100 lines are word choice (102.2), weak words (46.4), wordy phrases (38.0) and passive voice (35.8). Length has 15.6, and each other group at most 0.3.

- **Deletions (ttl-zjn.48).** `en.it-is` offers a deletion in 235 of 239 findings, `en.there-is` in 94 of 95, `en.there-are` in 83 of 83, and `en.type` in 20 of 26. 168 of these 432 stand at the start of a sentence.
- **German.** No German rule is on, so only the neutral rules report in a German text. They gave 10 findings in all texts together.
- **Not measured:** `any.empty-section`. A `.txt` file has no headings.
- **Pairs.** 505 pairs for 326 rules. None is an example of a source, because `rules/built/examples.json` is empty. The doubtful ones stand on the decision list.

| Source | Rules | On | Only in this source |
| --- | --- | --- | --- |
| `write-good` | 1,170 | 203 | 969 |
| `retext-simplify` | 327 | 326 | 126 |
| `weasel-words-german` | 28 | 0 | 28 |
| `max-comma` | 1 | 0 | 1 |
| `no-empty-section` | 1 | 1 | 1 |
| `no-unmatched-pair` | 1 | 1 | 1 |

### Speed

`npm run test:live -- test/live/speed.live.js` in the desktop app. The note has 500 made-up lines with 43,059 characters. Each time is the median of 10 runs. It starts when the note opens, and ends when the plugin has written its last finding into the panel or, for LT, into its status label. The panel of Prose is open.

| Run | Start settings, 550 findings | All groups on, 1,565 findings |
| --- | --- | --- |
| A, LT alone: LT | 730 ms | 728 ms |
| B, both: LT | 730 ms | 728 ms |
| B, both: Prose, first and last finding | 322 and 331 ms | 323 and 340 ms |
| C, Prose alone, first and last finding | 315 and 327 ms | 315 and 337 ms |
| Longest task on the page while the note opens, in A, B and C | None over 50 ms | None over 50 ms |
| C: longest block during "Check this note", median and worst run | 7 and 11 ms | 21 and 29 ms |
| C: the same at a quarter of the processor speed | 30 and 53 ms | **87 and 139 ms, above the limit of 50 ms** |

300 ms of each time are the wait after the opening, in both plugins. The runner answers LT after 200 ms.

- **"Without LT"** means that LT was in the trash of the only workspace for these runs. The runner stopped and started it as in the T6 test, and compared its code and configuration before and after. They are the same. A Thymer where LT was never installed is not measured.
- **The block that is too long** is the layout of the list in the panel. In a trace with all groups on, one task had 91 ms of layout at a quarter of the speed. The tasks that handle an answer of the worker needed at most 28 ms, and once 56 ms, with 22 ms of garbage collection in it. ttl-zjn.15 limits a group to 100 findings.
- **The measurement of a block** is an upper bound, because the work of Thymer is in it. Control: 4 ms without work, and 60 ms with a task of 60 ms. The first version did not ask for the layout and showed 27 ms in place of 87 ms, because a window in the background seldom draws a frame.
- **Two earlier runs** gave the same results for A, B and C within 60 ms. In the first one, the page had tasks of up to 147 ms with all groups on, and 72 ms without any work of Prose. The cause was not found.

Batches, all groups on, without LT:

| First batch, later ones | First finding | Last finding | Longest block |
| --- | --- | --- | --- |
| **20, 200** (used now) | 315 ms | 336 ms | 22 ms |
| 5, 200 | 316 ms | 338 ms | 21 ms |
| 100, 200 | 319 ms | 335 ms | 21 ms |
| 20, 50 | 315 ms | 346 ms | 21 ms |
| 20, 500 | 314 ms | 333 ms | 21 ms |
| 500, 500 | 329 ms | 337 ms | 21 ms |

**Size.** `dist/plugin.js`, `plugin.css` and `plugin.json` have 231,133 of 5,242,880 bytes.

**Not measured:** a German note, a block in B at a quarter of the speed, and the first check after the start of the worker. Underlines did not exist yet (measured in ttl-zjn.12, below). The slower speed holds for the page, not for the worker.

## Underlines and a card beside LT, T5 (ttl-zjn.12, 2026-12-22, Thymer 1.0.20)

Before the change, `grep -c prose-issue dist/plugin.js` gave 0: no underline existed. T5 passed on the desktop, except that a finger opened no card (changed in ttl-zjn.50). The web half is not tested: Thorium ran without the debugger port (ttl-zjn.45).

Command: `npm run test:live -- test/live/two-plugins.live.js`. LT is the installed plugin. The runner answers its requests and reports each "mistaek". Two rules of the test make Prose report the same word, and "another mistaek here" around it. The test calculates each place from the boxes of the word and the cards. It took no screenshot.

| Case | LT's card | Our card |
| --- | --- | --- |
| Page of 833 x 555 pixels, word in the middle | Below | Above |
| The same, at the top (54 pixels above the word) | Below | Closed, no room |
| The same, at the bottom (33 pixels below the word) | Above | Closed, no room |
| Page of 560 x 419: middle, top, bottom | Below, below, above | Above, closed, closed |
| Page of 560 x 261: middle, top, bottom | Below, below, above | Closed in all three, no room |
| Another line gets a new finding of both plugins | Stays open | The same card stays open |
| Pointer on "another", LT marks only "mistaek" | Closed | Below |
| Then on "mistaek" | Opens below | Closes |
| Then one pixel further | Stays | Opens above |
| LT gets its answer after 4 seconds, our card is open | Closed until the pointer moves | Stays open below |
| Then one pixel further | Opens below | Closes |
| Then one pixel further | Stays | Opens above |
| A tap with a finger on the word, page of 560 x 419 | Closed | Open, since ttl-zjn.50 |

- **No card covered the other one or the word, or left the window.** Control: a card on the word makes the check fail.
- **Both underlines** stood on the same word with the same box. The browser gave the styles "underline dashed rgb(26, 115, 232)" and "underline wavy rgb(217, 48, 37)". An image of a made-up page in Chromium 159, outside Thymer, showed the dashes directly above the wave, and both were visible.
- **A finger.** LT's card code ignores it, so LT's card stays closed. A tap on the word opens our card since ttl-zjn.50. At the time of this test, no card opened. A tap on "Check this note" in the panel started a check. In a small window, Thymer puts the panel beside the page, until it is the active one.
- **Only in Node:** LT's card above the word and ours below it. This needs a card of LT that is higher than 128 pixels, and the one of the test has 108. `test/plugin.test.js` runs LT's real card code with a made-up height, and also the limit of 120 pixels.
- **Not covered:** a finding that wraps onto a second line. The cards keep away from the part under the pointer, and can cover the other part. LT's own card does the same.

**What the test found out about Thymer**

- The browser reports a scroll with its next frame, and LT's code then closes each card. A test must wait for that frame before it moves the pointer.
- A bar of Thymer covers the first lines after `scrollIntoView`.
- Thymer has a zoom, so a page has fewer pixels than the debugger sets.

**Speed with underlines.** `test/live/speed.live.js`, as in ttl-zjn.11:

| Run | Start settings, 550 findings | All groups on, 1,565 findings |
| --- | --- | --- |
| A, LT alone: LT | 728 ms | 728 ms |
| B, both: LT | 730 ms | 731 ms |
| B, both: Prose, first and last finding | 323 and 331 ms | 324 and 344 ms |
| C, Prose alone, first and last finding | 315 and 328 ms | 319 and 341 ms |
| Longest task on the page while the note opens | None over 50 ms | None over 50 ms |
| Longest block during "Check this note", median and worst run | 7 and 9 ms | 20 and 26 ms |
| The same at a quarter of the processor speed | 28 and 58 ms | **82 and 129 ms, above the limit of 50 ms** |

The underlines made no difference that this test can see. The value above the limit was there before them (87 ms), and the list in the panel causes it (ttl-zjn.15). "Check this note" keeps equal findings, so it draws few underlines again. The runs that open the note draw each underline.

**Size.** `dist/plugin.js`, `plugin.css` and `plugin.json` have 246,553 of 5,242,880 bytes.

## Fix one finding and revert it, T4a (ttl-zjn.13, 2026-12-22, Thymer 1.0.20)

Before the change, `grep -c setSegments dist/plugin.js` gave 0: nothing could write to a note. T4a, the buttons of T5, CUJ 1 and CUJ 4 pass on the desktop. The web is not tested: Thorium ran without the debugger port (ttl-zjn.45).

**Hidden screen.** From this ticket on, the runner starts the app with `gamescope --backend headless -W 1600 -H 1000`. No window of Thymer appeared on the screen of the owner (`xprop` counted 0, also with two windows open), and no process was left after a run. The page has 833 x 555 pixels, as before.

- **Speed numbers from here on can differ** from the earlier ones. The hidden screen gave the app 1 or 2 frames per second. So the runner starts the app with `--disable-frame-rate-limit`. The page then had between 59 and 9,788 frames per second.
- **Focus.** Without a call, the page has no focus there. The runner sets it with `Page.bringToFront`. The case in which the test types depends on it.

**The second client** is a second window of the desktop app, opened with the call that the app itself uses (`newWindow`). It needs no sign-in. Thymer reports its edits as those of another device (`isLocal` is false). Both windows run on one computer, so a slow network is not tested.

Command: `npm run test:live -- test/live/writer.live.js`. Before each click that writes, the test checks that each open note, each finding and each revert list belongs to its scratch note.

| Case | Result |
| --- | --- |
| Control: a click, no edit | The fix is there on both clients, and the revert restores the line |
| The second client edits the line 0, 200, 400, 600, 800, 1,000 and 1,200 ms after the click, during the wait | In all 7 cases, the edit stays on both clients, nothing was written, and the panel says "0 fixes applied, 1 skipped" |
| The user types in the line during the wait | The typed text stays, nothing was written, 1 skipped |
| A fix that empties a bold part, and its revert | "It is **zza** good." became "It is good.", then the old text and format |
| A fix that takes a space from the segment before, or after, and its revert | The old text and format are back |
| A deleted word at the start of a sentence | "It works. Zzd this works." became "It works. This works." |
| CUJ 1: a click in the card | "We do this in order to win." became "We do this to win.". No other line changed, and the revert restored it |
| A revert on a line that changed since the fix | Nothing written, 1 skipped |
| A revert on a deleted line | Nothing written, 1 skipped |

**An edit at the moment of the write can still be lost.** The test sent 12 edits from the second client, 0 to 33 ms after a click without a wait. In four runs, the edit was lost in 12, 5, 1 and 1 of 12 cases, and the message then said "1 fix applied". In the other cases the edit stayed, and the message said that 1 fix may not have applied. Thymer keeps the later change on both clients. The writer cannot compare with an edit that has not arrived yet, and the SDK has no write with a condition. LT has the same limit. See the decision list. Since ttl-zjn.51, the message names the replaced edit ([results](#a-write-that-replaces-an-edit-ttl-zjn51-2026-12-22-thymer-1020)).

**Beside LT.** `npm run test:live -- test/live/two-plugins.live.js` now also clicks:

| Place | Click in our card | Click in LT's card |
| --- | --- | --- |
| Page of 833 x 555, middle | Wrote the replacement | Wrote the replacement |
| Top and bottom | Our card is closed, no room | Wrote the replacement |
| "another mistaek here", longer than LT's underline | Wrote "a mistake here" | Wrote "mistake" |
| Page of 560 x 419, middle | Wrote the replacement | Wrote the replacement |
| Page of 560 x 261, middle | Our card is closed, no room | Wrote the replacement |

**What the test found out about Thymer**

- Thymer drops empty text segments and joins neighbours of the same type. The checker therefore plans this form. Otherwise, the second reading would report each fix that empties a segment as unknown.
- A run that crashes can leave a second panel open in the app. It then shows a trashed scratch note in the next runs, and the lines wrap earlier. One such panel was closed here.
- `windowClose()` of the app did not close the second window in some runs. The runner closes it through the debugger.

**The speed test fails on the hidden screen with the fix buttons.** The limit is 50 ms at a quarter of the processor speed, with the start settings. It counts the longest block during "Check this note", as median and worst run:

| Plugin and screen | Full speed | A quarter of the speed |
| --- | --- | --- |
| Before this ticket, screen of the owner (ttl-zjn.12) | 7 and 9 ms | 28 and 58 ms |
| Before this ticket, hidden screen | 11 and 14 ms | 49 and 77 ms |
| With the fix buttons, hidden screen | 16 and 34 ms | **69 and 149 ms** |

- **Two causes.** The hidden screen makes the same plugin slower. The buttons then add about 20 ms, because each of the 550 findings has one more button.
- With all groups on (1,565 findings), the panel now also blocks the page for 55 ms at full speed. Before, it was 41 ms on the hidden screen.
- The new plugin was not measured on the screen of the owner.
- ttl-zjn.15 shows at most 100 findings per group. An attempt with `content-visibility: auto` on the items was slower (172 ms), so it is not in the plugin.
- As this test fails, `npm run test:live` stops there. The other files pass when they run by name.

**Size.** `dist/plugin.js`, `plugin.css` and `plugin.json` have 261,910 of 5,242,880 bytes.

## Quiet a finding, a word, a rule or a group (ttl-zjn.14, 2026-12-22, Thymer 1.0.20)

Before the change, `grep -c "Ignore here"` gave 0 for `dist/plugin.js`, `plugin.js` and `src/`: no finding could be quieted. CUJ 3 passes on the desktop for all three choices, each with a reload. The web is not tested: Thorium ran without the debugger port (ttl-zjn.45).

Command: `npm run test:live -- test/live/quiet.live.js`. The scratch note has 3 findings: "in order to" in two lines, and "utilize".

| Step | Findings left | After a reload |
| --- | --- | --- |
| "Ignore here", with the mouse in the card | 2 | 2 |
| "Always allow this word", with the keyboard in the panel | 1 | 1 |
| "Turn off this rule", with the keyboard in the panel | 0 | 0 |
| A second window turns off the group. It does not know the turned-off rule yet | 0 | Both changes are in the list "Turned off (2)" |
| The group and the rule turned on again, with the keyboard | 1 | Not tested |

**The second tab** of the ticket is a second window of the desktop app. It changes another item than the first window.

**What the test found out about Thymer**

- **The editor takes the focus back** from each button of a plugin panel, also after `focus()`. It lets the focus go only to a text field. Before this ticket, no button of the panel could be used with the keyboard. The command "Prose: Open panel" now moves the focus through a text field that exists only for that moment. The test uses the real command palette, Tab and the space bar.
- The command palette gives the focus back to the note before it runs the command, and Thymer redraws a moment later. So the plugin moves the focus after that.
- A plugin that is loaded in one window is not in a second window that is already open. The test loads the second window again.

**Speed: the known failure is larger.** The limit is 50 ms at a quarter of the processor speed, with the start settings. Both plugins ran twice, one after the other, on the hidden screen. The table has the median and the worst run of the longest block during "Check this note":

| Plugin | Full speed | A quarter of the speed |
| --- | --- | --- |
| Before this ticket, run 1 | 15 and 27 ms | 77 and 152 ms |
| Before this ticket, run 2 | 15 and 29 ms | 71 and 87 ms |
| With this ticket, run 1 | 20 and 31 ms | **90 and 177 ms** |
| With this ticket, run 2 | 21 and 35 ms | **109 and 205 ms** |

- Each of the 550 findings has one more button, "…". That is the likely cause, but it was not measured alone.
- With all groups on (1,565 findings), the panel blocks the page for 60 and 64 ms at full speed. Before, it was 50 ms.
- ttl-zjn.15 shows at most 100 findings per group.

**Size.** `dist/plugin.js`, `plugin.css` and `plugin.json` have 270,594 of 5,242,880 bytes.

## Deletions that leave a broken sentence (ttl-zjn.48, 2026-12-22)

The texts are those of T3, fetched again. The two German texts of Wikivoyage did not arrive, and no German rule deletes. The 14 files had 1,572 English and 1,054 German lines. `node rules/report.js` gave the same number of findings for each rule before and after the change. A second script counted the findings of the 22 rules with a deletion, with the start settings.

| Rules | Findings | Deletions offered before | After |
| --- | --- | --- | --- |
| `en.it-is`, `en.there-is`, `en.there-are`, `en.type` | 408 | 394 | 0 |
| `en.very` | 106 | 103 | 101 |
| `en.literally` | 4 | 3 | 3 |
| The other rules that gave a finding | 49 | 36 | 0 |
| All | 567 | 536 | 104 |

The two lost deletions of "very" stand after "not". The remaining 104 were read in a window of 35 characters on each side. None leaves a broken sentence.

## A write that replaces an edit (ttl-zjn.51, 2026-12-22, Thymer 1.0.20)

**Cause.** The writer reads the line and calls `setSegments` in the same step. An edit from another client can reach the store of Thymer after the reading and before the write. The write then replaces it. The second reading finds the text of the fix, so the message was "1 fix applied". `setSegments` takes only the new text and answers only with true or false. The types of the SDK have no write with a condition, no version of a line and no history. They have the event `lineitem.updated` with the new text of the line.

**What Thymer reports.** A copy of the race logged each event of the line, before the change of the writer:

| Case | Runs | Edit replaced | Order of the events |
| --- | --- | --- | --- |
| Edit 0 to 33 ms after the click | 24 | 4 | First the edit, 0.9 to 1.7 ms after the write, then the write |
| The same, edit stays | 24 | 20 of the 24 | First the write, then the edit |
| The messages of the plugin page leave 100 to 2,000 ms late | 12 | 10, each with "1 fix applied" | First the edit, then the write, in the 4 runs whose log has both. With 400 ms or more, no report came before the second reading |
| The messages of the second window leave 100 to 5,000 ms late | 10 | 0 | First the write, then the edit. The edit stays, also with a delay of 5 seconds |

The order in which the changes reach the store decides, not the time of the key press. A replaced edit always came before the report of the write. The writer now waits for that report and keeps the last other text that came before it.

**Before and after**, `npm run test:live -- test/live/writer.live.js`:

| Version | Edit 0 to 33 ms after the click | Write that needs 100 to 400 ms |
| --- | --- | --- |
| Before | 4 of 12 replaced. Each time, the message was only "1 fix applied" | 10 of 12 replaced in the separate test above, with the same message |
| After, 5 runs (the first one without the slow part) | 8 of 60 replaced. Each message named the loss, and "Revert last change" brought each edit back in both windows | 24 of 24 replaced, all named and brought back |

The test now fails if a replaced edit has no such message, if a message names a loss that did not happen, or if the revert does not bring the edit back.

**Not proven:**

- The edit is still replaced for a time, until the user presses the button. Only the silence is gone.
- Both windows run on one computer and share one store. Two devices with a server between them, and a device without a connection, are not tested. If Thymer reports the write before the server has decided, an edit that arrives later can be lost without a message.
- If another change follows the fix before the second reading, the message says only that the fix may not have applied.
- If a late edit replaces the fix after the second reading, the message still says "1 fix applied". The edit stays, and the finding comes back.
- The web client is not tested (ttl-zjn.45).

## Fix all findings of a rule or group, T4b (ttl-zjn.15, 2026-12-22, Thymer 1.0.20)

Desktop app on the hidden screen. The second client is a second window of the app. `npm run test:live -- test/live/writer.live.js`. The web is not tested (ttl-zjn.45).

**T4b passes.** Each round clicks "Fix all 300" on 100 lines with three findings each. The test types only digits, and no line had one before. So each digit in the note is a typed one. A burst of four digits starts 0 to 400 ms after the moment when the writer continues.

| Round | Applied, skipped, unknown | Typed or edited meanwhile |
| --- | --- | --- |
| No typing | 300, 0, 0 | |
| Typing in a line at the start, in the middle or at the end, 6 rounds | 297, 3, 0 each | 48 characters each, none lost |
| Five edits of the second window, 2 rounds | 285, 15, 0 each | All edits stay |
| Typing and five edits, while each message of the page leaves 20 or 50 ms late, 2 rounds | 282, 18, 0 each | 48 characters and all edits stay |
| Eight edits of the second window during the write, 3 rounds | 276, 3, 21, then 285, 0, 15 twice | 6 edits replaced, all named in the message and brought back by the revert |
| The same, while each message leaves 50 ms late | 279, 21, 0 | 1 edit replaced, named and brought back |

- "Unknown" is right in the rounds with edits during the write: the edit came after the fix and replaced it, and Prose does not know what it contains.
- In each round, the counts equal the text of the note, and "Revert last change" restores all lines that nobody touched. It leaves the typed text and the edits, and brings a replaced edit back.
- The test reads the note again 0.5, 2 and 5 seconds after the action. No text had changed. **So the second reading after 500 ms is late enough**, together with the wait for the report of Thymer.
- The writer waits while the user types with pauses under 1.5 seconds. With 12 bursts, 100 lines took 21 to 47 seconds. Without typing, they took about one second.

**One repair of the writer.** With messages that were 150 ms late, Thymer answered the 100 writes within 30 seconds, but reported them one after the other over 98 seconds. The writer stopped waiting 15 seconds after the last line. All 300 fixes were in the note, but the message counted 156 of them as "may not have applied". The writer now counts the 15 seconds from the last report. The same round then gave 300 applied and 0 unknown.

**CUJ 2 passes.** One click on `Replace 12 x "utilize" with "use"` wrote each of 12 lines once. The second window then changed one of them. The revert restored 11 lines and skipped that one. A double-click wrote each line once and added one revert list.

**Speed: the block is gone.** Longest block of the page during "Check this note", median of 10 runs and worst run, on the hidden screen. The limit is 50 ms at a quarter of the processor speed:

| Version | Start settings, 550 findings | The same at a quarter of the speed | All groups, 1,565 findings | The same at a quarter of the speed |
| --- | --- | --- | --- | --- |
| Before | 22 and 45 ms | **91 and 208 ms** | 56 and 67 ms | **230 and 304 ms** |
| At most 100 findings per group | 26 and 42 ms | **111 and 199 ms** | 43 and 78 ms | **179 and 412 ms** |
| Also the two changes below | 3 and 7 ms | **10 and 11 ms** | 3 and 6 ms | **15 and 27 ms** |

The last row is from the last full run. In four runs, the medians at a quarter of the speed were 10 to 14 ms with the start settings and 12 to 21 ms with all groups. The worst single run had 40 ms.

The limit of 100 findings was not the solution. A trace at a quarter of the speed showed two causes. Neither is JavaScript:

1. **The panel.** It drew about six times during one check, and each time it replaced all elements. The browser then laid out the whole list again (20 to 45 ms) and prepared it for painting (30 to 75 ms). Now a group whose findings did not change keeps its elements.
2. **The underlines.** After each change of the page, the browser spends time on each range of the highlight, also on those outside the window: 30 to 40 ms with 550 ranges, 57 to 70 ms with 1,565. Without the highlight, it was at most 1 ms. Now the browser gets only the ranges near the window, 14 to 54 of them.

| Test at a quarter of the speed, start settings | Longest block |
| --- | --- |
| As before, 100 findings per group | 105 ms |
| The panel does not draw | 35 ms |
| The panel does not draw, and there is no highlight | 10 ms |

The new cost is in scrolling. In each frame, Prose measures each finding: 3 ms with 550 findings and 7 ms with 1,565. At a quarter of the speed, it is 14 and 29 ms, and 32 ms at most.

**Size.** `dist/plugin.js`, `plugin.css` and `plugin.json` have 281,034 of 5,242,880 bytes.

**Not proven:**

- Both windows run on one computer. Two devices with a server between them are not tested (ttl-zjn.51).
- The notes of the test have 100 short lines. A longer note was not tested with "Fix all".
- A click on "Fix all" takes the focus from the note, so the test clicks in the note again before it types. The first characters come after that click.
- The web client is not tested (ttl-zjn.45).

## Panels after a failed live run, and the web on a hidden screen (ttl-zjn.52, 2026-12-22, Thymer 1.0.20)

Before the change, a test put the panels back itself, from a list in the page. An error in its cleanup, a signal or a killed process left a scratch note in the panels. Now the runner stores the IDs before each test and puts the panels back after it, or at the next start.

A test showed a scratch note in the only panel of the desktop app and opened a second panel. Then the run ended in three ways. The panel was compared by its ID, type and target:

| End of the run | Panels in the next run |
| --- | --- |
| The test throws an error | As before |
| `SIGINT` to the runner (it ended after 11 seconds) | As before |
| `SIGKILL` to the runner and the app. The stored panels of Thymer then showed the scratch note | As before |

All seven live tests pass on the desktop with the new runner. After each one, the runner reads the panels again and fails if one differs.

**The web is not tested** (ttl-zjn.45). Thorium 159 starts on the hidden screen with the owner's profile, opens the debugger port and closes without a process left. It restored one tab, and none of Thymer. In a throwaway profile, two runs in a row restored all three tabs.

- `gamescope` sets `XDG_CURRENT_DESKTOP` to "gamescope". Chromium chooses the store of its cookie key by this variable, so the runner gives Thorium the value of the desktop.

**Not proven:**

- More than one panel of the user inside Thymer, a panel with another ID after a reload, and a panel that the user moved after a killed run. Only Node tests cover these cases.
- A kill in the first seconds after a panel moved. Thymer stores its panels in the same storage as the runner, so both should be lost together.
- The tab of the runner beside a Thymer tab of the owner. Only a Node test covers it.
- After a signal, the settings of Prose did not come back. Since ttl-zjn.53, the runner stores them with the panels and puts them back. Only Node tests cover this.

## The settings tab and the keys of Thymer (ttl-zjn.16, 2026-12-22, Thymer 1.0.20)

**Thymer runs its shortcuts while the user types in the panel.** The debugger clicked in the search field and pressed keys. The test read the scratch note and the page after each one:

| Key in the search field | Without a stop | With a stop at the panel |
| --- | --- | --- |
| Letters, Backspace, copy, cut and paste | Only the field changes | The same for letters and Backspace. The test did not try the others |
| Ctrl+K | Thymer takes the focus | Nothing |
| Ctrl+B | Nothing to see | Nothing |
| Ctrl+Z | Thymer cancels it: the field and the note stay | The browser takes back the letters in the field. The next Ctrl+Z moves the focus out of the panel |

The panel now stops `keydown`, `keypress` and `keyup` that come from a field or a list of choices. It also cancels undo and redo there, because after a second Ctrl+Z the next letters could land in the note. No run changed the note by a shortcut from the field. Keys on a button still reach Thymer.

A focus that a script sets does not count for Thymer: the keys then went into the note. Tests must click, or use the tab key.

`test/live/settings.live.js` uses the keyboard alone after the command that puts the focus into the panel:

| Step | Result |
| --- | --- |
| Type "cm", go one letter to the left, and change a limit outside the field | The search field keeps the focus, the text and the caret: "om" then gives "comm" with the caret after "com" |
| Search "commas", and turn the rule for many commas on | One rule is found. With the limit 4, a sentence with 2 commas gives no finding |
| Type the limit 1 and press Tab | One finding, and the focus is in the next field |
| Load the page again | The rule is on, the limit is 1, and the finding is there |
| Type the limit 2 | No finding |

At a quarter of the processor speed, with the layout of the panel: a search that shows 100 rules took 9 to 11 ms, and the group with 697 rules took 7 to 12 ms to open. It shows 100 of them.

## Own phrases and expressions (ttl-zjn.17, 2026-12-22, Thymer 1.0.20)

`test/live/own.live.js` ran in the desktop app, with the keyboard for each step in the form and at the fix:

| Step | Result |
| --- | --- |
| Add the expression `(abc` | Refused: "JavaScript cannot read this expression: Unterminated group". Nothing is stored |
| Add the phrase `touch b*` with the replacement "talk" | One finding, on "touch base". None in the path "touch-base.js" |
| Press `Replace with "talk"`, then "Revert last change" | "We talk with the team.", then the old line and its finding again |
| Add `(a+)+b` and `(a\|a)+b` at once, with a line of 40 times "a" and a "c" | Both hang in one request. Both are off after 10.1 seconds, which is two time limits. The finding of the phrase stays, and no line is skipped. The panel names both expressions |
| Load the page again | Both are still off, the check ends within 5 seconds, and "Turned off" names both |
| Delete the phrase | No finding |

So the message `running` leaves the worker before an expression that never ends. The client needs this to name it.

Time in Node: an expression that fits each single letter gave 4,991 findings on a line of 5,000 characters in 89 ms. 100 phrases with `*` on 500 lines took 23 ms. A phrase with 30 `*` on a word of 5,000 letters stays under 500 ms, because each part takes only its first place.

**Not proven:**

- An expression that is slow but ends within 5 seconds runs at each check. Prose does not say so.
- The web client did not run this test, because it needs the owner's browser.
- Nobody looked at the form. The test reads only its texts and its focus.

## Export and import (ttl-zjn.18, 2026-12-22, Thymer 1.0.20)

`test/live/export.live.js` ran in the desktop app, with the keyboard for the export and for each import:

| Step | Result |
| --- | --- |
| Change each of the six entries, then press "Export settings" | One download, `prose-settings.json`, 437 characters, equal to the stored settings |
| Remove all settings and load the page again | The first findings are back |
| Import a file with a damaged language of a note, one with the expression `(abc`, and one that is cut off | Refused each time. The panel names the item, and the stored settings stay as they were |
| Import the good file | The six entries and the findings are as before the export, also after a reload |
| HTML as an allowed word and as the message of an own pattern | It stands in the panel as text. The panel has no image, and no script ran |

The space bar on "Import settings from a file" opens the file dialog of the page. The debugger gave the file in its place, so no window opened. `own.live.js` and `settings.live.js` also pass.

The test catches the download inside the page. The app names no place for a download, so a save dialog could open on the screen of the user. In a headless Chromium with an empty profile, the same code saved the file with the right content.

In Node, an import with 1,000 own patterns takes 15 ms, one with 10,000 takes 0.3 seconds, and one with 40,000 takes 2.4 seconds. The panel does not read a file above 20 MB.

**Not proven:**

- The save dialog of the desktop app, and the place where the file lands.
- An import in a second real workspace. The owner has only one. `test/store.test.js` moves an export from one workspace ID to another.
- The web client did not run this test, because it needs the owner's browser.

## Update notice (ttl-zjn.19, 2026-12-22, Thymer 1.0.20)

`test/live/update.live.js` ran in the desktop app. The runner answered each request in the place of GitHub, so none left the computer. The test loaded Prose with other version numbers:

| Installed | Public | Setting | Requests | Message |
| --- | --- | --- | --- | --- |
| 1.9.0 | 1.10.0 | Off, as at first | 0 | None |
| 1.9.0 | 1.10.0 | Turned on with the keyboard, before the next start | 0 | None |
| 1.9.0 | 1.10.0 | On, after a reload of the page | 1 | `Version 1.10.0 of Prose exists. You have 1.9.0. "Plugins → Check for updates" in Thymer installs it.` |
| 1.10.0 | 1.10.0 | On | 1 for each start | None |
| 1.11.0 | 1.10.0 | On | 1 for each start | None |
| 1.8.0 | No network | On | 1 for each start | None, and the check finds the phrase as before |

- Thymer lets the page read an answer from `raw.githubusercontent.com`: its rules for the page do not block the request.
- The request has no body, no cookie and no `Referer`. It has the header `Origin`, which the browser adds.
- Thymer started the plugin twice while the test loaded it with `savePlugin` and `saveCSS`. Each start made one request. After a reload of the page, there was one start.

**Not proven:**

- The real answer of GitHub. The repository is not public, so the address gives no file before version 1.0.
- That "Plugins → Check for updates" finds the version that the message names.
- The web client did not run this test, because it needs the owner's browser.

The runner changed for this test, so some of the other files ran again. `settings.live.js`, `export.live.js`, `two-plugins.live.js` and `scratch.live.js` pass. `quiet.live.js` failed once with "waited 15 seconds: the page and both plugins start again" and passed in the next run. Ticket ttl-zjn.55 describes the same failure from before this change. Its cause is still unknown. `own.live.js`, `panel.live.js`, `speed.live.js`, `start.live.js` and `writer.live.js` did not run again.

## Writing Style, `alex`, `hedges` and `fillers` (ttl-zjn.20, 2026-12-23)

Before the change, "The chairman of the board met them." gave no finding with all rules on. The four sources reported nothing, because the build skipped them.

| Source | Entries | Licence | Rules | On at first | Rules that no other source has |
| --- | --- | --- | --- | --- | --- |
| Writing Style `a8771565` | 36: 34 words and 2 checks | MIT, Per Larsen | 36 | 4 | 6 |
| `alex` 11.0.1 with `retext-equality` 6.6.0 and `cuss` 2.2.0 | 2,220: 425 patterns with 915 phrases, and 1,795 words | MIT, Titus Wormer, one notice for each package | 2,687 | 1 | 2,679 |
| `hedges` 2.0.1 | 162 | MIT, Titus Wormer | 162 | 4 | 120 |
| `fillers` 2.0.1 | 83 | MIT, Titus Wormer | 83 | 3 | 32 |

- The rules that are on were on before: they are equal to rules of an earlier source with a replacement, or they are code rules. The new sources turn nothing on and add no replacement.
- `npm run rules` counts each entry and gave the same files twice. No ID disappeared, and no ID has another pattern. English now has 4,152 rules.
- A check outside the repository read the four sources again and put each phrase into a sentence. All 2,959 phrases give a finding on exactly the phrase. These are the 915 and 4 more, because four items hold two phrases, and the 2,040 of the lists.
- The same check joined both sides of the 172 patterns with "or", "and", "/", "and/or" and a space, in both orders. None of the 4,250 texts gives a finding of its pattern.
- `*` at the end of a pattern found a bug in the engine: such a rule threw an error at the end of a sentence, and the engine turned it off. The engine now needs a word there.

### Findings

`node rules/report.js` ran on the public texts of ttl-zjn.11, in the same versions, before and after the change. The new copy has 3,495 lines, 48 fewer than then, because the texts were divided in another way. They were deleted after the run.

| Measure | Before | After |
| --- | --- | --- |
| Start settings, findings in 3,495 lines (1,541 English, 1,954 German) | 2,525, 72.2 per 100 lines | 2,525, 72.2 per 100 lines |
| All rules on | 8,148, 233.1 per 100 lines | 15,521, 444.1 per 100 lines |
| Weak words | 1,580, 45.2 | 6,579, 188.2 |
| Considerate language | None | 1,854, 53.0 |
| Words that are rarely offensive | None | 526, 15.1 |

The texts before and after a fix are the same as before the change. In the English lines alone, without the other sources:

| List | Findings | Per 100 English lines | Most frequent |
| --- | --- | --- | --- |
| Writing Style | 3,353 | 217.6 | "is" 1,343, "are" 827, "which" 617 |
| `retext-equality` | 1,842 | 119.5 | "he" 392, "his" 374, "man" 203 |
| `cuss`, rating 1 and 2 | 114 | 7.4 | "god" 17, "devil" 7, "trap" 6 |
| `cuss`, rating 0 | 543 | 35.2 | "japanese" 37, "period" 31, "fire" 29 |
| `hedges` | 4,292 | 278.5 | "can" 333, "some" 299, "most" 242 |
| `fillers` | 1,957 | 127.0 | "so" 287, "most" 242, "like" 145 |

All these lists are off at first, so they do not count for G13.

### Speed

`test/live/speed.live.js` in the desktop app, with the note of ttl-zjn.11. Each time is the median of 10 runs. All goals hold.

| Run | Start settings, 550 findings | All groups on, 2,055 findings (1,565 before) |
| --- | --- | --- |
| A, LT alone: LT | 733 ms | 739 ms |
| B, both: LT | 735 ms | 745 ms |
| B, both: Prose, first and last finding | 330 and 364 ms | 339 and 419 ms |
| C, Prose alone, first and last finding | 323 and 361 ms | 334 and 416 ms |
| Longest task on the page while the note opens | None over 50 ms | None over 50 ms |
| C: longest block during "Check this note", median and worst run | 3 and 4 ms | 11 and 12 ms |
| C: the same at a quarter of the processor speed | 14 and 23 ms | 19 and 25 ms |

**Size.** The plugin has 849,849 of 5,242,880 bytes. Before, `dist/plugin.js` alone had 312,746 bytes.

**Live.** `npm run test:live` passed all 11 test files in the desktop app, on the hidden screen. Nine files compare the stored settings with those before, and they were equal.

**Not proven:**

- The meaning of a word. "Miss." at the end of a sentence and "spade" in a garden give findings with these groups on.
- That the list of words with a hyphen or an apostrophe is complete. It was written by hand.
- The web client did not run, because it needs the owner's browser.

## plainlanguage.gov and GNU Diction (ttl-zjn.21, 2026-12-23)

Before the change, "The lift moves clockwise, and healthwise it is worse." gave no finding for "healthwise", and a German note had only the advice of `weasel-words-german`.

| Source | Entries | Licence | Rules | On at first | Rules that no other source has |
| --- | --- | --- | --- | --- | --- |
| plainlanguage.gov `fd769474` | 237 | US public domain and CC0-1.0 | 239 | 233 | 8 |
| GNU Diction 1.14, English | 702, 24 of them exceptions | GPL-3.0-or-later, Michael Haardt | 670 | 55 | 572 |
| GNU Diction 1.14, German | 78, 2 of them exceptions | The same | 78 | 5 | 75 |

- `npm run rules` counts each entry and gave the same files twice. No ID disappeared, and no ID has another pattern. English now has 4,732 rules (4,152 before) and German 103 (28 before).
- New replacements: 3 in English and 5 in German. The other English rules that are on were on before, through `retext-simplify`.
- Seven entries match inside a word. The engine learned the field `line` for them.
- A check outside the repository read both sources again and put each phrase into a text. All entries with a rule give a finding on exactly the phrase, also the current spelling of the 10 German phrases with "daß". The 26 exceptions give none. Only the four entries with a reason report nothing.
- `rules/sources.json` named the German file for the English list. It now names `diction-1.14/en`.
- `NOTICE.md` held the settings file of Writing Style in place of its licence, since ttl-zjn.20. The build took the first file of a source without an archive. It now takes the file that the notice names, and a test covers it.

### Findings

`node rules/report.js` ran on the 14 public texts of ttl-zjn.11, in the same revisions, before and after the change. This copy also has list items and headings, so it has 7,584 lines (4,882 English, 2,702 German), and the rates per 100 lines are lower than in the older sections. The texts were deleted after the run.

| Measure | Before | After |
| --- | --- | --- |
| Start settings | 2,652, 35.0 per 100 lines | 2,652, 35.0 per 100 lines |
| All rules on | 16,372, 215.9 per 100 lines | 20,548, 270.9 per 100 lines |
| Wordy phrases | 1,369, 18.1 | 5,659, 74.6 |

A first version had 3,228 findings with the start settings: "some", "such" and "said" gave 566 with the replacement "the". This row of plainlanguage.gov is now advice.

The lists alone, without the other sources:

| List | Findings | Per 100 lines of the language | Most frequent |
| --- | --- | --- | --- |
| plainlanguage.gov | 1,611 | 33.0 | "some" 306, "it is" 222, "such" 203 |
| GNU Diction, English | 6,207 | 127.1 | "which" 511, "they" 446, "one" 347 |
| GNU Diction, German | 1,315 | 48.7 | "auch" 483, "so" 199, "nun" 82 |

The five German replacements gave no finding in these texts.

### Speed

`test/live/speed.live.js` in the desktop app, with the note of ttl-zjn.11. Each time is the median of 10 runs. All goals hold.

| Run | Start settings, 550 findings | All groups on, 2,405 findings (2,055 before) |
| --- | --- | --- |
| A, LT alone: LT | 730 ms | 730 ms |
| B, both: LT | 734 ms | 742 ms |
| B, both: Prose, first and last finding | 329 and 367 ms | 335 and 421 ms |
| C, Prose alone, first and last finding | 320 and 357 ms | 331 and 418 ms |
| Longest task on the page while the note opens | None over 50 ms | None over 50 ms |
| C: longest block during "Check this note", median and worst run | 4 and 12 ms | 12 and 15 ms |
| C: the same at a quarter of the processor speed | 12 and 29 ms | 16 and 28 ms |

**Size.** The plugin has 1,024,951 of 5,242,880 bytes (849,849 before). The licence text of GNU Diction is in it twice, once for each language.

**Live.** `npm run test:live` passed all 11 test files in the desktop app, on the hidden screen.

**Not proven:**

- The German advice in real notes. Words such as "auch", "so" and "sehr" report in each use, so the group "Wordy phrases" is noisy in German with all rules on.
- That a German replacement fits each sentence. Three sentences for each entry are a sample.
- The web client did not run, because it needs the owner's browser.

## Terminology and stop-words (ttl-zjn.22, 2026-12-23)

Before the change, "We use github." gave no finding, and a fix was always one fixed text.

| Source | Entries | Licence | Rules | On at first | Rules that no other source has |
| --- | --- | --- | --- | --- | --- |
| `textlint-rule-terminology` 5.2.16 | 343 | MIT, Artem Sapegin and contributors | 502 | 425 | 498 |
| `textlint-rule-stop-words` 5.2.0 | 2,015 | MIT, Artem Sapegin and contributors | 2,014 | 182 | 1,069 |

- `npm run rules` counts each entry and gave the same files twice. No ID disappeared, and no ID has another pattern. English now has 6,301 rules (4,732 before), and 782 with a replacement are on (329 before).
- Each entry has a rule. Eight entries hold a mistake and are corrected, each with a note in `corrected` of `rules/decisions.json`.
- A part of a fix can now use `n`, `find`, `put`, `letters` and `case`. No entry needs a fix in a `line` rule, so the engine does not have that part yet.
- A check outside the repository put each entry of both sources into a sentence. Each phrase of `stop-words` gives one finding on exactly the phrase, except "furthermore" inside a sentence, which gives none on purpose. Each replacement of `terminology` is that of the source, except the corrected ones, the advice, and the names that no rule reports.
- The old rules with the old and the new engine gave the same findings in all texts below, with one exception. One of 30,894 findings lost its two buttons: "interface" at the end of a sentence, before "macOS". The engine takes "macOS" for the middle of a sentence, and there a word before a dot now gets no replacement.

### Findings

`node rules/report.js` ran on the 14 public texts of ttl-zjn.11, in the same revisions. This copy has 4,793 lines (2,349 English, 2,444 German), so the rates differ from the older sections. These texts have few names of programs. So 12 articles of the English Wikipedia about software were added, in the revisions of 2026-12-23, with 3,621 lines (CC BY-SA 4.0). They are JavaScript, GitHub, Internet, Unix and MacOS. The others are Frontend and backend, Slack, Android, HTTP, Continuous integration, Email and Visual Studio Code. All texts were deleted after the run.

| Measure | Before | After |
| --- | --- | --- |
| 14 texts, start settings | 2,751, 57.4 per 100 lines | 2,816, 58.8 per 100 lines |
| 14 texts, all rules on | 21,342, 445.3 per 100 lines | 21,497, 448.5 per 100 lines |
| 12 articles about software, start settings | 2,346, 64.8 per 100 lines | 2,780, 76.8 per 100 lines |
| 12 articles about software, all rules on | 10,390, 286.9 per 100 lines | 11,214, 309.7 per 100 lines |

The agent that wrote the change listed each different pair of old and new text, and read up to four places of each. It did not read all 499 places. The first version had these wrong ones, and the rules no longer give them:

- "in the course of time" to "during time", and "raise no more than he ate" to "raise at most he ate".
- "are furthermore associated" to "are what’s more associated".
- "Internet Archive" to "internet Archive", the Amazon "Appstore" to "App Store", and a file "README" to "readme".

In the articles about software, "smartphone" to "mobile phone" and "website" to "site" give 172 of 434 new findings, and "Internet" to "internet" gives 75.

### Speed

`test/live/speed.live.js` in the desktop app, with the note of ttl-zjn.11. Each time is the median of 10 runs. All goals hold.

| Run | Start settings, 550 findings | All groups on, 2,405 findings |
| --- | --- | --- |
| A, LT alone: LT | 731 ms | 734 ms |
| B, both: LT | 736 ms | 751 ms |
| B, both: Prose, first and last finding | 330 and 365 ms | 345 and 439 ms |
| C, Prose alone, first and last finding | 324 and 361 ms | 334 and 422 ms |
| Longest task on the page while the note opens | None over 50 ms | None over 50 ms |
| C: longest block during "Check this note", median and worst run | 4 and 4 ms | 13 and 17 ms |
| C: the same at a quarter of the processor speed | 18 and 23 ms | 19 and 35 ms |

**Size.** The plugin has 1,193,516 of 5,242,880 bytes (1,024,951 before).

**Live.** `npm run test:live` passed all 11 test files in the desktop app, on the hidden screen.

**Not proven:**

- That a replacement fits each sentence. In the title of a book, such as "Inventing the Internet", the button still offers a small letter.
- The noise in real notes. Public articles are a sample.
- The web client did not run, because it needs the owner's browser.

## Rousseau (ttl-zjn.23, 2026-12-23)

Before the change, a sentence with a small first letter gave no finding, and no rule gave a reading score.

| Source | Entries | Licence | Rules | On at first | Rules that no other source has |
| --- | --- | --- | --- | --- | --- |
| `textlint-rule-rousseau` 1.4.8 with `@textlint-rule/rousseau` 2.0.4 | 516 | MIT, azu; Apache-2.0, FriendCode Inc. | 405 | 200 | 7 |

- `npm run rules` counts each entry (26 weasel words, 90 participles, 194 simple words, 200 adverbs and 6 checks) and gave the same files twice. No ID disappeared, and no ID has another pattern. English now has 6,308 rules (6,301 before).
- Each entry has a rule. The new rules are `en.readability`, `en.sentence-marks` and five adverbs such as "daily". All are off at first.
- Each of the 90 participles gives one finding of passive voice after "It was" and none after "I have".
- No simple word brings a new replacement. Each one that has a replacement in the source already had one from an earlier source.

### Findings

`node rules/report.js` ran on the 14 public texts of ttl-zjn.11, in the same revisions, and on the 12 articles about software of ttl-zjn.22, as they were on this day. This copy has 5,303 lines (2,632 English, 2,671 German) and 4,987 lines, because the texts were divided in another way. So the rates differ from the older sections. All texts were deleted after the run.

| Measure | Before | After |
| --- | --- | --- |
| 14 texts, start settings | 2,691, 50.7 per 100 lines | 2,691, 50.7 per 100 lines |
| 14 texts, all rules on | 20,605, 388.6 per 100 lines | 22,956, 432.9 per 100 lines |
| 12 articles about software, start settings | 2,757, 55.3 per 100 lines | 2,757, 55.3 per 100 lines |
| 12 articles about software, all rules on | 11,187, 224.3 per 100 lines | 13,162, 263.9 per 100 lines |

- Readability gives 2,206 and 1,880 of the new findings, or 84 and 38 per 100 English lines. These texts and "Walden" have long sentences.
- The sentence marks give 110 and 55. The agent that wrote the change read a sample of them. Most are list items with a small first letter. Wrong ones are names such as "npm", "goose" and "Rocket.Chat", and a line of a poem.

### Speed

`test/live/speed.live.js` in the desktop app, with the note of ttl-zjn.11. Each time is the median of 10 runs. All goals hold.

| Run | Start settings, 550 findings | All groups on, 2,405 findings |
| --- | --- | --- |
| A, LT alone: LT | 739 ms | 739 ms |
| B, both: LT | 748 ms | 752 ms |
| B, both: Prose, first and last finding | 338 and 379 ms | 347 and 463 ms |
| C, Prose alone, first and last finding | 330 and 370 ms | 332 and 425 ms |
| Longest task on the page while the note opens | None over 50 ms | None over 50 ms |
| C: longest block during "Check this note", median and worst run | 3 and 4 ms | 6 and 14 ms |
| C: the same at a quarter of the processor speed | 19 and 43 ms | 23 and 40 ms |

The first of the two runs stopped with "Cannot read properties of null (reading 'getBoundingClientRect')", because the test did not find the panel of Prose. The second run passed without a change. The cause is not known.

**Size.** The plugin has 1,209,748 of 5,242,880 bytes (1,193,516 before).

**Live.** The last full run of `npm run test:live` passed all 11 test files in the desktop app, on the hidden screen. Three full runs before it stopped, with the same plugin:

- Two times, `speed.live.js` stopped with "Thymer did not create the line", while it wrote the 500 lines of its note. At this point, the test has not loaded Prose yet.
- One time, `quiet.live.js` stopped with "waited 15 seconds: the page and both plugins start again", the known fault of ttl-zjn.55.

The computer had other work during all runs. The causes are not known, and no run compared the last commit.

**Not proven:**

- The noise in real notes. Public articles are a sample.
- That each finding of the sentence marks is right. Only a sample was read.
- The web client did not run, because it needs the owner's browser.

## Proselint (ttl-zjn.24, 2026-12-23)

Before the change, "GPS system" and "accidently" gave no finding, and neither did a note with "centre" and "center".

| Source | Entries | Licence | Rules | On at first | Rules that no other source has |
| --- | --- | --- | --- | --- | --- |
| `proselint` 0.16.0 | 3,534 | BSD-3-Clause, Jordan Suchow, Michael Pacer and Lara A. Ross | 3,492 | 857 | 2,585 |

- `npm run rules` counts each entry (3,532 and the 2 checks of `restricted`) and gave the same files twice. No ID disappeared, and no ID has another pattern. English now has 8,893 rules (6,308 before).
- The number of entries in each list is that of `docs/research-sources-counts.md`.
- 3,532 entries have a rule. The two entries of `restricted` have a reason: the list is off in the source, and it reports each word that is not on it.
- Of 2,050 pairs, those with a first text that is wrong or empty offer a button. 759 new rules are on, and 77 rules of earlier sources got a replacement and are on now. 10 lists and 276 single entries stay advice (`replaces` in `rules/decisions.json`).
- Nine entries hold a mistake and are corrected.
- `coherency.txt` of LanguageTool, at the commit in `rules/sources.json`, has 6 of the 14 pairs. They start with "advisor", "analyse" and "emphasise", and with "finalise", "organise" and "recognise". The rule with these pairs has the mark `lt`.
- `rules/readers/proselint.py` reads the source with `ast` and runs none of it. `npm test` passes without `python3` on the path: 460 tests pass, and the 12 tests that make archives with Python are skipped.
- `redundancy/after-the-deadline` is included with 361 entries, and `NOTICE.md` names its origin.

### Findings

`node rules/report.js` ran on the 14 public texts of ttl-zjn.11, in the same revisions. It also ran on the 12 articles about software of ttl-zjn.22, as they were on this day. The 14 texts have 5,300 lines (2,629 English, 2,671 German). The articles have 4,983. All texts were deleted after the run.

| Measure | Before | After |
| --- | --- | --- |
| 14 texts, start settings | 2,750, 51.9 per 100 lines | 2,755, 52.0 per 100 lines |
| 14 texts, all rules on | 23,428, 442.0 per 100 lines | 23,838, 449.8 per 100 lines |
| 12 articles about software, start settings | 2,757, 55.3 per 100 lines | 2,760, 55.4 per 100 lines |
| 12 articles about software, all rules on | 13,161, 264.1 per 100 lines | 14,119, 283.3 per 100 lines |

- Straight quotation marks give 1,198 of the new findings, most of them in the references of Wikipedia. The group is off.
- The agent that wrote the change read up to five places of each new rule that gave a finding. The first version had these wrong ones, and the rules no longer give them: "would of necessity" to "would've necessity", and a row of dots in a table as an ellipsis (368 findings).
- The rules for a whole note are not in these numbers.

### Speed

`test/live/speed.live.js` in the desktop app, with the note of ttl-zjn.11. Each time is the median of 10 runs. All goals hold.

| Run | Start settings, 550 findings | All groups on, 2,405 findings |
| --- | --- | --- |
| A, LT alone: LT | 730 ms | 732 ms |
| B, both: LT | 731 ms | 751 ms |
| B, both: Prose, first and last finding | 329 and 365 ms | 346 and 441 ms |
| C, Prose alone, first and last finding | 323 and 361 ms | 339 and 439 ms |
| Longest task on the page while the note opens | None over 50 ms | None over 50 ms |
| C: longest block during "Check this note", median and worst run | 5 and 8 ms | 10 and 13 ms |
| C: the same at a quarter of the processor speed | 12 and 14 ms | 20 and 51 ms |

The first of the two runs stopped with "Cannot read properties of null (reading 'getBoundingClientRect')", the known fault of ttl-zjn.59. The second run passed without a change.

**Size.** The plugin has 1,599,377 of 5,242,880 bytes. It had 1,209,748 before.

**Live.** `npm run test:live` passed all 11 test files in the desktop app, on the hidden screen, in two full runs. Between them, a title in the settings and the speed of one code rule changed. The second run had the final plugin, and all speed goals held in it too. The table is from the plugin before these two changes.

**Not proven:**

- The noise in real notes. Public articles are a sample.
- That each of the 836 rules with a button fits each sentence. The agent that wrote the change read the list of pairs, and only a few of these rules gave a finding in the texts.
- That the new rules find nothing new in the made-up note of the speed test. Its number of findings is the same as before, so the test shows only the cost of more rules.
- The web client did not run, because it needs the owner's browser.

## Vale: Microsoft and Google (ttl-zjn.25, 2026-12-23)

Before the change, a sentence with 26 words, an acronym without an explanation and "Reboot the server" gave no finding.

| Source | Entries | Licence | Rules | On at first | Rules that no other source has |
| --- | --- | --- | --- | --- | --- |
| Vale package `Microsoft` 0.16.0 | 1,067 | MIT, Joseph Kato | 1,204 | 50, all from earlier sources | 818 |
| Vale package `Google` 0.8.0 | 397 | MIT, Joseph Kato | 312 | 10, all from earlier sources | 142 |

- `npm run rules` counts each entry and gave the same files twice. No ID disappeared, and no ID has another pattern. English now has 9,973 rules (8,893 before). Of the 1,080 new ones, 5 are code rules and 1,075 are in the new group "Company style guides".
- `rules/readers/vale.js` reads both packages. Its tests hold each type and each key that the two packages use. An unknown key or type stops the build.
- 1,451 entries have a rule. The other 13 have a reason, because they read markup: 2 of Microsoft and 11 of Google.
- No company rule is on. The same 1,619 English rules are on as before.
- 32 rules of earlier sources had no replacement. They got the one of Microsoft or Google and stay off.
- `yaml` 2.9.1 (ISC) reads the files as data. It is a build dependency and not in the plugin.

### Findings

`node rules/report.js` ran on the 14 public texts of ttl-zjn.11, in the same revisions. It also ran on the 12 articles about software of ttl-zjn.22, as they were on this day. The 14 texts have 6,681 lines (3,247 English, 3,434 German). The articles have 1,706. The texts were divided in another way than before, so only the two columns compare. All texts were deleted after the run.

| Measure | Before | After |
| --- | --- | --- |
| 14 texts, start settings | 2,721, 40.7 per 100 lines | 2,721, 40.7 per 100 lines |
| 14 texts, all rules on | 23,910, 357.9 per 100 lines | 31,624, 473.3 per 100 lines |
| 12 articles about software, start settings | 2,461, 144.3 per 100 lines | 2,461, 144.3 per 100 lines |
| 12 articles about software, all rules on | 11,359, 665.8 per 100 lines | 13,633, 799.1 per 100 lines |

- The most frequent rules that only these packages have are off:
  - sentence length: 2,482 findings in all English texts
  - brackets: 1,652
  - "I": 1,066
  - the semicolon: 1,040
- The agent that wrote the change read up to six places of each new rule that gave a finding. The first version had four kinds of wrong ones, and the rules no longer give them:
  - "1860s" as a number with a unit
  - "US" as the word "us"
  - "World Wide Web" to "The web"
  - "2.4 Distribution" as a heading with too many capitals
- The rules for a whole note are not in these numbers. For them, each short line without a mark at its end stood for a heading.

### Speed

`test/live/speed.live.js` in the desktop app, with the note of ttl-zjn.11. Each time is the median of 10 runs. All goals hold.

| Run | Start settings, 550 findings | All groups on, 2,495 findings |
| --- | --- | --- |
| A, LT alone: LT | 729 ms | 734 ms |
| B, both: LT | 734 ms | 749 ms |
| B, both: Prose, first and last finding | 329 and 365 ms | 342 and 454 ms |
| C, Prose alone, first and last finding | 320 and 358 ms | 338 and 433 ms |
| Longest task on the page while the note opens | None over 50 ms | None over 50 ms |
| C: longest block during "Check this note", median and worst run | 5 and 8 ms | 5 and 17 ms |
| C: the same at a quarter of the processor speed | 15 and 29 ms | 18 and 39 ms |

**Size.** The plugin has 1,773,962 of 5,242,880 bytes. It had 1,599,377 before.

**Live.** Each of the 11 files of `npm run test:live` passed in the desktop app, on the hidden screen, with this plugin. No full run passed all 11 in one go.

| Full run | Files that passed | Stop |
| --- | --- | --- |
| 1 | 0 | `export.live.js`: "waited 15 seconds: the page and both plugins start again" (ttl-zjn.55) |
| 2 | 3 | `quiet.live.js`: the same |
| 3 | 5 | `settings.live.js`: the search for "commas" also found the new company rules |
| 4 | 10 | `writer.live.js`: "Thymer did not create the line", the message of ttl-zjn.58. The file passed when it ran alone |
| 5 | 3 | `quiet.live.js`: the same as in run 2 |

- `settings.live.js` now searches for "commas.", and passed in run 4.
- The stop of ttl-zjn.55 is older than this change. `quiet.live.js` alone, in turns, stopped in 1 of 5 runs with the last commit and in 1 of 6 runs with this change, which is too few to compare how often it happens.

**Not proven:**

- The noise in real notes. Public articles are a sample.
- The rules for headings on real headings. A short line stood for each one.
- That each of the 305 new company rules with a button fits each sentence. The agent that wrote the change read the list of pairs, and only a part of these rules gave a finding in the texts.
- The web client. Its test needs the owner's browser and did not run.

## The other five Vale packages (ttl-zjn.26, 2026-12-23)

Before the change, a paragraph with 151 words gave no finding of its own. "She purchased a boat" and a note with both straight and curly marks gave none.

| Source | Entries | Licence | Rules | On at first | Rules that no other source has |
| --- | --- | --- | --- | --- | --- |
| Vale package `RedHat` release 688 | 1,524, and 30 files for AsciiDoc | MIT, Rolfe Dlugy-Hegwer | 1,734 | 112, all also from other sources | 1,491 |
| Vale package `Elastic` 1.7.3 | 398 | Apache-2.0, Elasticsearch B.V. | 483 | 48, all also from other sources | 193 |
| Vale package `Joblint` 0.4.1 | 142 | MIT, errata.ai and Rowan Manning | 340 | 6 | 308 |
| Vale package `Openly` 0.4.6 | 133 | MIT, TestTheDocs | 192 | 15 | 51 |
| Vale package `PlainLanguage` 0.1.0, with `Std` 0.2.2 | 725 | MIT, errata.ai and Joseph Kato | 933 | 687 | 647 |

- `npm run rules` counts each entry and gave the same files twice. All 239 files of the seven Vale packages and the 30 files for AsciiDoc are in the coverage table.
- No ID disappeared. Seven IDs have another pattern: `en.write-good.so.a1d98908` got the exception "so as to". The others are a comma rule of Microsoft, and the rules of Microsoft and Google for "World Wide Web" and "OAuth". The reader now keeps two conditions in a row, and it drops a space at the end of an expression.
- English now has 12,679 rules (9,973 before). Three of the 2,706 new ones are code rules: `en.paragraph-length`, `en.mixed-quotes` and `en.readability-note`.
- 2,896 of the 2,952 entries have a rule. The other 56 have a reason: 50 read markup, 3 are spelling checks with a dictionary, and 3 need word classes.
- 2,101 English rules are on (1,619 before). No rule of a company source alone is on.
- The 58 bad sentences in the `tests` of the PlainLanguage files are the first examples in `rules/built/examples.json`. A test checks that the rules find each one.

### Findings

`node rules/report.js` ran on the 14 public texts of ttl-zjn.11, in the same revisions. It also ran on the 12 articles about software of ttl-zjn.22, as they were on this day. The 14 texts have 4,110 lines: 2,152 English and 1,958 German. The articles have 3,471. The texts were divided in another way than before, so only the two columns compare. All texts were deleted after the run.

| Measure | Before | After |
| --- | --- | --- |
| 14 texts, start settings | 2,833, 68.9 per 100 lines | 2,819, 68.6 per 100 lines |
| 14 texts, all rules on | 32,103, 781.1 per 100 lines | 34,604, 841.9 per 100 lines |
| 12 articles about software, start settings | 2,686, 77.4 per 100 lines | 2,686, 77.4 per 100 lines |
| 12 articles about software, all rules on | 18,458, 531.8 per 100 lines | 20,607, 593.7 per 100 lines |

- With the start settings, the new exceptions remove 274 findings of the passive voice (2,426 to 2,152). The new rules add about as many: "purchased" to "bought", "approximately" to "about", "capabilities" to "abilities".
- The most frequent new rules with all rules on are "coffee" as an unneeded extra in a job advert (Joblint), names such as "TechCrunch" (Red Hat) and the long dash (Red Hat).
- The agent that wrote the change read up to three places of each new finding with the start settings, and up to two places of each new finding with a replacement. The first version had these wrong buttons, and they are advice now:
  - "overcharging attempts" to "overcharging tries". "desires", "purchases" and "possessed" had the same fault
  - "demon" to "daemon", "urn" to "URN", and "Subversion" to "Sub-version"
  - "the winter and lower" to "the winter and earlier", and the same for "higher", "newer" and "older"
  - "in line with" to "inline with"
- The rules for a whole note are not in these numbers. Their tests are in `test/coderules.test.js`.

### Speed

`test/live/speed.live.js` in the desktop app, with the note of ttl-zjn.11. Each time is the median of 10 runs. All goals hold.

| Run | Start settings, 500 findings | All groups on, 2,395 findings |
| --- | --- | --- |
| A, LT alone: LT | 730 ms | 735 ms |
| B, both: LT | 734 ms | 749 ms |
| B, both: Prose, first and last finding | 329 and 361 ms | 345 and 454 ms |
| C, Prose alone, first and last finding | 321 and 355 ms | 338 and 445 ms |
| Longest task on the page while the note opens | None over 50 ms | None over 50 ms |
| C: longest block during "Check this note", median and worst run | 5 and 8 ms | 12 and 16 ms |
| C: the same at a quarter of the processor speed | 13 and 15 ms | 18 and 32 ms |

**Size.** The plugin has 2,239,968 of 5,242,880 bytes. It had 1,773,962 before.

**Live.** `npm run test:live` in the desktop app, on the hidden screen:

| Full run | Files that passed | Stop |
| --- | --- | --- |
| 1 | 1 | `own.live.js`: "WebSocket is not open: readyState 3 (CLOSED)". The app had ended |
| 2, with the plugin of this change | 11 of 11 | None |

- The cause of the stop in run 1 is not known. `npm test` and the build ran at the same time.
- Run 1 left the expressions of the test in the stored settings of Prose. They were removed, and no setting of Prose is stored, as before.

**Not proven:**

- The noise in real notes. Public articles are a sample.
- The rules for headings, mixed marks and the reading score of a note in the public texts. The report has no whole notes.
- That each of the 1,285 new rules with a button fits each sentence. Only a part of them gave a finding in the texts.
- The web client. Its test needs the owner's browser and did not run.

## text-cli (ttl-zjn.28, 2026-12-23)

Before the change, a German note could not get a finding for passive voice, noun style, stacked hedges or officialese such as "seitens".

| Source | Entries | Licence | Rules | On at first | Rules that no other source has |
| --- | --- | --- | --- | --- | --- |
| `text-cli` 0.7.0 | 30: 27 phrases and 3 checks | MIT, KLIXPERT | 30 | 1, the passive voice | 26 |

- `npm run rules` counts each entry and gave the same files twice. No ID disappeared, and no ID has another pattern. German now has 129 rules (103 before). Three of the 26 new ones are code rules.
- Each entry has a rule. "sehr", "selbstverständlich", "eigentlich" and "relativ" join rules of earlier sources, and these now have a message.
- A script compared the word lists in `src/coderules/de.js` with those of the source: 10 and 41 prefixes, 25 words that are no participle, 5 forms of "werden", 14 hedges, 33 common nouns and 4 nouns without an ending. None is missing.
- The test cases of `rules_de_test.go` are test cases here.

### Findings

`node rules/report.js` ran on the 14 public texts of ttl-zjn.11, in the same revisions, before and after the change. They have 7,701 lines: 4,497 English and 3,204 German. The texts were divided in another way than before, so only the two columns compare. All texts were deleted after the run.

| Measure | Before | After |
| --- | --- | --- |
| Start settings | 2,740, 35.6 per 100 lines | 3,290, 42.7 per 100 lines |
| All rules on | 34,037, 442.0 per 100 lines | 34,648, 449.9 per 100 lines |

- The 550 new findings with the start settings are all from `de.passive`: 17.2 per 100 German lines.
- The agent that wrote the change read the list of participles in these findings, with one place for each. About 15 are wrong: infinitives after "wird" and adjectives.
- With all rules on, the group "Weak and vague words" has 49 more findings and "Wordy phrases" 12 more.
- The report does not count rules for a whole note, so a script ran them on the 7 German texts. None reaches a limit. The share of nouns is at most about 4.4% (limit 6%), and that of hedges at most about 0.7% (limit 2.5%).

### Speed

`test/live/speed.live.js` in the desktop app, with the note of ttl-zjn.11. Each time is the median of 10 runs. All goals hold.

| Run | Start settings, 500 findings | All groups on, 2,395 findings |
| --- | --- | --- |
| A, LT alone: LT | 730 ms | 732 ms |
| B, both: LT | 733 ms | 748 ms |
| B, both: Prose, first and last finding | 327 and 361 ms | 342 and 453 ms |
| C, Prose alone, first and last finding | 321 and 358 ms | 337 and 442 ms |
| Longest task on the page while the note opens | None over 50 ms | None over 50 ms |
| C: longest block during "Check this note", median and worst run | 5 and 8 ms | 5 and 13 ms |
| C: the same at a quarter of the processor speed | 14 and 19 ms | 19 and 41 ms |

The note is English. In Node, noun style needed 3 to 28 ms for a whole German text of up to 145,000 characters, of which it reads the first 100,000.

**Size.** The plugin has 2,249,601 of 5,242,880 bytes. It had 2,239,968 before.

**Live.** `npm run test:live` in the desktop app, on the hidden screen:

| Full run | Files that passed | Stop |
| --- | --- | --- |
| 1 | 2 | `panel.live.js` expected the old message for "sehr". It now expects the one of `text-cli` |
| 2 | 11 of 11 | None |

- `speed.live.js` alone stopped in 3 of 3 runs with "Cannot read properties of null (reading 'getBoundingClientRect')" (ttl-zjn.59). The last commit without this change stopped in the same way in 1 of 1 run. In full run 2, the file passed. So the fault may depend on what ran before.

**Not proven:**

- The noise in real notes. Public articles are a sample.
- How useful noun style and hedges are: no public text reached a limit. Only the texts of the source do.
- The speed inside Thymer with a German note.
- The web client. Its test needs the owner's browser and did not run.

## remove-slop-skill (ttl-zjn.29, 2026-12-23)

Before the change, Prose had no rules for the signs of machine-written text.

| Source | Entries | Expressions | Checks | Entries with a reason | Rules that no other source has |
| --- | --- | --- | --- | --- | --- |
| `remove-slop-skill-de` | 48 | 276 | 17 | 5 | 288 |
| `remove-slop-skill-en` | 31 | 170 | 5 of the 17 | 0 | 170 |

- Both read `lexikon.json` at the commit `3006c5d5`. The licence is MIT. `NOTICE.md` holds the text.
- 16 German entries have no expression: 11 name a check, and 5 have the reason "It needs understanding of the text". Six forms have expressions and a check.
- `npm run rules` counts each entry and gave the same files twice. No ID disappeared, and no ID has another pattern. The neutral rules grew from 4 to 20, English from 12,679 to 12,849, German from 129 to 406.
- No expression failed the stress test, so none is rewritten and none is left out. All new rules are off at first.
- A script compared the word lists in `src/coderules/slop.js` with `lexikon.json` and with `slop.py`, which it read as text. All 10 lists are the same, except for a double word (`decision-list.md`).
- Each of the 17 checks has a test with a hit and a clean text in each of its languages.

### Findings

`node rules/report.js` ran on the 14 public texts of ttl-zjn.11, in the same revisions, before and after the change. They have 4,201 lines: 1,805 English and 2,396 German. The texts were divided in another way than for `text-cli`, so only the two columns compare. All texts were deleted after the run.

| Measure | Before | After |
| --- | --- | --- |
| Start settings | 3,148, 74.9 per 100 lines | 3,148, 74.9 per 100 lines |
| All rules on | 30,905, 735.7 per 100 lines | 32,809, 781.0 per 100 lines |
| Group "Machine-written text" | 0 | 1,181, 28.1 per 100 lines |
| Group of the signs | 230, 5.5 per 100 lines | 996, 23.7 per 100 lines |

The report does not count rules for a whole note. So a script ran only the new rules, with these included: 900 findings in English (49.9 per 100 lines) and 1,314 in German (54.8). The most frequent ones:

| Rule | English | German |
| --- | --- | --- |
| `any.artifact` | 1 | 554 |
| `any.dash` | 428 | 338 |
| `any.three-items` | 182 | 133 |
| `any.connector-start` | 22 | 42 |
| Expressions of `gespreizt` | 44 | 19 |
| Expressions of `correctio` | 32 | 33 |
| `any.short-sentences` | 27 | 26 |
| `any.short-lead-in` | 10 | 35 |

The agent that wrote the change read up to four places for each rule:

- `any.artifact`: the places are real invisible characters, mostly from templates of Wikivoyage.
- `any.dash` also marks the dash of a route or of opening hours, as the source does.
- `any.short-sentences` and `any.even-list` also mark lists of books and addresses.
- Expressions for metaphors also mark the literal use, such as "journey by train" and "harness his steed".
- `any.negation-run`, `any.brand-parade`, `any.same-start` and `any.even-rhythm` have no finding in these texts.

### Speed

`test/live/speed.live.js` in the desktop app, with the note of ttl-zjn.11, directly after `settings.live.js`. Each time is the median of 10 runs. All goals hold.

| Run | Start settings, 500 findings | All groups on, 2,396 findings |
| --- | --- | --- |
| A, LT alone: LT | 729 ms | 730 ms |
| B, both: LT | 734 ms | 757 ms |
| B, both: Prose, first and last finding | 328 and 365 ms | 349 and 500 ms |
| C, Prose alone, first and last finding | 324 and 358 ms | 347 and 497 ms |
| Longest task on the page while the note opens | None over 50 ms | None over 50 ms |
| C: longest block during "Check this note", median and worst run | 5 and 7 ms | 10 and 21 ms |
| C: the same at a quarter of the processor speed | 14 and 16 ms | 22 and 45 ms |

In Node, one run of all rules over the public texts, before and after:

| Language | Rules for lines | Rules for a note | Slowest note |
| --- | --- | --- | --- |
| English | 1,024 and 1,493 ms | 115 and 308 ms | 62 and 142 ms |
| German | 157 and 791 ms | 59 and 227 ms | 15 and 49 ms |

The checks for lines divide each line into sentences once, not once for each check. Without this, the new rules needed 782 and 921 ms for the lines, now 474 and 664 ms.

**Size.** The plugin has 2,391,920 of 5,242,880 bytes. It had 2,249,601 before.

**Live.** `npm run test:live` in the desktop app, on the hidden screen. No full run reached the end, but each of the 11 files passed once with this change:

| Run | Files that passed | Stop |
| --- | --- | --- |
| Full run 1 | 2 | `panel.live.js`: its paragraph "The cat was chased." is also a dramatic fragment. It is now longer |
| Full run 2 | 6 | `speed.live.js`: "Thymer did not create the line" (ttl-zjn.58) |
| The other files, each alone | 4 | `speed.live.js`: "Cannot read properties of null (reading 'getBoundingClientRect')" (ttl-zjn.59) |
| `settings.live.js` and `speed.live.js` | 2 | None |

**Not proven:**

- The noise in real notes. Public articles are a sample.
- How useful the limits are. No text written by a machine was in the sample.
- The speed inside Thymer with a German note, which runs 276 new expressions on each line.
- The web client. Its test needs the owner's browser and did not run.

## humanizer-de and klartext (ttl-zjn.30, 2026-12-23)

| Source | Entries | Expressions | Code rules | Entries with a reason | Rules that no other source has |
| --- | --- | --- | --- | --- | --- |
| `humanizer-de` | 72 | 40 | 20 | 14 | 43 |
| `klartext` | 36 | 23 | 6 | 4 | 12 |

- An entry is a numbered heading of `patterns.md` at the commit `0d6f4f9e`, or of `SKILL.md` at the commit `d000b739`. The reader takes only these headings. The rules are written by hand.
- `humanizer-de` is under CC BY-SA 4.0, its scripts are under MIT, and `klartext` is under MIT. `NOTICE.md` holds the texts. It says that the bundle as a whole can be used under GPL version 3 only.
- `npm run rules` counts 72 and 36 headings, 16,090 entries in all, and gave the same files twice. No ID disappeared, and no ID has another pattern. The German rules grew from 406 to 472: 52 expressions and 14 code rules. They are all off at first.
- 15 headings report through 8 rules that exist (see the design). `humanizer-de` 24 and 57 also have new rules. `any.artifact` now also finds more invisible characters.
- Each of the 90 headings with a rule has a test with the example of its row in the table. Each new expression and each new code rule also has a clean text.
- No rule failed the stress test.

### Findings

`node rules/report.js` ran on the 7 German public texts of ttl-zjn.11, in the same revisions, before and after the change. They have 2,683 lines. The texts were divided in another way than before, so only the two columns compare. The English rules did not change. All texts were deleted after the run.

| Measure | Before | After |
| --- | --- | --- |
| Start settings | 542, 20.2 per 100 lines | 542, 20.2 per 100 lines |
| All rules on | 3,447, 128.5 per 100 lines | 3,748, 139.7 per 100 lines |
| Group "Machine-written text" | 905, 33.7 per 100 lines | 1,214, 45.2 per 100 lines |

The report does not count rules for a whole note. So a script ran only the 66 new rules, each alone and with the headings, lists and bold text: 502 findings, 18.7 per 100 lines. The most frequent ones:

| Rule | Findings |
| --- | --- |
| `de.stiff-but` ("jedoch", "allerdings") | 106 |
| `de.abstract-word` | 57 |
| `de.chatbot-word` | 49 |
| `de.office-word` | 33 |
| `de.mixed-list-end` | 31 |
| `de.rhythm` | 28 |
| `de.dash-cluster` | 26 |

32 of the 66 rules have no finding in these texts. The agent that wrote the change read up to 26 marks for each of 17 rules. Two rules then changed:

- `de.false-range` also marked numbers in words ("von drei bis fünf") and "um bis zu". It went from 25 to 18 findings.
- `de.comparison-frame` also marked amounts ("mehr Elektrofahrräder als"). It went from 6 to 3.

False findings remain. `de.apostrophe` marks names such as "Wombat's". `de.mixed-list-end` marks lists of addresses and sources. `de.false-range` marks real ranges such as "von der Lehre bis zur Pensionierung".

**Paragraphs of the same length (`humanizer-de` 61).** The texts were also divided at their main headings, so each part is like a note. 43 of the 105 parts have 4 paragraphs or more.

| Form | Parts with a finding |
| --- | --- |
| As in the source | 7 |
| Without the paragraphs of one sentence | 6 |
| Only if each paragraph has 2 sentences or more | 3 |

The last form is in use (`decision-list.md`).

### Speed

`test/live/speed.live.js` in the desktop app, with the note of ttl-zjn.11, in the full run directly after `settings.live.js`. Each time is the median of 10 runs. All goals hold.

| Run | Start settings, 500 findings | All groups on, 2,396 findings |
| --- | --- | --- |
| A, LT alone: LT | 729 ms | 734 ms |
| B, both: LT | 734 ms | 752 ms |
| B, both: Prose, first and last finding | 329 and 363 ms | 349 and 496 ms |
| C, Prose alone, first and last finding | 323 and 359 ms | 356 and 525 ms |
| Longest task on the page while the note opens | None over 50 ms | None over 50 ms |
| C: longest block during "Check this note", median and worst run | 5 and 8 ms | 15 and 19 ms |
| C: the same at a quarter of the processor speed | 13 and 16 ms | 18 and 45 ms |

In Node, all rules over the German texts, as the median of 9 runs, before and after:

| Rules for lines | Rules for a note | Slowest note |
| --- | --- | --- |
| 780 and 1,037 ms | 243 and 403 ms | 54 and 88 ms |

Another program used one processor core during these runs.

**Size.** The plugin has 2,431,012 of 5,242,880 bytes. It had 2,391,920 before.

**Live.** `npm run test:live` in the desktop app, on the hidden screen. The full run reached the end, and all 11 files passed. Before it, `settings.live.js` and `speed.live.js` ran together three times. Each time, the first one passed and the second one stopped with "Thymer did not create the line" (ttl-zjn.58).

**Not proven:**

- The noise in real notes. Public articles are a sample. `de.cut-off` reports each note whose last paragraph has 4 words or more and no full stop. This can be frequent in real notes, and the articles have no such end.
- How useful the limits are. No text written by a machine was in the sample.
- The speed inside Thymer with a German note. The note of the speed test is in English, so it does not run the 66 new rules.
- The web client. Its test needs the owner's browser and did not run.

## slopless: phrases, templates and readability (ttl-zjn.32, 2026-12-23)

| Part of `slopless` 0.2.42 | Entries | Becomes |
| --- | --- | --- |
| Phrases of 17 lists | 1,733 | Word patterns, and 11 expressions with an exception for the whole sentence |
| Templates of 4 lists | 102 | 205 word patterns |
| Three readability formulas | 3 | The code rule `en.readability-slopless` |
| `generic-signposting` | 1 | 2 expressions. One frame is missing until ttl-zjn.33 |
| Rules that need word classes | 3 | A final reason |
| Code rules that do not exist yet | 51 | A reason that starts with "Not built yet" |

- `npm run rules` counts 1,893 entries of `slopless`, 17,982 different entries in all, and gave the same files twice. No ID disappeared, and no ID has another pattern. The English rules grew from 12,849 to 13,545. No rule failed the stress test.
- 1,582 rules hold an entry of `slopless`, and 696 of them have no other source: 682 word patterns, 13 expressions and 1 code rule. None of the 696 is on. 65 of the others were on before, because of their other sources.
- A script compared the 205 patterns of the templates with the source. They fit all 52,905 listed phrases and no other text.
- The same script put each of the 1,752 different texts without a slot into a sentence: the phrases, and 20 templates that have no slot. Each one gave a finding.
- Eight rules moved from the group "Company style guides" to another group, because `slopless` also has their phrase. They stay off.

### Findings

`node rules/report.js` ran on the 7 English public texts of ttl-zjn.11, in the same revisions, before and after the change. They have 4,901 lines and about 143,000 words. The texts were divided in another way than before, with list items as lines, so only the two columns compare. The German rules did not change. All texts were deleted after the run.

| Measure | Before | After |
| --- | --- | --- |
| Start settings | 2,996, 61.1 per 100 lines | 2,996, 61.1 per 100 lines |
| All rules on | 37,288, 760.8 per 100 lines | 37,288, 760.8 per 100 lines |
| Group "Machine-written text" | 566, 11.5 per 100 lines | 569, 11.6 per 100 lines |
| Group "Clichés and jargon" | 17, 0.3 per 100 lines | 20, 0.4 per 100 lines |

The total stays the same, because only one finding remains where two rules mark the same words. Alone, the 695 new rules for lines gave 18 findings, 0.4 per 100 lines. All were read. 7 of them mark a prohibited word, and 5 of these are "robust", "elevate" or "seamless" in "Walden", where they have their usual sense. "Please note that", "a growing body of evidence suggests" and "The goal is to" are as the source wants.

`en.readability-slopless` reported all 7 texts. It is off, as in the source.

### Speed

`test/live/speed.live.js` in the desktop app at commit edc291a, with the note of ttl-zjn.11. The file ran alone. Each time is the median of 10 runs. All goals hold.

| Run | Start settings, 500 findings | All groups on, 2,396 findings |
| --- | --- | --- |
| A, LT alone: LT | 729 ms | 736 ms |
| B, both: LT | 734 ms | 785 ms |
| B, both: Prose, first and last finding | 329 and 363 ms | 361 and 562 ms |
| C, Prose alone, first and last finding | 324 and 358 ms | 351 and 512 ms |
| Longest task on the page while the note opens | None over 50 ms | B: 62 ms. A and C: none over 50 ms |
| C: longest block during "Check this note", median and worst run | 5 and 9 ms | 12 and 53 ms |
| C: the same at a quarter of the processor speed | 13 and 18 ms | 30 and 91 ms |

| Goal | Start settings | All groups on |
| --- | --- | --- |
| The last finding of Prose comes no later than the last one of LT alone | Holds | Holds |
| Beside Prose, LT needs at most 10% longer | Holds, 0.7% | Holds, 6.7% |
| No task of Prose blocks the page for more than 50 ms (median) | Holds | Holds |
| Also at a quarter of the speed (median) | Holds | Holds |

These are the figures of the first of six runs: three alone, and three after `settings.live.js`. All goals held in all six. The computer had other work, with a load of about 10 to 13.

The four earlier tries stopped with "Thymer did not create the line" (ttl-zjn.58), before the test loaded the plugin. The test was wrong, not the rules: `createLineItem` can give null for a line that Thymer wrote.

In Node, all English rules over the 7 texts, as the median of 9 runs, before and after:

| Start of the engine | Rules for lines | Rules for a note | Slowest note |
| --- | --- | --- | --- |
| 19 and 21 ms | 2,920 and 3,006 ms | 302 and 372 ms | 103 and 111 ms |

Another program used the processor during these runs. An earlier run gave 2,595 and 2,791 ms for the lines.

**Size.** The plugin has 2,566,992 of 5,242,880 bytes. It had 2,431,012 before.

**Live.** `npm run test:live` in the desktop app, on the hidden screen. 10 of 11 files passed, but not in one run. The first full run stopped in `export.live.js` with "WebSocket is not open: readyState 3 (CLOSED)", the message of ttl-zjn.60. `npm test` ran at the same time. The second full run passed six files and then stopped in `speed.live.js`. The last four files ran in a run of their own and passed. After the fix of the test (ttl-zjn.58 and ttl-zjn.59), a full run passed all 11 files.

**Not proven:**

- The noise in real notes. Public articles are a sample, and no text written by a machine was in it.
- The web client. Its test needs the owner's browser and did not run.

## The reload that did not happen (ttl-zjn.55, 2026-12-23)

Live tests stopped by chance with "waited 15 seconds: the page and both plugins start again". The plugins were not slow: the page never loaded again.

Thymer 1.0.20 listens to `beforeunload` and refuses to leave the page while a change is not saved. The desktop app then drops `location.reload()` without a message. The browser engine asks the page only after a key or a click. `reload` in `test/live/panel.live.js` waited 10 seconds and asked for the reload once.

| Forced condition: the test writes to its scratch note while the reload comes | Result |
| --- | --- |
| Before the fix | Stops with the message above. The old page is still there with both plugins, and Thymer refused 1 reload |
| After the fix | Passes. The reload waits until the writes end |

In that test, Thymer also had unsaved changes in 487 of 1,600 samples before the extra writes began. So a fixed wait can always meet such a moment.

`reloadPage` in `test/live/plugin.js` now asks Thymer with the same event, and loads the page again only if Thymer agrees. All four reloads of the live tests use it.

**Live.** Seven of the 11 files pass in the desktop app on the hidden screen, in three runs. These include every file that loads the page again.

**Not proven:**

- One full run without a stop. The app ended three times, once in `panel.live.js` and twice in `speed.live.js`, with the message of ttl-zjn.60. So `speed`, `start`, `two-plugins` and `writer.live.js` have no complete result with this change.
- The web client. Its test needs the owner's browser and did not run.
## slopless: code rules, first half (ttl-zjn.33, 2026-12-23)

`src/coderules/slopless.js` has 26 code rules. 25 report one entry each. The other one is the missing frame of `generic-signposting`. 26 temporary reasons are left, all for ttl-zjn.34.

- `npm run rules` counts 17,982 different entries, as before, and gave the same files twice. No ID disappeared, and no ID has another pattern. The English rules grew from 13,545 to 13,571. No rule failed the stress test. The last run came after the last change of the code.
- All 26 rules are off at first, because their groups are not in `defaultOn`.
- Each rule has test cases with a hit and with clean text. All cases failed before the code existed. The source has no tests and did not run, so no script compared the rules with it.

### Findings

`node rules/report.js` ran on the 7 English public texts of ttl-zjn.11, before and after the change: the 4 articles of Wikipedia, the 2 of Wikivoyage and "Walden", this time complete. They have 2,870 lines with text and about 167,000 words. The texts were divided in another way than before, so only the two columns compare. All texts were deleted after the run.

| Measure | Before | After |
| --- | --- | --- |
| Start settings | 3,676, 128.1 per 100 lines | 3,676, 128.1 per 100 lines |
| All rules on | 46,338, 1,614.6 per 100 lines | 48,019, 1,673.1 per 100 lines |
| Group "Machine-written text" | 381, 13.3 per 100 lines | 1,279, 44.6 per 100 lines |
| Group "signs" | 910, 31.7 per 100 lines | 1,401, 48.8 per 100 lines |
| Group "length" | 6,494, 226.3 per 100 lines | 6,786, 236.4 per 100 lines |

The new rules alone, in the same texts. The report does not count rules for a note, so a script counted them with each text as one note:

| Rule | Findings |
| --- | --- |
| `en.smart-quotes` | 574 |
| `en.em-dashes` | 452 |
| `en.word-repetition` | 296 |
| `en.paragraph-sentences` | 292 |
| `en.exclamation-density` | 38 |
| `en.hedge-stacking` | 26 |
| `en.actually-overuse` (note) | 13 |
| `en.negation-reframe` (note) | 6 |
| `en.hidden-unicode-controls`, `en.llm-vocabulary-density`, `en.summative-closer` | 1 each |
| The other 15 | None |

Four rules give 96% of the new findings for lines: curly marks, dashes, repeated words and long paragraphs. These are frequent in good text too. The six findings of `en.negation-reframe` were read. All are in "Walden". Each one denies a thing before it states another one, in the usual style of the author.

**Size.** The plugin has 2,620,518 of 5,242,880 bytes. It had 2,566,992 before.

**Not proven:**

- How well the rules find machine-written text. No such text was in the sample, and 15 rules found nothing in it.
- `en.sentence-case` in public texts. The files have no heading levels.
- The speed inside Thymer. No live test ran.

## The web tests and the tabs of the owner (ttl-zjn.56, 2026-12-23, Thorium 159)

The web tests now start Thorium with a profile of its own. A throwaway home directory with a normal profile of several windows and tabs stood in for the owner. The runner's own command ran there on port 9333, and a hash covered all 881 files of the normal profile:

| Run | Normal profile |
| --- | --- |
| Own profile, closed as usual | Not one byte changed |
| Own profile, killed | Not one byte changed |
| Without the own profile, as before (control) | Changed |

**Not proven:** the web tests with the new profile, because nobody has signed in to Thymer there yet. The runner then prints `NOT TESTED web`.
## slopless: code rules, second half (ttl-zjn.34, 2026-12-23)

`src/coderules/slopless.js` has 26 more code rules, 52 in all. No temporary reason is left. Of `slopless`, only the three entries that need word classes have a reason.

- `npm run rules` counts 17,982 different entries, as before, and gave the same files twice. No ID disappeared, and no ID has another pattern. The English rules grew from 13,571 to 13,597. No rule failed the stress test.
- All 26 rules are off at first, because their groups are not in `defaultOn`. The coverage table has all eight rules of `textlint-guard`.
- Each rule has test cases with a hit and with clean text. All cases failed before the code existed. The source has no tests and did not run.
- `requiredTerms`, `recommendedTerms` and `recommendedCount` are in the settings. With empty lists, their rules report nothing.
- **Templates of `en.semantic-thinness`:** a second matcher, written after the code of the source, read the 36 pattern files directly. It agreed with the expressions of the rule for all 23,436 texts, and 7,145 of them were hits. The source also names 194 good and 133 bad examples. 21 of the first get no finding and 15 of the second get one. The code of the source does not use these examples. Some fit no template, some have two sentences, and in others a word such as "when" excuses the sentence.

### Findings

`node rules/report.js` ran on the same 7 English public texts as for the first half, but they were divided in another way. They have 2,743 lines with text and about 183,000 words. For "Before", the function of the report got the rules of the first half. All texts were deleted after the run.

| Measure | Before | After |
| --- | --- | --- |
| Start settings | 3,804, 138.7 per 100 lines | 3,804, 138.7 per 100 lines |
| All rules on | 51,784, 1,887.9 per 100 lines | 51,943, 1,893.7 per 100 lines |
| Group "Machine-written text" | 1,549, 56.5 per 100 lines | 1,708, 62.3 per 100 lines |
| Group "terms" | 49, 1.8 per 100 lines | 49, 1.8 per 100 lines |

The new rules alone, in the same texts. The report does not count rules for a note, so a script counted them with each text as one note:

| Rule | Findings |
| --- | --- |
| `en.fragment-stacking` | 98 |
| `en.softening-language` | 26 |
| `en.body-action-density` | 9 |
| `en.uncited-authority` | 7 |
| `en.triple-sentence-repeat` | 5 |
| `en.universalizing-claims`, `en.repeated-sentence-starts` | 4 each |
| `en.perception-verb-density`, `en.demonstrative-emphasis` (note) | 3 each |
| `en.boilerplate-framing` | 2 |
| `en.empty-beat` | 1 |
| The other 15 | None |

All 98 findings of `en.fragment-stacking` are false: 92 are in the lists of references of Wikipedia, and 6 in the accounts of "Walden". The rule found nothing in ordinary prose. `en.body-action-density` also counts "heart" in "heart disease" and "turn" in "a turn", as the source does.

**Size.** The plugin has 2,718,807 of 5,242,880 bytes. It had 2,620,518 before. The lists of `en.semantic-thinness` are about half of the difference.

**Not proven:**

- How well the rules find machine-written text. No such text was in the sample, and 15 rules found nothing in it. Two of these only wait for the terms of the user.
- How often `en.fragment-stacking` misses a stack that the source finds with its language library.
- The settings for the terms and the speed inside Thymer. No live test ran. The first use of `en.semantic-thinness` needs about 80 ms in Node, because it makes its expressions then.

## LanguageTool, German (ttl-zjn.35, 2026-12-23)

`rules/readers/languagetool.js` reads `style.xml` and `grammar.xml` of LanguageTool for both languages. This ticket includes only the German files. The groups are "LanguageTool: style" and "LanguageTool: grammar".

| File | Rules in the file | Pass their own examples, prototype | Pass their own examples, now |
| --- | --- | --- | --- |
| `style.xml` | 512 | 342 | 356 |
| `grammar.xml` | 4,718 | 2,258 | 2,289 |
| Both | 5,230 | 2,600 | 2,645 |

`npm run rules` finds all 5,230 entries. The 2,645 entries give 2,643 rules, because two pairs are equal. LanguageTool has 2,515 of them on by default, and these have the mark `lt`. 2,492 are on in Prose. The other 23 with the mark have no replacement.

**Differences from the prototype.** In the groups with fewer rules than in the prototype, 15 rules of `grammar.xml` are missing:

| Number | Why |
| --- | --- |
| 9 | Prose skips text that looks like an address, a file or a number with a unit, such as "Dr.med.", "OpenOffice.org" or "2.OG" |
| 3 | The replacement is not safe at this place, such as "Groß" before "/Kleinschreibung" |
| 2 | The replacement needs the skipped words. The prototype left them out of it |
| 1 | The expression has `(?i)` in the middle |

More rules pass in other groups, 46 in `grammar.xml` and 14 in `style.xml`. The main causes are that an absent word no longer leaves two spaces, and that the reader understands `no="0"`, needless escapes and `(?i)` in a replacement.

**The other 2,585 entries** have a reason in `rules/built/coverage.json`:

| Reason | Entries |
| --- | --- |
| It needs word classes | 2,401 |
| It uses `<filter>`, which is Java code | 78 |
| It fails an example of LanguageTool | 71 |
| It repeats another word of its pattern | 8 |
| JavaScript cannot read its expression in the same way | 6 |
| Its replacement needs the skipped words | 6 |
| It names a position that does not exist | 4 |
| It marks a part of an expression | 3 |
| Its replacement needs word forms | 2 |
| Negation or exception inside `<or>`, `<and>`, negated exception | 2 each |

**English, only as a test of the reader.** It read all 6,107 English entries without a stop, and about 1,920 rules passed. ttl-zjn.36 includes them.

### Findings

`node rules/report.js` ran on five German Wikipedia texts: Berlin, Goethe, Klimawandel, Eisenbahn and Kaffee. They have 1,694 lines with text and about 67,000 words. "Before" is the report with the last commit. The texts were deleted after the run.

| Measure | Before | After |
| --- | --- | --- |
| Start settings | 471, 27.8 per 100 lines | 547, 32.3 per 100 lines |
| All rules on | 2,191, 129.3 per 100 lines | 2,320, 137.0 per 100 lines |
| Group "LanguageTool: style" | None | 73, 4.3 per 100 lines |
| Group "LanguageTool: grammar" | None | 58, 3.4 per 100 lines |

39 of the new findings at the start settings are formulas such as "CO2", which should be "CO₂". Most others prefer one of two correct spellings, such as "infrage" for "in Frage" or "Fantasie" for "Phantasie". Some report old spelling in quotations of Goethe.

**Size.** The plugin has 3,758,870 of 5,242,880 bytes. It had 2,718,807 before.

**Speed in Node.** The start settings for German need about 510 to 570 ms for the 1,694 lines, and needed about 140 to 160 ms before. No rule failed the stress test, so no rule needed a second test alone.

**English rules with another pattern.** 12 rules of `terminology` and `proselint` now name the start of a sentence with `at`, because it has its own position. The ID stays the same.

**Not proven:**

- The speed inside Thymer. The live speed test runs in ttl-zjn.36 and ttl-zjn.38.
- How often the rules miss a mistake that LanguageTool finds. Only its own examples ran, and LanguageTool itself did not run.

## LanguageTool, English (ttl-zjn.36, 2026-12-23)

The English files are two sources, `languagetool-en-grammar` and `languagetool-en-style`. So a change of `rules/sources.json` alone can remove `grammar.xml`. One compilation without this source passed. The build now skips no source, and a test requires this.

| File | Rules in the file | Pass their own examples, prototype | Pass their own examples, now |
| --- | --- | --- | --- |
| `grammar.xml` | 5,572 | 1,668 | 1,649 |
| `style.xml` | 535 | 271 | 271 |
| Both | 6,107 | 1,939 | 1,920 |

`npm run rules` finds all 6,107 entries. The 1,920 entries give 1,917 rules: 1,836 new ones, and 81 that other sources already had. LanguageTool has 1,763 of them on by default, and these have the mark `lt`. 23 of these have no replacement, so they are off in Prose.

**Differences from the prototype.** 37 rules are missing, in the groups with fewer rules than in the prototype:

| Number | Why |
| --- | --- |
| 22 | Prose changes no part of a name or title of three or more words with a capital, such as "Papa New Guinea" |
| 4 | The replacement is not safe before the rest of a contraction, such as "it it’s" |
| 4 | An exception needs the space before a word, which the prototype did not read |
| 3 | Prose skips text that looks like an address or a number with a unit, such as "B.Sc" |
| 2 | The replacement needs a spelling check |
| 2 | The replacement needs the skipped words |

18 more rules pass in other groups. `PROFANITY_XML` drops out only for the word whose replacement gives "a African American". Its rules for other words pass their examples.

**The other 4,187 entries** have a reason in `rules/built/coverage.json`:

| Reason | Entries |
| --- | --- |
| It needs word classes | 3,984 |
| It fails an example of LanguageTool | 79 |
| It uses `<filter>`, which is Java code | 71 |
| Its replacement needs word forms | 10 |
| It counts its matches in the whole text | 8 |
| JavaScript cannot read its expression in the same way | 7 |
| It repeats another word of its pattern | 6 |
| It has an exception about a space | 5 |
| It names a position that does not exist | 4 |
| Negation or exception inside `<or>`; `<and>` | 3 each |
| Spelling check for the replacement; skipped words; a mark inside an expression | 2 each |
| It has a negated exception | 1 |

**A mistake in the reader.** It lost the text of a word that stands after an `<exception>`. So `SUPERIOR_THAN`, which should find "superior than", reported each "than" and passed its own examples. In the five texts below, it gave 99 false findings. The reader is corrected and has a test. 25 English and 3 German words have this form, and no German rule changed.

### Findings

`node rules/report.js` ran on five English Wikipedia texts: Berlin, Coffee, Climate change, Rail transport and William Shakespeare. They have 860 lines with text and about 48,000 words. "Before" uses the rules of the last commit. The texts were deleted after the run.

| Measure | Before | After |
| --- | --- | --- |
| Start settings | 1,158, 134.7 per 100 lines | 1,165, 135.5 per 100 lines |
| All rules on | 10,328, 1,200.9 per 100 lines | 10,343, 1,202.7 per 100 lines |
| Group "LanguageTool: grammar", all rules on | None | 4, 0.5 per 100 lines |
| Group "LanguageTool: style", all rules on | None | 21, 2.4 per 100 lines |

One finding is wrong: "larger than Plato and than St. Augustine" gets "then". The others prefer a shorter or another form, such as "whether" for "as to whether".

**Size.** The plugin has 4,407,970 of 5,242,880 bytes. It had 3,758,870 before.

**Speed in Node.** The start settings for English need about 110 to 115 ms for the 860 lines, and needed about 90 to 95 ms before. Each group ran alone, once, and each number includes about 30 to 40 ms for the words and sentences. "LanguageTool: grammar" needs 65 ms with 1,579 rules, and "LanguageTool: style" needs 36 ms with 127 rules. German did not change.

**Slow rules.** `lt.en.GERMAN_QUOTES.3` needs 110 to 120 ms and `lt.en.UNIT_SPACE.3` needs 100 to 110 ms, also alone. Both have a reason in `slow`, because they are slow only on a line of 5,000 opening quotation marks or digits.

**Not proven:**

- The speed inside Thymer.
- How often the rules miss a mistake that LanguageTool finds. LanguageTool itself did not run.

## Speed with the LanguageTool rules and the panel fix (ttl-zjn.36, ttl-zjn.67)

`test/live/speed.live.js` in the desktop app at commit 1d3c608, one run alone, with the note of ttl-zjn.11. Each time is the median of 10 runs. All goals hold.

| Run | Start settings, 500 findings | All groups on, 2,396 findings |
| --- | --- | --- |
| A, LT alone: LT | 734 ms | 733 ms |
| B, both: LT | 738 ms | 776 ms |
| Prose alone, first and last finding | 329 and 358 ms | 348 and 629 ms |
| Longest task on the page while the note opens | None over 50 ms | None over 50 ms |
| Longest block during "Check this note", median and worst run | 5 and 13 ms | 12 and 28 ms |
| The same at a quarter of the processor speed | 18 and 29 ms | 30 and 44 ms |

At 2bc807e, one run with all groups on had tasks of 348 ms (both) and 311 ms (Prose alone), and Prose ended after LT alone (768 and 734 ms). The cause was not the new rules. The panel removed list items one by one (ttl-zjn.66), and each removal made the browser update about 2,400 underline ranges.

## The full trial with all sources (ttl-zjn.38, 2026-12-23)

There is one workspace, and no note collection was named. So the live numbers come from the desktop app with this workspace, and the noise numbers from public texts. No note of the owner was read. The web client was `NOT TESTED`.

### Noise limit (G13)

`node rules/report.js` ran on 26 public texts with 7,810 lines (5,358 English, 2,452 German) and about 314,000 words. A line is a paragraph, a list item or a heading. The texts were deleted after the run.

- The 12 articles of Wikipedia and Wikivoyage of ttl-zjn.11, in the same revisions.
- The 12 articles about software of ttl-zjn.22, in the revisions of 2026-12-23.
- "Walden" and "Die Verwandlung", complete.

**The limit is 5 findings per 100 lines of the language, over all texts together.** Four rules were above it. They are off at first, and stay in the plugin. No other rule changed.

| Rule | Findings | Per 100 lines | Without the two books |
| --- | --- | --- | --- |
| `en.passive` | 2,524 | 47.1 | 32.1 |
| `de.passive` | 535 | 21.8 | 20.7 |
| `en.it-is` | 458 | 8.5 | 2.7 |
| `lt.en.EN_ELLIPSIS.2` | 374 | 7.0 | 0.1 |
| `en.very`, stays on | 179 | 3.3 | 1.1 |
| `en.however`, stays on | 145 | 2.7 | 2.2 |
| `en.there-is`, stays on | 132 | 2.5 | 1.2 |

The lines are shorter than in ttl-zjn.11, so `en.very`, `en.there-is` and `en.there-are` are now below the limit. In "Walden" alone they give 21.9, 12.8 and 7.7.

| Measure | Before the limit | After |
| --- | --- | --- |
| Start settings | 7,330, 93.9 per 100 lines | 3,439, 44.0 per 100 lines |
| All rules on | 68,689, 879.5 per 100 lines | The same |
| Findings in the correct sentences of LanguageTool | 4,780, in 3,857 of 18,145 | 2,453, in 2,116 of 18,145 |

### Correct example sentences of LanguageTool

`rules/report.js` now also runs the rules that are on over all correct example sentences of the three LanguageTool files, 18,145 different ones, and lists the hits by rule. 477 rules have hits. 151 of them are LanguageTool rules, with 266 hits: each one passes its own examples, but not those of all other rules. The rest is advice on style, which does not claim a mistake. The most frequent rules:

| Rule | Hits |
| --- | --- |
| `en.very` | 182 |
| `en.there-are` | 159 |
| `en.there-is` | 115 |
| `any.unmatched-pair` | 97 |
| `en.however`, `en.forward` | 73 each |
| `any.repeated-word` | 62 |
| `lt.en.EN_ELLIPSIS.1` | 55 |
| `en.currently`, `en.type`, `en.provide` | 32 each |

Each other rule has at most 31. The command above prints the whole list.

### Size and speed

- **Size (G10).** The plugin has 4,412,505 of 5,242,880 bytes.
- **Speed (G4).** All goals hold at commit 1d3c608, with the start settings (500 findings) and with all groups on (2,396 findings), also at a quarter of the processor speed. The numbers stand in the section above. The rules did not change after it, except for this limit, which only takes findings away.
- **Panel and underlines with all groups on.** The same run measures them inside Thymer, because its panel is open and it draws the underlines: at most 12 ms, and 30 ms at a quarter of the speed, as medians. `settings.live.js` measures the list of all rules in the settings.

### Each goal and each journey

"Live" is the full run of `npm run test:live` in the desktop app at commit d3e6b11: all 11 files passed. "Node" is `npm test` after this change. The limit changes the findings in the notes of `panel.live.js`, `speed.live.js`, `writer.live.js` and `two-plugins.live.js`, so these four need one more run.

| Goal or journey | Test | Result |
| --- | --- | --- |
| G1 full coverage | Node: `compile.test.js`; `npm run rules` twice | Pass. 29,319 different entries, each with a rule or a reason. No source is skipped, and both runs gave the same files |
| G2 one finding per problem | Node: `engine.test.js` | Pass |
| G3 no network request | Node: `plugin.test.js`, `bundle.test.js` | Pass |
| G4 not slower than LT | Live: `speed.live.js` | Pass at 1d3c608 |
| G5 no change without a click | Node: `plugin.test.js`; live: `panel.live.js` | Pass |
| G6 fix all and revert | Node: `writer.test.js`; live: `writer.live.js` | Pass |
| G7 settings | Node: `store.test.js`, `view.test.js`, `engine.test.js`; live: `settings.live.js`, `own.live.js`, `export.live.js` | Pass |
| G8 both plugins on one word | Live: `two-plugins.live.js` | Pass |
| G9 one language per note | Node: `checker.test.js`; live: `panel.live.js` | Pass |
| G10 small install | Node: `bundle.test.js`; `npm run build` | Pass |
| G11 LanguageTool rules | Node: `plugin.test.js`; live: `two-plugins.live.js` | Pass |
| G12 independent of LT | Node: `plugin.test.js`; live: `panel.live.js` | Pass with LT in the trash. A Thymer where LT was never installed is on the decision list |
| G13 quiet at the start | `rules/report.js` and the limit above | Pass: no rule that is on is above the limit. Not measured on notes |
| CUJ 1 fix one finding | Node: `plugin.test.js`; live: `writer.live.js` | Pass |
| CUJ 2 fix all of a rule, then revert | Node: `plugin.test.js`; live: `writer.live.js` | Pass |
| CUJ 3 quiet a finding | Live: `quiet.live.js` | Pass |
| CUJ 4 work beside LT | Live: `two-plugins.live.js` | Pass |
| CUJ 5 a broken setting | Node: `plugin.test.js` | Pass |
| CUJ 6 write in German | Node: `plugin.test.js`; live: `panel.live.js` | Pass |
| CUJ 7 correct the language | Node: `plugin.test.js`; live: `panel.live.js` | Pass |
| CUJ 8 write without LT | Node: `plugin.test.js`; live: `two-plugins.live.js` | Pass |

**Not proven:**

- The noise in real notes, and in a second workspace.
- The rules for the whole note. A `.txt` file has no headings, so the report leaves them out.
- The web client with this bundle.

### Live rerun on the bundle of the trial (b218fcf)

`panel.live.js`, `speed.live.js`, `writer.live.js` and `two-plugins.live.js` passed, one run. With the start settings (350 findings), all four speed goals hold. With all groups on (2,396 findings), the last finding of Prose came at 812 ms and that of LanguageTool alone at 736 ms, LanguageTool needed 823 ms beside Prose (12% longer), and one task took 98 ms. The two runs before, at 1d3c608 and d3e6b11, held all goals. The engine and the panel did not change since d3e6b11; only two rules are off at first, and this run turns them on. The computer had other work (load 9 to 12). The cause of the slower run is not proven. The point stands in `decision-list.md`.
