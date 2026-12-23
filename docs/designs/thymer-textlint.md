# Local prose checker for Thymer (thymer-textlint)

* **Author:** davdittrich
* **Status:** Proposed, revision 11
* **Date:** 2026-12-22

---

## Overview

`thymer-textlint` is a public plugin for Thymer, where it has the name "Prose". Thymer is a note app that stores each note as a tree of typed lines. The plugin finds style problems in notes and helps the user fix them. It checks the text on the user's device and sends no note text anywhere. It works without other plugins. It also works beside the separate plugin `thymer-languagetool`, called LT below, which many users will not have.

The plugin supports English and German. Each note has one language.

The plugin also applies style and grammar rules of LanguageTool. It takes the rules that need only the text and pass all their own examples: 4,539 of 11,337 in the prototype. While LT is active, this plugin does not use the rules that LanguageTool also reports by default.

Terms:

- **Source:** a linter, package or word list that supplies rules to this plugin.
- **Source entry:** one item of a source: one list entry, one LanguageTool rule, one Vale rule entry, or one check written as code.
- **Rule:** one pattern or one small function, for example `en.in-order-to`. It has one or more source entries and a stable ID.
- **Group:** a set of rules with a common title, for example "Wordy phrases". The user can enable or disable a rule or a whole group.
- **Finding:** one reported problem. A finding with a replacement that the plugin can write is a **fix**. Every other finding is **advice**.
- **Overlap:** two findings overlap if they share at least one character.
- **Panel and editor panel:** the panel is the view of this plugin with the list of findings. An editor panel is a part of the Thymer window that shows a note.
- **Card:** the small window that opens when the user points at an underline.
- **Segment:** a part of a line with one format or type, for example plain text, bold text or a link.
- **Neutral rule:** a rule for both languages, for example the check for an unmatched bracket.
- **Mark `lt`:** the sign of a rule that LanguageTool also reports by default.
- **Underline:** the mark under a finding. The CSS Custom Highlight API of the browser draws it and does not change the page. Each highlight has a name.
- **Trial, prototype, stage:** a trial is one of T1 to T6 in [Open Questions](#open-questions). The prototype is the finished experiment in `docs/trial/`, removed after commit c54204f. `git show c54204f:docs/trial/<file>` shows a file. A stage is one step of the [Order of work](#order-of-work).
- **Owner:** the author of this plugin, who decides the open points.
- **LT is active:** LT runs in the same Thymer window. A missing key or a server error does not change that. LT is not active if it is not installed or is disabled.

## The Problem

**We know of no local style checker for Thymer.** LT checks grammar, spelling and some style. It sends the text to a server and needs a LanguageTool key. Without LT, Thymer does not check grammar or style.

**The available linters do not reach Thymer notes.** The Sublime Text linters check files in Sublime Text. `textlint-guard` checks files that Claude, an AI assistant, writes.

**The source linters repeat each other.** For example, `write-good`, `rousseau`, Writing Style and two Vale packages each have a check for a repeated word.

**Each source finds problems that the others miss.** In a measurement with the English list of GNU Diction 1.11, the other sources flagged 31% of its 660 active entries completely and 24% in part. So they left up to 45% unmarked ([measurement](../probe-results.md#gnu-diction-against-the-other-sources)). Version 1.14, which this plugin uses, has 702 entries. No such measurement exists for German.

## Goals

| # | Goal | Check |
| --- | --- | --- |
| G1 | Full coverage of the sources below | Every source entry is part of a rule or has a recorded reason, such as a failed example. The build fails if an entry has neither. A second count checks the number of entries. A test fails if a named source is missing |
| G2 | One problem gives one finding | A text with known overlaps gives one finding per problem |
| G3 | No network request while checking | The findings are the same with a blocked network |
| G4 | Not slower than LT | See the speed goal below |
| G5 | No text change without a click | Opening, checking and closing a note write nothing |
| G6 | One click applies all fixes of a rule or a group, and one click reverts them. The plugin keeps the last 20 fix actions for this | On 100 lines with several fixes each, during simulated typing, no typed text is lost. The counts equal the text in the note. Writes without an answer have their own count |
| G7 | The user controls the rules | The user can change rules, groups and limits, and add phrases, phrases with `*` and regular expressions. Settings survive a reload and an update, and one file exports and imports them |
| G8 | Both plugins work on one word | Both underlines are visible. The cards never cover each other or the word |
| G9 | Each note is checked in one language | A German note gives no finding from an English rule, and the reverse. The panel shows the language. The user's choice survives a reload. If the language is undecided and the setting is "Ask", only neutral rules report |
| G10 | Small install | JavaScript, CSS and configuration together stay under Thymer's limit of 5 MiB. The build prints the size and fails above the limit |
| G11 | LanguageTool rules fill the gap | With LT off, a test text gives the findings of the bundled LanguageTool rules. With LT on, none of the rules marked `lt` reports. The change needs no reload |
| G12 | Independent of LT | In a Thymer where LT was never installed, the plugin installs, starts and passes all journeys that do not need LT. No message asks for LT |
| G13 | Quiet at the start | T3 counts the findings per 100 lines on a few real notes with the start settings, by rule. The implementing agent applies a limit from these numbers and puts it on the [decision list](#decision-list). A rule above the limit is off by default and stays in the plugin |

**Speed goal (G4).** Three runs use the same 500-line note, each with the median of 10. The note contains 25 mistakes that LT reports. The test prints the number of findings of this plugin. It does the three runs twice: with the start settings, and with all groups on. LT's server is part of its time, so the test answers LT's requests locally after a fixed 200 ms. This also uses none of the owner's LanguageTool quota.

- **A:** LT alone.
- **B:** both plugins.
- **C:** this plugin alone, with its LanguageTool rules on.

The goal holds if:

- in B and C, the last finding of this plugin appears no later than the last finding of LT in A
- in B, LT needs at most 10% longer than in A
- in B and C, no task of this plugin blocks the page for more than 50 ms, also at a quarter of the processor speed

**Many computers.** The owner's rule: each change for speed must be independent of the computer that it was measured on, because the plugin runs on many different ones. So a change must do less work, or adapt to the speed that the plugin measures where it runs. A number tuned on one computer is no reason for a change.

### Sources

`rules/sources.json` records the address, version and licence of each source. [From each source to the rules](#from-each-source-to-the-rules) gives the conversion. [`docs/research-2026-12-22.md`](../research-2026-12-22.md) links the licences. [`docs/research-sources-en.md`](../research-sources-en.md) and [`docs/research-sources-de.md`](../research-sources-de.md) describe the files of each source. [`docs/research-sources-decisions.md`](../research-sources-decisions.md) compares the sources where they differ.

**English and neutral**

- Linters that Sublime Text plugins use: `write-good` (wordy style), proselint (advice from style guides), Writing Style (weak words and passive voice), `alex` (considerate language) and GNU Diction (wordy phrases, English list).
- [`textlint-guard`](https://github.com/davdittrich/textlint-guard), all eight rules: `max-comma`, `no-empty-section`, `no-unmatched-pair`, `terminology`, `stop-words`, `slopless`, `rousseau` and `write-good`. They also cover SublimeLinter-contrib-textlint, because textlint has no rules of its own.
- `slopless` (patterns of machine-written English): the 77 rules that its preset `everything` names, version 0.2.42. Three of them are off in the preset and stay off here.
- Packages for the linter Vale. Company style guides: Microsoft, Google, Red Hat and Elastic. Others: Joblint (job adverts), Openly (general style) and PlainLanguage. PlainLanguage takes three rules from the base package `Std` (MIT), so that is included too.
- Smaller lists: `retext-simplify`, `hedges`, `fillers` and the word list of plainlanguage.gov.

**German**

- GNU Diction, German list, 78 entries. Entries in the old spelling also get the current one.
- `text-cli`: passive voice, noun style, filler words, stacked hedges and officialese.
- `weasel-words-german`: vague words.
- `remove-slop-skill`, `humanizer-de` and `klartext`: patterns of machine-written German. The coverage table names all 72 headings of `humanizer-de`. Most become rules, and some get a reason. `remove-slop-skill` also has English expressions, and this plugin includes them.

**LanguageTool, both languages:** the rules that need only the text. The prototype in `docs/trial/` gave these numbers:

| Rules | German: in the file | fit the format | pass all own examples | English: in the file | fit the format | pass all own examples |
| --- | --- | --- | --- | --- | --- | --- |
| Style | 512 | 365 | 342 | 535 | 280 | 271 |
| Grammar | 4,718 | 2,364 | 2,258 | 5,572 | 1,735 | 1,668 |

A rule ships only if it passes all its own examples.

### Which rules are on by default

A rule is on by default if all these conditions hold. They apply to code rules too:

1. It offers a replacement, or its group is on the list `defaultOn` in `rules/decisions.json`. The build uses the proposed groups. They stand on the [decision list](#decision-list), with the numbers of T3 for all sources. Candidates are unmatched brackets, repeated words, passive voice and empty sections. All other advice is off at first.
2. At least one of its sources is not a company package (Microsoft, Google, Red Hat, Elastic).
3. If LanguageTool is its only source, LanguageTool has it on by default.

G13 can disable more rules. [Groups and messages](#groups-and-messages) proposes the groups for the list.

## Non-Goals

| Left out of version 1 | Reason | Reconsidered when |
| --- | --- | --- |
| Installing rule packages inside Thymer | Foreign code could read the page, including a stored LanguageTool key | Thymer isolates plugin code |
| Loading rules from the network | Rules must work without a network and must not change without the user's action | The owner changes this |
| textlint as the engine | It expects Markdown and adds work per check. This plugin has its own version of the code rules of `slopless` | The owner chooses it after the list of stage 5e |
| A numeric score | The report by rule meets the request | Users ask for it |
| Other languages, or two languages in one note | Each further language needs its own sources. A language per line needs a detection that is safe for short lines | The owner changes this |
| LanguageTool rules with word-class data or Java code, and its spelling check | They need dictionaries or a rewrite. Users without LT do not get these checks | The owner asks for one that fits G4 and G10 |
| Fixes in note titles | LT once lost the text of a title. Findings in titles appear in the panel without a fix button | Users ask for it |
| Tests on a real phone | T5 checks a small window with the touch input of the Chrome debugger. The card opens on a tap in the word, as in LT, and the panel works with touch | A user reports a problem |

A spelling list inside a named source, as in proselint, ships as ordinary rules (G1).

## Open Questions

| Trial | Question | Passes when | If not |
| --- | --- | --- | --- |
| T1 | Can Thymer run a Web Worker from plugin code, on the desktop and on the web? | A worker from a Blob URL starts, answers and stops on both | Work stops and the owner decides. The second choice is an engine on the page that works in short pieces, without the user's regular expressions |
| T2 | Can each source be used under its licence? | Each source has a licence that GPL-3.0-or-later accepts. The research of 2026-12-22 found a licence for each. One point is open: text of "After the Deadline" in two sources has no confirmed version. Stage 0 repeats the check at the fixed version and collects the missing notices for the word lists of `write-good`. [Licences](#licences) lists three decided points | The source stays in the build and goes on the decision list, because nothing is public before version 1.0 |
| T3 | Does the rule set stay within G4 and G10, and how many findings does it give? | The limits hold. The report lists the surviving rules per source, the rules that only this source has, and the findings per 100 lines on a few real notes. From stage 6 on, all rules that are on by default also run over LanguageTool's correct example sentences, and the report lists the hits by rule. T3 also measures the panel with all groups on. For each rule with a replacement, the report shows up to three pairs of text before and after. They come from `rules/built/examples.json`. For a rule without examples there, the report writes the fix into the sentence "We know that … is here." `rules/report.js` writes the report | The owner sees the numbers before anyone removes a rule |
| T4 | Is the writer safe? **T4a:** single fixes. **T4b:** many lines | T4a: the revert restores a fix that emptied a bold part, and one that took a space from a neighbouring segment. An edit from a second browser during the wait is not lost. T4b: during typing, no typed character is lost, and the counts equal the text. T4b also tests if the second reading after 500 ms is late enough | T4a: version 1.0 has no fix buttons. T4b: version 1.0 has no bulk action |
| T5 | Are two underlines and two cards on one word usable in Thymer? | At the middle, top and bottom of the window, no card covers the other or the word, and the buttons react (tested in stage 3, when the card gets them). The same holds if our underline is longer than LT's, if LT's finding arrives while our card is open, and with touch input in a small window | Our card stays closed while LT's is open, and the panel is used |
| T6 | Does the highlight `lt-issue` show whether LT is active? | The name exists only while LT runs | "Automatic" then keeps the rules on, and the user can choose "Always off". The point goes on the decision list. Only the switch for LT depends on it. A new release of LT could give a clear signal |

The prototype met the conditions of T1 and T5 that a page outside Thymer can test ([`docs/probe-results.md`](../probe-results.md)). The Thymer documentation says nothing about workers, so both need the test inside Thymer.

## Critical User Journeys (CUJs)

### CUJ 1: fix one finding

* **Given** an English note with "in order to"
* **When** the user points at the underlined words and clicks the replacement
* **Then** "in order to" becomes "to", and no other text changes

### CUJ 2: fix every finding of one rule, then revert

* **Given** a note with twelve lines that contain "utilize"
* **When** the user clicks `Replace 12 x "utilize" with "use"` in the panel
* **Then** each line is written once, and a message gives the applied and skipped counts
* **And when** the user clicks "Revert last change"
* **Then** each line that nobody edited since has its old text again

### CUJ 3: quiet a rule or a finding

* **Given** a note with a finding
* **When** the user chooses "Ignore here", "Always allow this word" or "Turn off this rule"
* **Then** the finding disappears and does not return after a reload

### CUJ 4: work beside LT

* **Given** both plugins mark the same word
* **When** the user points at it
* **Then** both underlines are visible, and both cards can be read and clicked

### CUJ 5: a broken setting

* **Given** one unreadable entry in the stored settings
* **When** the plugin starts
* **Then** it resets only that entry and says so

### CUJ 6: write in German

* **Given** a German note that meets the conditions in [Note language](#note-language)
* **When** the user opens it
* **Then** the panel shows "German", and only German and neutral rules report

### CUJ 7: correct the note language

* **Given** a short German note that the plugin took for English
* **When** the user selects "German" in the panel
* **Then** the findings change to German, also after a reload

### CUJ 8: write without LT

* **Given** a mistake that a bundled LanguageTool rule finds, and LT not active
* **When** the user opens the note
* **Then** this plugin underlines the mistake and offers the replacement
* **And when** the user enables LT
* **Then** this plugin stops its rules that LanguageTool also reports by default, and its other findings stay

## Technical Plan (Architecture)

### The main idea

The engine answers like a LanguageTool server: position, length, message, replacements and rule. LT already contains tested code that turns such an answer into underlines, a hover card and a safe fix. This plugin uses that code. So it needs no new code for the format of findings, for positions and for the behaviour of a card. Its card has its own content and style.

A test on 2026-12-22 ran the released code of LT 0.2.0, unchanged, with a small local engine. It ran in Node with stand-ins for Thymer:

| Text | Result of the existing code |
| --- | --- |
| "in order to" in one segment | Underline and fix |
| "in **order** to" across three segments | Finding without a fix |
| "in order to" after a link | Underline and fix, and the link stays as it was |
| "utilize" in the title | Finding without a fix |

The build takes this code from LT's public repository at a fixed version and puts it into `dist/plugin.js`. Users therefore do not need LT.

### Parts

```text
BUILD TIME     sources --> readers --> compiler --> rule files, coverage table, notices

ON THE PAGE    Thymer <--> plugin.js <--> checker <--> worker client <--> WORKER
                 ^          |     |                                       engine + rules
                 |          |     +--> panel, underlines, card
               writer <-----+                    |
                 ^                               | click
                 +-------------------------------+

               The store stands beside plugin.js and keeps the settings.
```

| Part | What callers know | What it hides |
| --- | --- | --- |
| Compiler | Sources in, rule files out, or an error | Formats, merging, coverage, notices |
| Words | Text in, sentences and words out | What a word and a sentence end are |
| Engine | Lines in, matches out | Index, patterns, exceptions, overlaps |
| Worker client | `check(request)` returns the answer. Null means that none came, or that the settings changed. An expression of the user is never the cause | Start, time limit, restart, a user's expression that hangs, and the second attempt without it |
| Language | Texts in, `en`, `de` or null out | Word lists and threshold |
| Checker | Tell it that a note was opened, edited or closed | Delays, changed lines, batches, outdated answers, lines that fail, the decision about the language, hidden findings, the text of a fix |
| Writer | `apply(changes)` returns counts, the changes that undo it, and the changes of a note that is not open | Waiting for a pause, comparing, one write per line |
| Store | Read and write one entry | Damaged entries, full storage, export and import |
| `plugin.js` | Nothing calls it | All calls to Thymer |

Only `plugin.js`, the panel, the underlines and the card touch Thymer or the page. Node tests run the rest.

### Which text is checked

- **Lines:** only lines whose record is the open note. Thymer also returns embedded lines of other notes, and the plugin does not check those, as LT does not (LT's `plugin.js:367-368`).
- **Line types:** text, task, heading, quote, lists and table cells, as in LT's `proseLines`. The checker skips code blocks and everything under them.
- **Links, references, dates, inline code, hashtags, icons and mentions:** the engine sees the text `<seg/>` in their place, and no rule matches it. [Words and sentences](#words-and-sentences) has the details.
- **Match across two segments:** the panel lists it, without underline and fix.
- **Title:** the panel lists the findings, without underline and fix. The title does not count for the language.
- **When:** the user opens a note or edits an open one. The first edit starts a wait of 1,000 ms, and later edits do not restart it. Edits from another device count too, because the text stays on this device. LT ignores them, because it would send another person's text to a server.

### Rules and the compiler

A rule is a sequence of words, an expression for a line, or a small function. All three give the same kind of finding.

**Words.** The compiler sends the words of each source through the same function as the text of a note. So a pattern and a note always have the same words, and a source cannot bring its own idea of a word.

**Merging.** Two rules are equal if they have the same language, pattern, exceptions, marked part and case setting. If upper and lower case do not matter, the compiler compares the pattern in lower case. Equal rules become one. The merged rule takes its ID and group from its first source, and its message and replacement from the first source that has a replacement. The order of the sources is that of `rules/sources.json`: sorted by stage, and inside a stage in the order of the table in [From each source to the rules](#from-each-source-to-the-rules). So a later stage never moves a rule of an earlier stage to another group.

**Overlaps in the text.** Two findings on the same characters count as one problem, and the engine keeps one. Word patterns, `line` rules and own patterns take part. The engine sorts the findings of a line by these keys:

1. own patterns first
2. fixes before advice
3. the longer match
4. the earlier position
5. the order of the rules: the file of the note's language, then `any.json`, and inside a file by source and entry

It then takes each finding that overlaps none it already took. In a chain of A, B and C where A wins over B, both A and C stay.

Rules written as code are never removed this way, because they report other problems. A sentence that is hard to read can also contain a wordy phrase. If both mark the same word, the card shows the shorter finding, and the panel shows both. At equal length the card shows the one with a fix, because the checker passes findings with a fix first.

Each problem that needs code has one function. A person decides that a word pattern reports the same problem as a function, and adds its entry to `from` in `rules/manual/`. The pattern is then not a rule of its own, so the plugin reports passive voice once.

**Coverage without a second list.** Each rule names its source entries. The compiler compares these names with the entries that the readers found. A missing entry stops the build, unless it has a reason. A name in `from` that no reader found also stops the build. The reason comes from the reader, for example "needs word-class data", or from `rules/decisions.json`. The coverage table is a printout of this comparison, so nobody maintains it by hand.

This comparison cannot see what a reader overlooks. So each source has a field `count`: the number of its entries, with duplicates, found once by another way. An example is the number of `<rule>` elements in the file. The build stops if the reader finds another number. A list that only serves a check, such as the participles of the passive voice, is part of that check and is not counted. All reasons written by hand stand on the decision list.

**Examples.** LanguageTool ships example sentences. A rule ships only if all its own examples pass. The coverage table names the others.

**One mark for LT.** A rule gets the mark `lt` if one entry in its `from` list is a LanguageTool rule that is on by default. If a rule of another source has an equal pattern, the merged rule gets the mark too. For a code rule, the entry in `rules/manual/` sets the mark. The table in [Rules written as code](#rules-written-as-code) shows it. All marked rules are off while LT is active. This removes the overlap where both plugins use the same pattern. Two different patterns on the same words can still give a finding in each plugin.

**Slow rules.** A line that the plugin checks has at most 5,000 characters. The compiler runs three tests on lines of that length without a sentence end, in a separate thread:

- each regular expression alone, on texts that repeat its characters
- each complete rule with its `not` patterns through the real engine, on texts that repeat its words
- each code rule, on the same texts, and for the scope `note` on a note of 500 such lines

A rule that needs over 100 ms stops the build, unless `slow` in `rules/decisions.json` names it. The build never drops such a rule by itself, so a slow computer cannot change the rule files. Other programs can slow the test, so the implementer first runs it again alone. In one run beside a heavy program, two rules that normally pass needed 130 ms. In the prototype, the first two tests passed for all 4,429 word rules and 792 expressions of LanguageTool in 8 seconds. They also reported both controls, which are two rules that are slow on purpose.

### Engine and worker

The engine runs in a Web Worker, a background thread of the browser. So a check does not run on the thread that handles typing. T1 shows that Thymer allows this, and G4 measures the effect.

- **Index:** a rule runs on a sentence only if the sentence contains a word of its cheapest required position. [Rule format](#rule-format) defines the cost.
- **One pass for exceptions:** the engine runs the `not` patterns of a rule once per sentence, not once per match. For a pattern with a gap without a limit, it remembers where the rest did not fit. Before this change, about 40 rules needed 0.1 to over 2 seconds on the lines of the stress test. After it, none needed 100 ms.
- **Only changed lines:** the checker keeps the findings of each line of an open note with the segments that it checked. It sends a line again only if LT's `segmentsEqual` says that the segments changed. After a change of the language or of a setting, it sends all lines. The checker checks all lines of a newly opened note.
- **Fixed configuration:** the worker gets its settings once, at the start. A changed rule setting ends it, and the next request starts a new one.
- **Languages:** the rules are text in the bundle, and the page sends them with the settings. The worker reads a language at the first request for it.
- **Batches:** the checker sends 20 lines, then 200 at a time, and waits for each answer. The lines go in the order of the note, so an opened note gets its first findings at the top. A batch also ends at 100,000 characters. On a slow computer it ends earlier, at the characters that the worker reads in 2 seconds by the measure of the batch before, but never below 5,000. So it stays below the time limit of the worker on each computer. If the note changed meanwhile, the checker starts the note again. Rules for the whole note run after the last batch, at each check. T3 checks both numbers.
- **Kept findings:** the card and the underlines recognise a finding by its object. So the checker keeps the old object if ID, text, line text, message and replacements are equal. This matters for the rules for the whole note and after a changed setting, because both give new objects. The findings of a line stay until its new answer arrives. So an open card stays open while the user edits another line. The prototype showed this, and a control run without kept objects closed the card.
- **Long lines:** the plugin does not check a line above 5,000 characters, and the panel names it.
- **Rule error:** the worker does not use the rule again until its next start and reports the ID. The panel names it.

**Start.** A worker starts only when a request needs one. So a worker that fails at its start does not start again and again. In the older prototype, it started 200 times in 0.6 seconds without any request.

**Rest.** A worker without a request for five minutes ends, because it holds about 85 MB. The first edit after that starts it again, so it reads the rules during the pause before the check. A worker in which a rule failed stays, because only it knows that the rule is off.

**No answer.** There is one path for a hang and a crash. The worker stops, or an answer takes over 5 seconds. The worker client then ends the worker and returns null. Only one request runs at a time, for all open notes.

A changed setting also ends an open request with null. So after each answer, also null and also for the empty request below, the checker first tests whether this check is still current. If it is not, the checker ignores the answer. Otherwise it acts on null:

1. It sends an empty request. If this gets no answer either, the worker is broken. The check stops, and the panel says so. The next edit, "Check this note" or a changed setting tries again.
2. If the empty request gets an answer, a line is the cause. The checker sends the lines of the failed batch one by one.
3. The checker adds a line that fails alone to a list of skipped texts, and the panel names it. The checker does not send the same text again, also not from another line. After three such lines, the check stops, so a note full of them costs about 20 seconds. The next check goes on with the lines after them.
4. If the rules for the whole note fail, the checker omits them until the next `refresh`, and the panel says so.

"Check this note" checks all open notes, because one worker serves them all. It and each changed rule setting end the worker and call `refresh`, which clears the list. "Ignore here" and "Always allow this word" only filter the findings. They start no worker.

**A user's expression that hangs:** the worker names it before it runs. If one was running, the client removes it from the configuration and sends the same request to a new worker. So several expressions that hang cost one time limit each, and the checker never blames a line for them. The client reports each expression once. `plugin.js` saves it as off until the user edits it, and the panel names it. An expression that JavaScript cannot read is off in the same way.

In the prototype in Chromium, one line that always hangs cost two time limits once. The next check took 27 ms ([results](../probe-results.md#prototype-for-revision-9-2026-12-22)). All other lines kept their findings.

Measured in Node on one core of an AMD Ryzen 9 9950X3D, with 500 lines ([results](../probe-results.md#speed)):

| Measure | German | English |
| --- | --- | --- |
| LanguageTool rules only: first check | 114 to 161 ms | 43 to 55 ms |
| LanguageTool rules only: one line, median | 0.21 to 0.30 ms | 0.08 to 0.10 ms |
| LanguageTool rules only: longest line | 1.6 to 3.9 ms | 1.1 to 1.8 ms |
| First experiment, with an older engine and 6,000 simulated phrases more: first check | 493 ms | 400 ms |
| First experiment: memory | 18 MB | 13 MB |

The passing LanguageTool rules take 1.41 MB. T3 measures inside Thymer.

### Note language

`detect` counts common short words of both languages in the whole note. The language with more hits wins if its own hits are at least 10% of all words. A very common word of a neighbour language, such as "niet" or "ikke", and a word with a letter that English and German do not have each take one hit away. Otherwise, also in a tie, the note is undecided: only neutral rules run, and the panel asks. The checker decides in this order:

1. the user's choice, which is saved. The choice "Automatic" removes it
2. the result that it kept. It keeps one until the note closes or `refresh` runs, for example through "Check this note"
3. the result of `detect`
4. the setting for undecided notes

The checker keeps a result of `detect` only if the note has at least 80 characters of text, as LT does (`checker.js:7`). So an English heading does not decide the language of a German note. It never keeps a result of the setting. Before `detect` counts, it removes each `<seg/>`.

These numbers come from a measurement with LanguageTool's examples and Wikipedia text in six other languages:

| Method | One German sentence: right, wrong | One English sentence: right, wrong | 20 French sentences: wrong | 20 Swedish sentences: wrong |
| --- | --- | --- | --- | --- |
| Simple majority | 92.0%, 0.8% | 94.6%, 0.0% | 91.3% | 87.5% |
| At least 5 words, and twice as many (revision 5) | 8.8%, 0.0% | 21.2%, 0.0% | 65.2% | 58.3% |
| **Majority, and 15% of all words** | 90.0%, 0.8% | 91.5%, 0.0% | 0.0% | 0.0% |

`detect` still takes a single sentence in another language for English or German in up to 5.6% of cases. With 20 sentences, this happened for none of the six languages. The user can correct it in the panel.

Ticket ttl-zjn.141 replaced the share of 15% with longer word lists, 10%, and the words that count against a text. A second measurement compared both, with 6,837 English sentences and their German versions, and with 1,586 to 7,447 sentences in each of twelve other languages. They come from the translation files of the installed programs. The table shows how often `detect` named a language:

| Text | English, right | German, right | Danish | Norwegian | Dutch | Finnish | The other eight, at most |
| --- | --- | --- | --- | --- | --- | --- | --- |
| One sentence, before | 84.2% | 91.9% | 20.6% | 13.9% | 6.1% | 4.0% | 4.2% |
| One sentence, now | 95.3% | 97.0% | 6.6% | 6.9% | 6.5% | 7.7% | 4.4% |
| Eight sentences, before | 95.3% | 98.9% | 6.5% | 1.0% | 0.2% | 0.3% | 0.1% |
| Eight sentences, now | 99.4% | 99.8% | 0.4% | 0.0% | 0.0% | 0.3% | 0.0% |

**Setting "Language for undecided notes":** "Ask" (first value), "English" or "German". It helps with short notes such as a shopping list. With "English", the English rules also check an undecided German list.

### Beside LT

- **Detection:** LT registers the highlight `lt-issue` when it starts and removes it when it stops. Without `CSS.highlights` in the browser, LT registers nothing, and LT then counts as not active. This plugin checks for that name every 2 seconds, which is one lookup in a list. If the answer changed, it checks the open notes again. This covers a late start, a stop and a reload of LT.
- **Without LT:** the name never exists, so the LanguageTool rules stay on. The rest of this section has no effect.
- **Notice:** if rules are off because LT is active, the panel says "Rules that LanguageTool also reports are off, because LT is active", and names the settings as the place to change it.
- **Setting "Rules that LanguageTool also reports":** "Automatic", "Always on" or "Always off". It covers exactly the rules with the mark `lt`. "Always off" has the same effect as an active LT.
- **Limit:** the name does not show whether LT checks this note. Excluded collections, a stopped check and a missing key look like normal operation. LT's server can also use another version of the rules, and the user can disable a rule in LT. In all these cases a finding can be missing. The setting "Always on" prevents this, and the user guide says so.
- **Cards:** our card opens 50 ms after LT's. If a card of LT is open at that moment, ours opens on the other side of the word. If that side has less than 120 pixels, our card stays closed, and the panel shows the finding. Our card keeps its side while it is open. If a card of LT appears while ours is open, ours closes. It opens again on the other side at the next movement of the pointer. The prototype tested the middle, top and bottom of three window heights, an LT underline inside a longer one of ours, and a late finding of LT. The cards did not cover each other or the word.
- **Redraws:** when our card opens or closes, both plugins redraw their underlines. LT's card causes no redraw. In a test page with 500 lines, one redraw took 0.2 ms with 25 findings and 4.9 ms with 5,000. At a quarter of the processor speed, the longest took 21 ms ([results](../probe-results.md#prototype-for-revision-8-2026-12-22)). The browser also spends time on each range of a highlight in each frame after a change of the page, also on ranges that nobody sees. In Thymer, at a quarter of the processor speed, this took 30 to 70 ms with 550 to 1,565 findings ([results](../probe-results.md#fix-all-findings-of-a-rule-or-group-t4b-ttl-zjn15-2026-12-22-thymer-1020)). So `plugin.js` gives the browser only the ranges at most one window height above or below the window, and updates them after a scroll, a new window size and a redraw. The card stays open, and it finds every word as before.
- **Panel:** our panel draws inside a shadow root, as in the prototype. LT's code does not see changes there, so a new count in the panel makes neither plugin redraw. The styles of the page do not reach into a shadow root either, so the panel brings its own ([Bundle](#bundle)).

### Writing fixes

A **change** holds a line, its expected segments, its new segments and the number of findings it fixes. The checker plans changes from the chosen findings and from the segments that it checked last. The writer knows only one operation. The panel shows "Waiting for a pause in typing" meanwhile:

1. Wait until 1,500 ms have passed since the last key press and the last edit of the line. Thymer reports no edit during continuous typing, so the key press is necessary.
2. Read the line. If a key was pressed meanwhile, repeat from step 1.
3. If the line is gone or its segments differ from the expected ones, skip the line.
4. Write the new segments once.
5. After the last line, wait 500 ms. Then wait until Thymer has reported each write with `lineitem.updated`, or until 15 seconds pass without a new report. With messages that were 150 ms late, the reports of 100 lines took 70 seconds longer than the writes. Then read each written line again. In a test of LT, Thymer reported success for a write during typing, and the editor then replaced the text.

**A write can replace an edit** that another client makes in the same instant, because the SDK has no write with a condition. Thymer then reports that edit first and the write after it. If the line has the new text at the end, the message starts with the loss, and also appears as a message of 5 seconds. The revert list then holds the replaced text instead of the old one, so "Revert last change" brings it back. A revert that replaces something keeps that text on the list in the same way ([results](../probe-results.md#a-write-that-replaces-an-edit-ttl-zjn51-2026-12-22-thymer-1020)).

Only a line that is gone or has another text drops its change for good. Every other change that did not work comes back as `kept` and counts as skipped, and a revert puts it back on its list. A closed note or a read or write without an answer ends the list, so no second 15-second wait follows. A rejected read, a line without segments, or a refused write keeps its change, and the list goes on. A write that ends with an error can have changed the line. So it counts as unknown, its old text goes on the revert list, and the list goes on. The second reading stops at the first read without an answer. An unread line keeps its change, and its replaced edit goes on the list too. A deleted line in an open note is only skipped. If the writer returned it as `kept`, it would be on the revert list again after each click and block all older lists.

| Answer to the write | Counted as | On the revert list |
| --- | --- | --- |
| Success, Thymer reports the write, and the line has the new text at the second reading | Applied | Yes |
| Success, but the line has another text at the second reading, or Thymer does not report the write, and 15 seconds pass without another report | Unknown | Yes |
| Refused | Skipped | Only for a revert |
| An error | Unknown. The rest of the list goes on | Yes |
| None within 15 seconds, as in LT | Unknown. The message says that the fix may not have applied. The rest of the list is not tried | Yes |

All counts are numbers of findings, not lines. The writer handles one call after another, so two clicks never write from the same old text. After each call the checker checks the note at once, which refreshes the findings of the changed lines.

The wait, the comparison and the time limit follow the tested code of LT (LT's `plugin.js:410-473`). A single fix is a change of one line. A bulk fix is a list of changes. The revert is the same list with expected and new segments swapped, so it needs no code of its own and has the same protection.

The page keeps the revert lists of the last 20 fix actions in memory. An action that changed nothing adds no list, so a double-click on "Fix all" does no harm. A revert adds no list either.

"Revert last change" takes the newest list of an open note. So a closed note keeps its list and does not block an older one. If the note closes during the revert, the lines of this note stay on the list. The button is disabled if no open note has a list, while a revert runs, and for 500 ms after it. LT guards its status bar item against a double-click in the same way (LT's `plugin.js:14`).

Several fixes in one line are applied from the last position to the first, so earlier positions stay valid. A bulk action takes only findings that the engine marks with `shortMessage: 'first'`: the rule has exactly one text as a replacement, or the others only follow from the first one. A text that did not fit the sentence still counts, so "a terminating byte" never becomes "a stopping byte" without a choice. It skips and counts the others and overlapping fixes: of two that overlap, the later one is made. It also makes only the later one of two fixes if one of them deletes a word and no letter or digit stands between them. The engine judged each fix with the old words around it, so "an extremely approximate value" would become "an rough value". A second click then fixes the rest.

**A fix that deletes a word:** the finding covers only the word. The checker knows the segments, so it completes the text:

- It removes one space, the first that exists in this order:
  1. before the word in the same segment
  2. after the word in the same segment
  3. at the end of the previous segment
  4. at the start of the next segment
- At the start of a sentence, the next word gets a capital letter if the deleted word had one: "Actually this works." becomes "This works." If that word is in a link, there is no fix.

**When a replacement is not safe:** the engine leaves the replacement out, and the finding is advice. This holds for all patterns, also for those of the user:

- **Only an adverb can go.** A deletion is safe only for a short list of adverbs in the engine, such as "very" and "currently". Any other phrase can hold a part that its sentence needs. "It is late." would become "Late.", and "We procure tools." would become "We tools." A source that brings another adverb to delete adds it to the list. Until then, the finding is advice.
- **An adverb stays if a word beside it needs it.** This is a word that joins two parts, such as "and" or "as", a word of degree, such as "too" or "much", and "not". "They mean it literally and figuratively" would become "They mean it and figuratively", and "not very hot" would become "not hot".
- **A deleted word needs a neighbour.** Deleting is safe only if a word follows directly, or if a word stands directly before and no comma, semicolon or colon follows. Links count as words. "Basically, we go." would become ", we go." Without this rule, the prototype also wrote "It works,." and "It works ()."
- **"a" and "an" must still fit.** In an English note, the word before can be "a" or "an". Then the first sound must stay the same kind, vowel or consonant. For a deleted word, the next word counts. "an approximate value" would become "an rough value", and "an extremely good tool" would become "an good tool". The sound comes from the first letters and a short list of exceptions such as "hour", "useful" and "one". A word that is not on the list can still be wrong.
- **German has no such check.** A replacement with another gender or ending can need another article. T3 puts such pairs on the decision list.

Ctrl+Z does not undo a plugin write reliably, so the message refers to the revert button. In [a test of LT](https://github.com/davdittrich/thymer-languagetool/blob/v0.2.0/docs/probe-results.md), it removed the typed text and the fix together. The user guide says so. After a write, the caret keeps its column and can stand in other text.

### Panel and settings

```text
English v          14 findings
[Revert last change in "Meeting notes"]

Wordy phrases  9   [Fix all 9]   [off | RECOMMENDED | all]
  "utilize"  6    [Replace 6 x "utilize" with "use"]  [...]
  "in order to"  3   [Replace 3 x "in order to" with "to"]  [...]
Passive voice  3   (advice)      [off | RECOMMENDED | all]
  "was written by"   go to line
Empty section  2   (advice)      [off | RECOMMENDED | all]

> Turned off  2
    Clichés and jargon           [OFF | recommended | all]
    "very"  in Weak and vague words                [Turn on]
```

- **"Turned off"** is a closed list at the end. It holds each rule and group that the user disabled. In the sketch, capital letters show the present state of a group. A rule has the button "Turn on". While its group is off, this button is disabled and says "Group is off".
- `[...]` holds "Turn off this rule" and, per finding, "Ignore here" and "Always allow this word". The card shows the same actions as buttons, without a menu, because LT's code closes the card after a click on any button. A finding on a whole sentence, section or note does not offer "Always allow this word". The engine removes overlaps before the checker hides a finding. So the same words do not get a new underline right after "Ignore here".
- The panel shows the note that had the focus last, as LT does. The list "Language" acts on this note.
- The findings of a group appear in the order of the note. A group shows at most 100 findings, and a button shows 100 more. "Fix all" still includes all findings of the group. The button for a rule stands at the first finding of the rule. Both buttons appear only if at least two findings have this mark, and their number counts only these.
- A redraw keeps the elements of a group whose findings, title and state did not change, and does not move them. Before, the layout of the whole list blocked the page several times during one check.
- A second tab holds:
  - all groups and rules with a search field. Groups start closed, and a list shows at most 100 rules at a time. The worker sends the list of rules, so the page does not read the rule files
  - the limits, own words and patterns, and the allowed words
  - the setting "Rules that LanguageTool also reports", the language for undecided notes, the colour of the underlines, and the update notice
  - the ignored findings, the newest 100 of them, each with the button "Show again". The button "Show all ignored findings again" removes all dismissals
  - export and import
- The settings tab and an import refuse a pattern that the engine cannot use, and say why. Examples are an expression that JavaScript cannot read, `\W` inside brackets, and `*` alone.
- A group has three states: "off", "recommended" (each rule as delivered) and "all". The settings store them as `false`, no entry and `true`. A rule that the user enabled or disabled keeps its own entry, except that "off" for its group always wins.
- The status is one of: "Off" (the user stopped the check), "Undecided language", "Checking" (also while the first check of an opened note waits), or the number of findings. The check of a small edit does not show "Checking", so the status does not flicker while the user types. An error text and the message of the last action stand in one element at the top, which stays in view and in both tabs.
- Commands: "Prose: Check this note", "Prose: Open panel" and "Prose: Turn checking on or off". All actions work with the keyboard. While checking is off, the button "Check this note" is disabled, and the command only says that checking is off.
- All texts from sources go into the page as text, never as HTML.
- If the browser cannot draw underlines or cards, the panel works alone.

### Updates and privacy

- Rules change only with a plugin update. Thymer's "Plugins → Check for updates" installs it on request.
- An optional notice at startup reads the version in `https://raw.githubusercontent.com/davdittrich/thymer-textlint/main/thymer-plugin.json` and shows a message if it is newer than the installed one. A version is three numbers with dots. The plugin compares them as numbers, from left to right, and ignores any other form. The notice is off at first and sends no note data. If the request fails, nothing happens. The setting counts from the next start. The request names no page, because the address of a page can hold the ID of a note. The browser still adds the origin of the page, so GitHub sees the address of the account.

### Licences

The plugin is under GPL-3.0-or-later. The licence lets it include GNU Diction (GPL-3.0-or-later) and LanguageTool's rules (LGPL-2.1-or-later). The reused LT code is MIT. The compiler writes `NOTICE.md` from `rules/sources.json`, with the copyright lines and licence texts of each source. Some sources need several, such as `slopless`, `humanizer-de`, Elastic, PlainLanguage and `write-good`. A source without a notice stops the build. `dist/plugin.js` starts with a comment that names the licence and the address of `NOTICE.md`, because an installed copy holds no other file. T2 decides whether the notices themselves must be in the bundle.

All named sources state a licence. The owner decided these special points on 2026-12-22:

| Point | Fact | Decision |
| --- | --- | --- |
| Text of "After the Deadline" in two sources: the English grammar rules of LanguageTool, and the list `redundancy/after-the-deadline` of proselint with 361 entries | LanguageTool publishes its file under LGPL-2.1-or-later. The header says that some rules come from "After the Deadline" under the "GNU GPL", without a version. That project's own files name version 2. The rules are not marked one by one. proselint publishes its list under BSD. A text under version 2 only does not fit into this bundle | Include both and name the origin in `NOTICE.md`, with the header of LanguageTool. Ask the LanguageTool project in stage 0, before proselint arrives in stage 5c. The owner decides whether version 1.0 waits for the answer |
| Pattern catalogue of `humanizer-de` | Creative Commons BY-SA 4.0. Only a script of the same source is under MIT. The catalogue can go into GPL version 3 only, not into later versions | Include the catalogue. A person writes its rules by hand, and the coverage table names all 72 headings. `NOTICE.md` then says that the bundle as a whole can be used under GPL version 3 only. The plugin's own code stays under version 3 or later |
| Word list of `stop-words` | MIT, but its page names a book and a blog article as sources | Include it, and name the sources in `NOTICE.md` |

## Risks

| Risk | Effect | Protection |
| --- | --- | --- |
| T1 or T6 fails | The architecture or the switch for LT does not work | Stage 0 tests both before any other work |
| T2 finds a licence problem | A source must go | Stage 0 checks all sources. The source goes on the decision list, and version 1.0 waits for the owner's answer |
| T3 shows that the set is too slow, too large or too noisy | G4, G10 or G13 fails | T3 runs from stage 1 on. The owner sees the numbers before anyone removes a rule |
| T5 fails | The cards cannot be used together | Our card stays closed while LT's is open, and the panel is used |
| The bundle is too large (G10) | The release stops | Estimate before the merge of equal rules: 19,000 rules at 123 bytes and 1.41 MB of LanguageTool rules give 3.8 MB. This counts 205 rules for the templates of `slopless`, 915 phrases of `retext-equality` and 446 expressions of `remove-slop-skill`. JavaScript and CSS come on top, and the limit is 5.24 MB. The build prints the size each time. Stage 0 tests a bundle just under the limit. Above it, the owner decides which source to remove |
| The answer about "After the Deadline" is negative | The English grammar rules of LanguageTool and one list of proselint cannot stay | The next build omits `en/grammar.xml`, which is a source of its own, and gives the list `redundancy/after-the-deadline` a reason in `rules/decisions.json`. Both are data changes |
| A replacement gives wrong text | Wrong text after a click | The engine leaves out a replacement that is not safe ([Writing fixes](#writing-fixes)). T3 lists pairs of text before and after, and the owner sees them before version 1.0 |
| A fix lands in another note or on newer text | Lost text | Filter for the own note, comparison before the write, T4a and T4b |
| False findings | The user loses trust | In the prototype, 0.0% to 2.0% of LanguageTool's correct examples gave one, depending on the file. This was before the step that removes each rule with such an example. The numbers hold only for LanguageTool's rules. For the other sources: T3 and G13 |
| A pattern hangs | No findings | Stress test in the build, time limit, the line is skipped, and the user's pattern stays off |
| LT is active but does not check this note | A missing finding | Setting "Always on" |
| Text of a source or an imported file contains HTML | Foreign code in the page | Text nodes only |
| An imported file is damaged | Lost settings | Check first, then replace each entry |
| A source changes at its address, or a tag of LT moves | Unknown rules or code in the bundle | Fixed version and checksum. The lockfile holds the commit of LT |

**Limits**

| Limit | What happens there |
| --- | --- |
| 5,000 characters in a line | The plugin does not check the line, and the panel names it |
| 5,000 dismissals | The plugin deletes the oldest |
| 500 lines in a note | The plugin works above it, but no speed is promised. The measurements used 500 lines and ran outside Thymer |
| One browser | Settings stay in this browser. The desktop app and the web version do not share them. The export moves them. The exported file contains words from notes, and the settings tab says so |

## Order of work

Each stage, also each part of stage 5, can be checked alone in the test workspaces. The full scope is complete at stage 6. The owner decided on 2026-12-22 that there is one public release, version 1.0, at the end. Until then nothing is pushed or published, except the question to the LanguageTool project. On 2026-12-23 the owner chose the number 0.1.0 for this first release, so "version 1.0" in this document means the release 0.1.0.

| Stage | Result | Proves |
| --- | --- | --- |
| 0 | Repository, download of the sources and the runner for live tests. T2: licence of every source, and the question to the LanguageTool project after the owner approves its text. T1 and T6 with a few lines sent to a running Thymer | T1 decides the architecture, T6 the switch, T2 the sources |
| 1 | `write-good`, `retext-simplify`, `weasel-words-german`, and three checks of `textlint-guard`: unmatched pair, comma count and empty section. Compiler, engine, worker, checker and panel | G3, G5, G9, G12. CUJ 5, 6, 7 |
| 2 | Underlines and card without buttons. T5 | G8 |
| 3 | Single fix with revert, dismissals, allowed words, list "Turned off". T4a | CUJ 1, 3, 4 |
| 4 | Bulk fix. T4b | G6. CUJ 2 |
| 5a | Own patterns, settings tab, export and import, startup notice | G7 |
| 5b | Plain word lists and GNU Diction | G2 |
| 5c | proselint and Vale | |
| 5d | German sources | |
| 5e | `slopless` | |
| 6 | LanguageTool rules and the switch. T3 on the full set. Version 1.0 | G1, G4, G10, G11, G13. CUJ 8 |

`retext-simplify` is in stage 1 because it brings the first replacements, such as "utilize" with "use". Stages 3 and 4 need them. German gets its first replacements in stage 5b, from entries of GNU Diction whose text is an exact replacement. Most arrive with LanguageTool in stage 6. T3 measures speed, size and noise from stage 1 on, so a problem shows early. T2 covers all sources before stage 1, because its result decides the licence of the plugin.

## Alternatives Considered

### Where the rules and the shared code live

**Rules inside LT**

* **Pros:** one release, one card, no overlap.
* **Cons:** LT's checker is built for a server and sends the text to it. GNU Diction would put LT under the GPL.
* **Reason for rejection:** checking must work without a network (G3), and LT must stay under MIT. Two plugins under different licences also need separate releases. The price is the switch, two cards and trials T5 and T6.

**A new repository for the shared code**

* **Pros:** one small package that holds only the shared code.
* **Cons:** a third repository, moved tests and a later migration of LT. Until then the code exists twice.
* **Reason for rejection:** LT is already a public repository under MIT with these files and their tests. A Git dependency on its tag needs none of this.

**A copy of the files in this repository**

* **Pros:** no dependency on a second repository.
* **Cons:** each correction must be made twice.
* **Reason for rejection:** the released code fits without a change. LT does not export six parts, so they still exist twice. [`plugin.js`](#pluginjs) lists them.

**Rules loaded from the network, or rule packages installed inside Thymer**

* **Pros:** smaller install, and more rules without an update.
* **Cons:** checking depends on a server, or foreign code can read the page.
* **Reason for rejection:** security, and the plugin must work without a network (G3). Contributions on GitHub are the way for new rules.

### Which engine checks the text

**The textlint kernel, or each linter as a package**

* **Pros:** existing rules run almost unchanged.
* **Cons:** textlint expects Markdown. One phrase gives several findings.
* **Reason for rejection:** converting positions back puts fixes at risk, and duplicates remain.

**Harper, a local grammar checker**

* **Pros:** an existing engine with grammar rules for English.
* **Cons:** no German, and its own rule format.
* **Reason for rejection:** its WebAssembly file has [20.6 MB in version 3.2.0](https://unpkg.com/harper.js@3.2.0/?meta), and Thymer allows 5 MiB.

**The whole checker of LT with a local engine behind it**

* **Pros:** the interface exists, because the checker takes its server client as a parameter.
* **Cons:** this plugin would not use its code for keys, rate limits and 60,000-character requests. LT's checker keeps a language per note. But it offers no choice of the language by the user, no saved dismissals and no rules for the whole note.
* **Reason for rejection:** these changes would add code to LT that users of LT alone do not need.

**An adapter for `slopless`**

* **Pros:** avoids porting its rules that need code.
* **Cons:** a second rule interface, which needs upkeep and gives duplicate findings.
* **Reason for rejection:** the port keeps one finding per problem (G2). It costs work again only when the owner wants a new version of `slopless`. The owner can still choose the adapter in stage 5e.

### Where the engine runs

**On the page, in short pieces**

* **Pros:** needs no worker.
* **Cons:** a slow pattern can block typing, and a hanging one cannot be stopped.
* **Reason for rejection:** G4 on slow computers. It is the second choice if T1 fails.

### How much of LanguageTool is included

**Its style rules only**

* **Pros:** a smaller bundle, and no licence question about the English grammar rules.
* **Cons:** grammar mistakes stay unmarked.
* **Reason for rejection:** users without LT would get no grammar check.

**A LanguageTool server**

* **Pros:** all its rules, also those with word-class data.
* **Cons:** a request for each check.
* **Reason for rejection:** a public server receives the note text (G3), and a self-hosted server is one more program to install and run.

### How the build finds slow expressions

**A package that analyses expressions, such as `redos-detector` or `recheck`**

* **Pros:** finds the cause without running the expression.
* **Cons:** a further dependency. According to its documentation, `redos-detector` does not report an expression that is slow only because it starts at each position.
* **Reason for rejection:** the stress test runs the real rule, needs no package and reported both rules that are slow on purpose. It also found rules that were slow only in the engine, which such a package cannot see.

### Licence

**MIT without GNU Diction and LanguageTool rules**

* **Pros:** fewer conditions for reuse.
* **Cons:** up to 45% of the active entries of Diction 1.11 stay unmarked.
* **Reason for rejection:** coverage is a goal (G1).

---

## Detailed Implementation Plan

### Ground rules

- **Tools:** plain JavaScript modules with type comments, as in LT. Node 24.3 or later.
- **Bundled dependency:** `thymer-languagetool`, needed only for the build, as `git+https://github.com/davdittrich/thymer-languagetool.git#v0.2.1`.
- **Build and test dependencies:** `esbuild`, `typescript`, `@types/node`, `chrome-remote-interface`, `@xmldom/xmldom` (LanguageTool XML), `yaml` (Vale), and `acorn` (JavaScript and JSON sources). `rules/readers/lists.js` lists the words of short expressions for the index. Exact versions, in the lockfile.
- **Prototype code:** `docs/trial/` held a converter, engine, worker client, checker loop, completion of a fix, language check and card placement. They passed 78 cases in Node and 41 checks in Chromium. It is the starting point for `languagetool.js`, `engine.js`, `worker-client.js`, `checker.js`, `language.js` and `plugin.js`. The implementer writes the real files new, with tests first. `stress.mjs` is the starting point for the stress test, `undo.mjs` and `write.mjs` for the revert lists and the writer, and `template.mjs` for the templates of `slopless`.
- **Tests first:** each stage starts with the failing tests of its row below.
- **Features with their first user:** the engine gets each field of the rule format, with its test, in the stage of the first source that needs it. The prototype holds the fields that LanguageTool needs, and shows that they fit together.
- **Tests run without a person.** A person does only the steps that no program can do.
- **Names in the page:** highlight `prose-issue`, classes `prose-card` and `prose-panel`, storage keys `thymer-prose:<workspace ID>:<entry>`. The plugin registers no name of LT.
- **Plugin ID:** `davdittrich.textlint`. It never changes.

### Reused code

| Import from `thymer-languagetool/src/` | Use |
| --- | --- |
| `text.js`: `parts`, `proseLines`, `buildChunks`, `mapMatches`, `applyFix`, `segmentsEqual`, `SEGMENT_MARK`, `TITLE` | Unchanged. `TITLE` is the line ID of the note title. A `part` is one line with its segments, and `SEGMENT_MARK` is the text `<seg/>`. The checker calls `buildChunks([part], Infinity)` once per line and sends `plainText` to the worker. It gives the answer to `mapMatches` |
| `marks.js`: `createMarks` | Unchanged. It writes to the highlight list that it receives. We pass an object with `set` and `delete` that keeps the highlight and stores a second one as `prose-issue`, which holds only the ranges near the window. For the type check, a comment casts it to `HighlightRegistry` |
| `card.js`: `createCard` | Unchanged, with four adapters and one observer in `plugin.js` |

The four adapters for the card:

- **`draw`:** LT's `createCard` makes the element and calls `draw`. `draw` sets the class `prose-card` and calls `renderCard` to fill it. LT's code then sees our card as a change of the page and redraws.
- **`clock`** adds 50 ms to each time, so LT's card opens first.
- **`at`** returns LT's object `{ issue, rect, line }` for the word, or null. We change only `rect`. LT's card opens below the word if it fits there or if the space below is at least that above. Otherwise it opens above. So a changed rectangle decides the side. `at` checks for an open `.lt-card`. If one is open, `at` returns a changed rectangle of the word. To open our card above the word, it adds 1,000,000 to `bottom`. To open it below, it takes 1,000,000 from `top`. The numbers stay finite, so the card still follows a word that moves. With less than 120 pixels on that side, it returns null, and the card stays closed. While our card is open, a refresh keeps its side.
- **Tap:** LT's code ignores a finger. A tap on an underlined word becomes a pointer that rests there, for our card alone. A finger that goes up does not close the card.

**The observer** watches the direct children of `body`. When an `.lt-card` appears, it makes `at` return null, calls `card.refresh()` once, and restores `at`. LT's code then closes our card.

`page.mjs` holds all of them except the one for a tap. If T6 passes, LT needs no change and no release for this plugin.

### Words and sentences

```js
// src/words.js
sentences(text, language)  // -> [{ start, words: [{ text, key, start, end, space }] }]
```

- A word is a run of letters, digits, combining marks and `_`, with inner hyphens. Every other character except a space is a word of its own. "well-known" is one word.
- `key` is the text for comparisons: a curly apostrophe becomes a straight one. `space` says whether a space comes before the word.
- In English, contractions are two words, as in LanguageTool: "do" and "n't", "it" and "'s". The endings are "n't", "'s", "'m", "'re", "'ll", "'ve" and "'d". In German, "geht's" is three.
- `<seg/>` is one word with its length of 6. No position matches it, not even one without a word list, but a `gap` may pass over it. The engine drops a match of a `line` rule or an own pattern that touches it. For code rules it is one word that equals no other word, and it counts in length rules.
- An address or a path in plain text is one word with `address: true`. Examples are `src/interface.js` and `name@example.com`. A pattern fits only the whole address, for example `node.js`. The engine drops a match of a `line` rule or an own pattern that touches it. For code rules it equals no other word, and its words do not count for the language. `src/words.js` alone decides what an address is. It is a run of signs with a letter and one of these: `://`, `@`, `\`, two slashes, or a dot inside. A slash or a dot at its start also counts. One slash is not enough, because of "and/or", and single letters around each dot are not either, because of "e.g.". A word beside a single slash gets no replacement, because "src/interface" can be a path.
- A sentence ends at `.`, `!`, `?` or `…`. A closing quote or bracket can follow. Then come a space and one of these: a capital letter, a digit, an opening quote or an opening bracket. Abbreviations such as "e.g." and "Dr.", single capital letters, and German numbers such as "3." do not end it. The lists are in `language.mjs`. For a note without a language, the function uses the abbreviations of both languages and does not split contractions.

### Finding

A **finding** is an object of the type `Issue` of LT's `text.js`. `ruleId` is the rule ID, `categoryId` the group ID, `categoryName` its title. `recordId` names the note. LT sets `fixable` also for a match without a replacement. So a finding is a fix only if `fixable` is true and it has a replacement.

### Rule format

A rule looks like this:

```json
{
  "id": "en.in-order-to",
  "group": "wordy",
  "pattern": ["in", "order", "to"],
  "fix": ["to"],
  "message": "\"to\" is shorter.",
  "from": ["write-good:too-wordy:in order to", "retext-simplify:list:in order to"],
  "on": true
}
```

| Field | Meaning | If absent |
| --- | --- | --- |
| `id` | See below | Required |
| `group` | Group ID, without a dot. Titles are in `rules/decisions.json` | Required |
| `pattern` | List of positions | Exactly one of `pattern`, `line` and `code` |
| `line` | A regular expression for the whole line. With `case: true`, upper and lower case matter | |
| `code`, `scope` | Name of a function in `src/coderules/`, and `line` or `note` | |
| `not` | List of patterns. If one matches and shares a word with the match, there is no finding. In a `line` rule, it is a list of expressions. A match that overlaps a hit of one of them gives no finding | None |
| `mark` | First and last position to underline and replace. In `["a", "big", "house"]`, `[2, 2]` marks only "big" | The whole pattern |
| `fix` | List of replacements. A position that is absent from the text takes one space beside it with it | Advice |
| `message` | One sentence: a text, or a list of parts as in `fix`, which the engine fills. For example `["Did you mean \"", { "n": 1 }, "\"?"]` | Without it, the engine fills a standard text ([Groups and messages](#groups-and-messages)) |
| `from` | Source entries. The files in `rules/built/` hold them, and the bundle leaves them out | Required |
| `on`, `lt` | On by default, and "off while LT is active" | false |

**ID:**

| Rule | ID | Example |
| --- | --- | --- |
| A pattern of plain words only | `<language>.` and the words, joined with "-". An apostrophe becomes "-" too, so "don't" gives `do-n-t` | `en.in-order-to` |
| Any other pattern or `line` | `<language>.<source>.<list>.<hash>`. The hash is the first 8 characters of the SHA-256 value of the entry. If one entry gives several rules, it is the hash of the pattern or expression | `en.vale-google.Latin.a79b4bf9` for the entry "e.g." |
| `code` | A name chosen in `rules/manual/` | `any.repeated-word` |
| LanguageTool | `lt.<language>.<LanguageTool ID>.<number in its rule group>` | `lt.en.<LanguageTool ID>.1` |

`<language>` is `en`, `de` or `any`. A hash does not depend on the order in the source, and it needs no rule for umlauts or signs. `names` in `rules/decisions.json` decides a clash, for example of two rules with equal words and different exceptions. A double ID stops the build. The compiler lists IDs that disappeared since the committed files, and IDs whose pattern changed, so a person can keep the old name.

**Position:** what one word of the text must be. A text such as `"order"` is short for `{ "word": ["order"] }`.

| Field | Meaning | If absent |
| --- | --- | --- |
| `word` | One of these tests must fit | Every word |
| `but` | None of these tests may fit | None |
| `before` | None may fit the word directly before | None |
| `after` | None may fit a following word, up to and including the word that fits the next position | None |
| `min`, `max` | How often the position may occur. `max: -1`: at most 99 | 1, and the larger of 1 and `min` |
| `gap` | How many other words may follow before the next position. -1: up to the end of the sentence | 0 |
| `space` | A space must, or must not, come before the word | Either |

- `{ "at": "start" }` is a position of its own before the first word, and counts in the numbering. `[{ "word": [{ "at": "start" }] }, "so"]` fits "So" only as the first word, and "so" has the number 2.
- `{ "at": "end" }` is a test for a word, not a position of its own. It fits the last word of the sentence. `["though", { "word": [{ "at": "end" }] }]` fits "though" and then a last word, such as the final dot.
- The engine tries the longest form of a position first, then shorter ones. It continues after the end of a match.
- For an optional position that is absent, `gap` and `after` do not apply.
- A `line` expression searches anywhere in the line, in any case. With `"case": true`, upper and lower case matter, also in its exceptions.
- The index uses the position with the lowest cost among those that list their words and must occur. An expression such as `.*` or `.+` lists no words. The cost is the number of words, plus 50 if one of them has fewer than 4 letters. If a rule has only expressions, the index tests them once per different word. If it has neither, the rule runs on each sentence.

**Test**

| Form | Fits |
| --- | --- |
| `"may"` | This word in any case |
| `{ "is": ["May"] }` | One of these words, exactly |
| `{ "re": "col.*", "case": true }` | A regular expression for the whole word. Without `case`, in any case |
| `{ "at": "start" }`, `{ "at": "end" }` | The start of the sentence, or its last word |

**Fix:** each replacement is a text or a list of parts. A part is a text or `{ "n": 1, "find": "front-end(.*)", "put": "frontend$1", "letters": "startupper" }`. `n` is the number of a position, or of a bracket group in a `line`. `find` and `put` replace all hits inside that text. The engine reads the text in lower case for this, and the finished replacement copies the form of the match. With `"case": true`, upper and lower case matter and the text stays as it is. LanguageTool needs this. `letters` sets capital letters: `startupper`, `startlower`, `alllower`, `allupper`, `firstupper` (only the first letter), or `preserve` (the form of the matched word). For a position that occurs several times, the part holds all its words. For an absent one it is empty. The example keeps the ending of a word, as `terminology` needs it: "front-ends" becomes "Frontends". Without `letters`, "front-ends" becomes "frontends", "Front-ends" becomes "Frontends" and "FRONT-ENDS" becomes "FRONTENDS".

All positions count from 1. Each regular expression must be readable with the flag `u`. In `\b` and `\w`, the function `latin` in `src/words.js` writes a fixed range of Latin letters, because JavaScript knows only a to z there. `\W` becomes the opposite of that range. `\B` stays as it is, and `latin` refuses `\W` inside brackets. The engine calls `latin` for each expression, bundled or own. So the bundle holds the short form, and one `\b` does not need 100 characters. `\p{L}` made the first German line take 320 ms instead of 26 ms.

**Writing a fix:**

- A replacement copies the form of the matched text: "Utilize" gives "Use", and "UTILIZE" gives "USE". This holds inside a sentence too, as in "How to Utilize Tools". One capital letter alone, as in "A", does not count as text in capitals.
- In German it holds only at the start of a sentence and for text in capitals. Inside a sentence, a capital marks a noun, and "Laktose intolerant" must give "laktoseintolerant".
- If the first word of a replacement has a capital letter, such as "macOS", the replacement keeps its letters unchanged.
- If the replacement is the matched text in lower case, it keeps its letters unchanged. So a rule can turn "Webpack" into "webpack".
- If the replacement equals the matched text, there is no finding. An own pattern then gives advice.
- An empty replacement deletes the word. [Writing fixes](#writing-fixes) has the rules for it. The engine leaves out a replacement that is not safe, and the checker completes the others.
- LT's code keeps at most 8 replacements.

### From each source to the rules

An entry has the ID `<source>:<list>:<entry>`, so one phrase in two lists gives two entries. A source with a single list uses the name `list`. The formats and special cases of each source are in [`docs/research-sources-en.md`](../research-sources-en.md) and [`docs/research-sources-de.md`](../research-sources-de.md). [`docs/research-sources-counts.md`](../research-sources-counts.md) has the number of items per list, and the address and checksum of each file. Use that file for addresses, checksums and the size of raw lists, and the table below for the version and the number of entries. The column "Entries" below gives the first values for `count`. The two can differ, because a list that only serves a check is not counted. For `write-good`, 1,362 items less 175 participles and with 4 checks give 1,191. [`docs/research-sources-decisions.md`](../research-sources-decisions.md) says which replacements are real and how sources differ in shared checks. It also has the draft for the German headings.

| Source | Version | Reader | One entry is | Entries | Becomes | Stage |
| --- | --- | --- | --- | --- | --- | --- |
| `write-good` with `weasel-words`, `passive-voice`, `adverb-where`, `too-wordy`, `no-cliches`, `e-prime` | 1.0.8; 0.1.1, 0.1.0, 0.2.6, 0.3.6, 0.3.6, 0.10.4 | `lists.js` | One list item, or one of the checks `passive`, `so`, `there-is`, `illusion` | 26 weak words, 200 adverbs, 236 wordy phrases, 698 clichés, 27 forms of "to be", 4 checks | Word patterns. `passive` and `illusion` are code | 1 |
| `weasel-words-german` | 0.1.0 | `lists.js` | One word | 28 | Word patterns. "zu viele" and "zu wenige" become `not` patterns | 1 |
| `max-comma`, `no-empty-section`, `no-unmatched-pair` | 4.0.0, 1.1.0, 2.0.4 | `lists.js` | The check | 1 each | Code | 1 |
| proselint | 0.16.0 | `proselint.py` | One list item, one pair, or one check with a single expression | 3,532 in 23 groups, and the 2 checks of `restricted` | Word patterns and `line`. 14 pairs for consistent spelling and three checks of signs are code. `lexical_illusions` joins the code rule for a repeated word. The group `restricted` gets a reason: it is off in the source and reports each word that is not on a list | 5c |
| Writing Style | `a8771565` | `lists.js` | One list item, or one of two checks | 34 words, 2 checks | Word patterns. Passive voice and repeated word join the code rules | 5b |
| `alex` 11.0.1 with `retext-equality`, `cuss` | 6.6.0, 2.2.0 | `lists.js` | One pattern of `retext-equality`, or one word of `cuss` | 425 and 1,795 | Word patterns, advice only. In 172 patterns, the other form may follow ("he or she"), which becomes `not`. The 425 patterns hold 915 phrases, and each phrase is a rule. The reader takes them from `lib/en.js`, because only this file has the IDs. `cuss` gets its listed forms only | 5b |
| `retext-simplify` | 8.0.0 | `lists.js` | One phrase | 327 | Word patterns, with a fix | 1 |
| `hedges`, `fillers` | 2.0.1, 2.0.1 | `lists.js` | One phrase | 162, 83 | Word patterns | 5b |
| plainlanguage.gov | `fd769474` | `lists.js` | One row of the table | 237 | Word patterns, with a fix. `(omit)` means deletion. Rows such as "/ (slash)" get a reason | 5b |
| GNU Diction, English and German | 1.14 | `diction.js` | One line | 702 and 78 | Word patterns. 8 entries match only inside a word. 7 of them become `line`. The German entry `Und` gets a reason, because a capital letter inside a word is almost never text. 24 English and 2 German lines are exceptions and become `not`. `=phrase` points to the text of another entry. All entries give advice, because over half of the English texts are remarks and many others do not fit the sentence. A single entry gets a fix only if its text is one plain replacement that fits the same place in a sentence. These entries stand on the decision list | 5b |
| `terminology` | 5.2.16 | `lists.js` | One name, or one pair | 343 | Word patterns, most with a fix. No entry needs a `line`. Names that are also words, and phrases with other meanings, are advice. Two entries never match in the source because of a wrong character, and are corrected | 5b |
| `stop-words` | 5.2.0 | `lists.js` | One line | 2,015 | Word patterns, 56 with a fix, 15 of which stay advice (`replaces`). One of them, `typically -> usually`, never matches in the source because of the sign `->`, and is corrected. The line `bur(y\|ied) the hatchet` becomes two patterns | 5b |
| `rousseau` | 1.4.8 and 2.0.4 | `lists.js` | One list item, or one of six checks | 26, 90, 194 and 200 words, 6 checks | Word patterns. The simple words have a fix. The reader removes the invisible character U+FEFF from them and writes the replacement with a small first letter. The 90 participles join the code rule for passive voice, because each would otherwise give a finding alone, as in "I have taken". Of the checks, `so` joins the pattern of `write-good`, and the repeated word joins its code rule. Readability and the three sentence checks are code. No phrase brings a new replacement, because each one already has a rule with one | 5b |
| `slopless` | 0.2.42 | `slopless.js` | One phrase or template of the 19 list rules, or one other rule | 1,733 phrases, 102 templates, 58 other rules | Lists and templates become word patterns, see "Templates" below. Of the other rules, 50 are code, 5 use `compromise`, and 3 are readability formulas | 5e |
| Vale: Microsoft, Google, Red Hat, Elastic, Joblint, Openly, PlainLanguage | 0.16.0, 0.8.0, release 688, 1.7.3, 0.4.1, 0.4.6, 0.1.0 (with `Std` 0.2.2) | `vale.js` | One token, one item under `raw`, one pair under `swap`, or a whole file without these | 4,386 in 239 files: Microsoft 1,067, Google 397, Red Hat 1,524, Elastic 398, Joblint 142, Openly 133, PlainLanguage 725. Also 30 files for AsciiDoc | See the next table | 5c |
| `text-cli` | 0.7.0 | `german.js` | One phrase of two lists, or one of three checks | 27 and 3 | Word patterns, advice only, and code | 5d |
| `remove-slop-skill-de`, `remove-slop-skill-en` | `3006c5d5` | `german.js` | One of the entries in `lexikon.json`. Each has an ID and lists of expressions. The English source counts the entries with an English expression. The German source counts all, because the 16 entries without any expression belong to it | 48 and 31 | `line` for its 276 German and 170 English expressions. Of the 16 entries without one, 5 need understanding and get a reason, and 11 name a check. The 17 checks of the source are separate code, see [Rules written as code](#rules-written-as-code) | 5d |
| `humanizer-de`, `klartext` | `0d6f4f9e`, `d000b739` | `german.js` | One numbered heading | 72 and 36 | Written by hand in `rules/manual/de.json`. The reader takes only the headings, so a missing one stops the build. See "German headings" below | 5d |
| LanguageTool, German and English | `d094dda2` | `languagetool.js` | One `<rule>` | 5,230 and 6,107 | See [From LanguageTool to the rule format](#from-languagetool-to-the-rule-format). English has two sources, `languagetool-en-grammar` (5,572) and `languagetool-en-style` (535) | 6 |

Four rules hold for all readers:

- **No foreign code runs.** JavaScript and JSON sources are parsed with `acorn`, and only literals are read. `proselint.py` does the same for Python with the standard module `ast` and prints JSON. It prints `[{ "list", "kind", "items", "message", "case" }]`, with `case` only if upper and lower case matter, and `readers/proselint.js` turns this into rules. `npm run rules` therefore needs `python3`. The tests read a saved sample of the JSON in `test/samples/`, so users, tests and GitHub do not need it.
- **A replacement must be text.** The second field of many lists is a remark, such as "often superfluous". The key `replaces` in `rules/decisions.json` says for each list whether this field is a replacement. A list with a second field and without this key stops the build.
  - Yes: `retext-simplify`, the simple words of `rousseau`, `terminology`, `stop-words`, plainlanguage.gov, `swap` in Vale, and the pairs of proselint.
  - No: GNU Diction in both languages, `text-cli`, and the passive list of `rousseau`, whose second field is the past tense. The text goes into the message.
  - In a list with yes, single entries can still be remarks. The reader treats an alternative as a remark if it has a sign such as `=`, `(`, `[`, `?` or `;`, contains "or" or "oder" as a word, starts with a verb such as "avoid" or "rewrite", or has more than 7 words. "remove" is an instruction in `retext-simplify` and `rousseau`. `(omit)`, `omit` and an empty text mean deletion. 21 entries of `retext-simplify` have `omit: true`. For them, deletion is the first replacement, and the 7 with words list these after it. [Part 1 of the decisions file](../research-sources-decisions.md#how-to-separate-them-by-machine) has the exact list.
- **Checks without a limit:** some entries of `humanizer-de` and `klartext` name no limit, for example for dashes. They take the limit of the same form in `remove-slop-skill`. If it has none, the agent sets a value and puts it on the decision list.
- **Templates:** the 102 templates of `slopless`, such as "in {noun} of", stand for 52,905 phrases. The compiler does not expand them. Values of a slot that differ in only one word share a pattern with a word list at that position. Other values get a pattern each. So the patterns fit exactly the listed values, and never a mixture of two. This gives 205 rules, as in the prototype (`template.mjs`).

**German headings.** `humanizer-de` and `klartext` have 108 numbered headings. 39 of them are word lists, 27 are other expressions, and 24 are code. 18 get a reason, because they need understanding or do not apply to a note. [Part 5 of the decisions file](../research-sources-decisions.md#5-the-108-german-headings) has the table. Its final form is the first result of stage 5d, and its changed rows stand on the decision list. The word lists and expressions are 52 `line` rules, with one rule where both sources report the same problem. 14 new rules are code in `src/coderules/de.js`. The other headings join rules that exist. Two changes to the draft in that table are already decided:

- `klartext` 33 wants straight quotation marks and gets a reason, because German uses its own marks (`humanizer-de` 46).
- `humanizer-de` 22 finds addresses of search pages. It sees only an address in plain text, because a link is `<seg/>` for the engine. It must be a code rule, because the engine drops a match of a `line` rule that touches an address.

**Types of Vale rules**

| Type | Files | Becomes |
| --- | --- | --- |
| `existence` for passive voice: `Microsoft/Passive`, `Google/Passive`, `RedHat/PassiveVoice`, `PlainLanguage/PassiveVoice` | 4 | The code rule for passive voice |
| `existence` with `scope: heading` | 11 | The code rules for headings |
| Other `existence`, and `substitution` | 149 and 50 | Word pattern if the entry is only words, otherwise `line`. `swap` gives the fix, and `exceptions` become `not`. `Microsoft/SentenceCase`, `Google/ListCapitalization` and the entries of both `Spacing` files for a missing space join the code rule for sentence marks |
| `occurrence`: the `SentenceLength` files of Microsoft, Openly, Red Hat and PlainLanguage, and `PlainLanguage/ParagraphLength` | 5 | The code rule for sentence length or paragraph length |
| `repetition`: `RedHat/RepeatedWords`, `Elastic/Repetition` | 2 | The code rule for a repeated word |
| `capitalization`: the `Headings` files of Google, Microsoft and Red Hat, `Openly/Titles`, and `Google/TableHeadings` | 5 | The code rule for capital letters in headings. The file for table headings gets a reason |
| `conditional`: the `Acronyms` files of Google, Microsoft and PlainLanguage, and `RedHat/Definitions` | 4 | The code rule for an acronym without an explanation |
| `consistency`: `Openly/QuoteType` | 1 | The code rule for mixed quotation marks |
| `metric`, `readability`: `Openly/Readability`, `RedHat/ReadabilityGrade` | 2 | The code rule for readability |
| `sequence` | 3 | Reason: needs word classes |
| `spelling` | 3 | Reason: spelling check |
| `script`, and all files for AsciiDoc | 30 | Reason: AsciiDoc markup |

Three files of PlainLanguage extend `Std`. The reader merges each with its parent first and counts it as one entry. It counts each AsciiDoc file as one entry too. Without `ignorecase: true`, upper and lower case matter.

**Keys of Vale files**

| Key | Files | Effect here |
| --- | --- | --- |
| `raw` | 17 | The expression stands before the list of tokens. The whole file becomes one `line` rule, and all its entries name this rule in the coverage table |
| `append` | 2 | As `raw`, but the expression stands after the tokens |
| `nonword: true` | 86 | No word limit around the expression, so each entry becomes a `line` rule. In `existence`, Vale ignores `exceptions` here, and so does the reader |
| `exceptions` | 15 | Upper and lower case matter in them, unless the entry has `(?i)` |
| `matchcase` | 8 | Nothing to do, because each replacement takes the case of the match |
| `scope: sentence`, `paragraph`, `list`, `text`, and those with `~` | | The rule runs on each line |
| `scope: raw`, `alt`, `link`, `table.header` and `raw & doc(pre)` | | These read markup. A rule that also makes sense for plain text, such as `RedHat/EmDash`, becomes `line`. The others get a reason |
| `level`, `link`, `action`, `description` | | Not used. `tests` becomes examples |

The counts are for the seven packages without `Std`. [Part 10 of the decisions file](../research-sources-decisions.md#vale-keys-in-the-seven-packages) lists all 34 keys of the packages. A key that is not on that list stops the build.

### From LanguageTool to the rule format

The four files hold 11,337 rules. The converter of the prototype could read 4,757 of them, and 4,744 of these fit into this format. 4,539 pass all their own examples. LanguageTool has 4,260 of those on by default.

| LanguageTool | Becomes |
| --- | --- |
| `token`, `or` | Tests in `word`, or in `but` with `negate` |
| `exception` without scope, with `previous`, with `next` | `but`, `before`, `after` |
| `SENT_START`, `SENT_END` | `{ "at": ... }` |
| `skip`, `min`, `max`, `spacebefore` | `gap`, `min`, `max`, `space` |
| `case_sensitive` | `is`, or `case` of an expression |
| `antipattern`, also of the group | `not` |
| `marker` | `mark` |
| `match` with `regexp_match` or `case_conversion` | A part of `fix` |
| `\1` and `match` in a message | A part of `message`. The build stops if a message contains `\` and a digit |
| `<suggestion>` outside `<message>` | Also a replacement |
| A no-break space in a replacement, as in "z. B." | Stays. Only other spaces are joined |
| `regexp` | `line`. A space becomes one or more spaces of any kind. With `type="exact"`, it stays one space |
| `default="off"`, `"temp_off"`, `tags="picky"`, `is_goal_specific`, also on the group or category | `on: false`, and no mark `lt` |
| Inline flags such as `(?i)`, possessive quantifiers, needless escapes | Removed or rewritten before the check. A flag in the middle of a token gives a recorded reason. In an exception, it is removed and the exception fits both cases |
| An example with `type="triggers_error"` | A wrong example without a named replacement |
| `min_prev_matches`, `distance_tokens`, `case_conversion="notashkeel"` | A recorded reason |
| `match` with `postag` in a replacement, an exception or `negate` inside `or`, a negated exception | A recorded reason |
| `postag`, `inflected`, `chunk`, `unify`, `filter`, `and`, `phraseref`, a back reference in a pattern | A recorded reason |
| `include_skipped`, `suppress_misspelled`, `spacebefore` of an exception, a number of a position that does not exist | A recorded reason |
| `\0` and `no="0"` in a rule with `regexp` | The whole match |
| A mark inside `regexp`, an exception to an exception, an unreadable expression | A recorded reason |

The reader replaces the `<!ENTITY ...>` names of the XML file before it parses the file, because the rules use them. [`docs/research-2026-12-22.md`](../research-2026-12-22.md) explains how LanguageTool reads each construct. Three differences are deliberate:

- LanguageTool leaves out an optional position if it can. This engine takes it if it can, and more examples pass.
- The `marker` of an `antipattern` is ignored.
- A `regexp` runs on the line, not on the sentence.

### Files with rules

| File | Shape |
| --- | --- |
| `rules/built/any.json`, `en.json`, `de.json` | List of rules. LanguageTool rules are in the file of their language |
| `rules/sources.json` | `[{ "name": "write-good", "reader": "lists", "stage": 1, "version": "...", "count": 1191, "files": [{ "url": "...", "sha256": "...", "paths": ["..."] }], "notices": [{ "licence": "MIT", "file": "...", "copyright": "...", "note": "..." }], "language": "en", "company": false }]`. `paths` names the files inside an archive. `note` is optional. The order is by stage, and later stages only append. Rules from `rules/manual/` stand before all sources. `file` in `notices` is a path inside the archive or in the repository of the source. `stage` is `1`, `5b` to `5e`, or `6`. A source with two languages has one entry per language, for example `diction-en` and `diction-de`. Both entries can read the same file, and each has its own `count`. An entry with only `name`, `version`, `stage` and `notices` serves for the notice alone. `thymer-languagetool` has one, and each source whose data a code rule uses before its own stage. In stage 1 these are `rousseau` (four participles), proselint ("had had", "that that") and LanguageTool (German double words). [Part 8 of the decisions file](../research-sources-decisions.md#8-data-that-stage-1-takes-from-a-later-source-or-from-a-source-without-a-list) has their licences and copyright lines. `passive-voice` has no copyright line, so its notice names the author |
| `rules/manual/any.json`, `en.json`, `de.json` | Rules written by hand: the entry of each code rule, and sources without data. `from` names entries, or a whole list such as `rousseau:passive`. `beside` names entries that also keep the rules of the reader, as a form of `remove-slop-skill` with a check and expressions does |
| `rules/decisions.json` | `{ "groups": { "wordy": "Wordy phrases" }, "groupOf": { "write-good:too-wordy": "wordy" }, "defaultOn": ["pairs"], "replaces": { "retext-simplify": true, "diction-en": false }, "cannotApply": { "proselint:restricted": "..." }, "names": { "vale-google:Latin:e.g.": "en.latin-abbreviations" }, "corrected": { "stop-words:list:typically": "..." }, "slow": { "<rule ID>": "..." }, "off": { "<rule ID>": "..." } }`. See below for each key |
| `rules/built/coverage.json` | `{ "write-good:too-wordy:in order to": { "rules": ["en.in-order-to"] } }`, or `{ "reason": "..." }`. If a source lists an entry several times, the field `n` holds the number |
| `rules/built/examples.json` | `{ "<rule ID>": { "bad": [...], "good": [...] } }`, with items as in **Reader** below. Committed, so the tests need no download |

**Keys of `decisions.json`:**

- `groups`: the title of each group.
- `groupOf`: the group of a source, list or entry. The most specific key wins. A key such as `proselint:misc` also holds for each list below it, such as `misc.latin`. The same is true for `replaces` and `cannotApply`. The compiler stops if a list has no group.
- `defaultOn`: the groups whose advice is on by default. A rule whose sources all have `company: true` is off, also with a replacement.
- `replaces`: whether the second field of a source, list or entry is a replacement. With `false`, the rule is advice. The most specific key wins, so one approved entry of GNU Diction can have a fix.
- `cannotApply`: a reason written by hand, per source, list or entry. It is only for entries without a rule. The compiler stops at a reason that no such entry uses.
- `names`: the ID that a person chose for a rule. If the entry has several rules, the key is the entry, a colon and the ID that the compiler would give.
- `corrected`: what a reader changes in an entry with a mistake, and why. It is a note for people. A test checks that each entry has a rule.
- `slow`: a reason why a rule that needs over 100 ms may stay.
- `on`: the IDs of rules that a person has read and turned on. An independent source flags the phrase, and only a company or a part of LanguageTool that is off gives the replacement. The compiler stops if no rule with this ID is off and has a replacement.
- `off`: a rule that is off at first, with its findings per 100 lines or a wrong result. It stays in the plugin. The compiler stops if no rule with this ID is on.

**Groups of the lists in stage 1.** [Part 6 of the decisions file](../research-sources-decisions.md#6-group-of-every-list-after-stage-1) has the groups of all later lists:

| List | Group |
| --- | --- |
| `write-good`: `too-wordy`, `there-is`; `retext-simplify` | `wordy` |
| `write-good`: `weasel`, `adverb`, `so`; `weasel-words-german` | `weak` |
| `write-good`: `cliches` | `cliche` |
| `write-good`: `e-prime` | `usage` |
| `write-good`: `passive`, `illusion` | `passive`, `repeat` |
| `no-unmatched-pair`, `max-comma`, `no-empty-section` | `pairs`, `length`, `sections` |

**Reader:** `read(files, source)` returns `{ entries: [{ id, reason? }], rules, examples? }`. `files` is `{ "<path>": "<text>" }`. `rules` and `examples` have these forms:

```js
// rules:    [{ from: ["<entry ID>"], pattern or line, case?, not?, mark?, fix?, message?, on?, lt? }]
// examples: { "<entry ID>": { bad: [{ text, start?, end?, fixes? }], good: ["<text>"] } }
```

`start` and `end` are the marked part, and `fixes` holds the expected replacements. The compiler replaces each entry ID with the ID of the rule that covers the entry. The test of an example runs only this rule.

A rule from a reader has a phrase as text in `pattern`, or a `line`. The compiler splits the phrase into positions with `src/words.js`. A list in `pattern` or `not` can hold positions and phrases together. Only `languagetool.js` and `slopless.js` return finished positions, because their sources have word lists inside a phrase. `lists.js` does it for the few forms of `alex` that need one: `*`, exact letters, a hyphen, and both sides of "he or she". `diction.js` does it for a word with a capital letter, and `lists.js` for `terminology`, whose expressions become lists of words.

**Download:** `rules/fetch.js` downloads the files and compares the checksums. It unpacks each archive into its own empty folder: `.zip` files with `python3 -I -m zipfile -e`, and the others with the `tar` of the system. `node rules/fetch.js --record <source>` downloads a source once and writes its checksums into `sources.json`, and a person reviews them. Sources on GitHub use the addresses of single files, because GitHub does not promise identical archives.

**Stages:** `compile.js` holds the name of the last included source. It skips all sources after that one in `rules/sources.json` and prints their names. So the build also passes while a stage is half done. Before version 1.0, a test requires that it skips none.

**Temporary reasons:** while a source is half done, an entry can have a reason in `cannotApply` that starts with "Not built yet". `slopless` used this for its code rules. Now a test requires that no such reason is left.

### Groups and messages

Group IDs are stored in the user's settings, so they do not change after stage 1.

| ID | Title | Main content | Proposed as advice that is on by default |
| --- | --- | --- | --- |
| `wordy` | Wordy phrases | `too-wordy`, `retext-simplify`, GNU Diction, plainlanguage.gov, `rousseau` simplicity, officialese | |
| `weak` | Weak and vague words | Weak words, adverbs, fillers, hedges, `stop-words` | |
| `cliche` | Clichés and jargon | `no-cliches`, and the clichés and jargon of proselint and `slopless` | |
| `usage` | Word choice | The other groups of proselint, Openly, "to be" | |
| `terms` | Names and spelling | `terminology`, spelling lists of proselint, consistent spelling | |
| `machine` | Machine-written text | `slopless`, `remove-slop-skill`, `humanizer-de`, `klartext` | |
| `considerate` | Considerate language | `alex` without the words of the next group, Joblint | |
| `mild-words` | Words that are rarely offensive | The 255 words that `cuss` gives its lowest rating, 0. So "all" for considerate language does not include them | |
| `company` | Company style guides | Microsoft, Google, Red Hat, Elastic | |
| `passive` | Passive voice | The code rules for both languages | Yes |
| `repeat` | Repeated words | The code rule | Yes |
| `pairs` | Unmatched brackets and quotes | The code rule | Yes |
| `sections` | Empty sections | The code rule | Yes |
| `length` | Length and readability | Commas, sentences, paragraphs, headings, acronyms, readability | |
| `signs` | Punctuation and signs | Dashes, quotation marks, spaces, invisible characters, small first letter | |
| `lt-style`, `lt-grammar` | LanguageTool: style, LanguageTool: grammar | LanguageTool | |
| `own` | My patterns | The user's patterns | |

The user can also disable a group of LanguageTool rules. Then its rules stay off, also if LT is not active.

Word patterns and `line` rules without a message use one of three texts. A code rule always has its own message in `rules/manual/`, and the compiler stops if it has none. The engine fills them, so the bundle does not hold them:

| Case | Text |
| --- | --- |
| With a replacement | `Use "{fix}" instead of "{text}".` |
| With an empty replacement | `Delete "{text}".` The button says the same, as in LT |
| With a replacement that is not safe as a click | `Consider "{fix}" instead of "{text}".` or `Consider the sentence without "{text}".` |
| Without a replacement | `{group title}: consider another word for "{text}".` |

`{text}` is the marked text, for a word pattern, a `line` rule and an own pattern alike. It can also stand in the message of a rule from a source, but not in one of an own pattern. `{fix}` is the first replacement.

### Rules written as code

Each code rule follows its source at the fixed version. The cases of the source's own tests become test cases here. `slopless` ships no tests, so its cases come from its messages and its data. A Thymer line counts as one paragraph.

```js
// scope "line": (text, limits, language) -> [{ offset, length, message?, fix?, whole? }]
// scope "note": (lines, limits, language) -> [{ id, offset, length, message?, fix?, whole? }]
//   lines: as in the request for the whole note. See the table in "Worker messages"
// fix: list of texts
```

A rule that applies only to headings has the scope `note`, because only this scope receives the line type. The same holds for rules that need bold text. `rules/manual/` gives each code rule its group.

If the problem is a whole sentence, the function marks the first word that is not `<seg/>`. If it is a whole note or section, it marks the first word of its first checked line. It returns `whole: true`. The engine turns this into `shortMessage: "whole"`, which LT's code copies into the finding. A line without such a word gives no finding.

| File | Rules | Limits that the user can change, with first values |
| --- | --- | --- |
| `src/coderules/any.js` | Unmatched pairs, repeated word, comma count, empty section | `commasEn` 4 (as in `textlint-guard`), `commasDe` 6. The second is our own value, because German needs a comma before most subordinate clauses, and T3 checks it. An undecided note uses the higher one |
| `src/coderules/en.js` | Stage 1: passive voice of `write-good`. Its list of participles gets "beaten", "shaved", "undergone" and "withdrawn" from `rousseau`. Stage 5b: readability and the three sentence checks of `rousseau` (no space before the start, space before the full stop, small first letter). Stage 5c: sentence length, paragraph length, headings, acronyms, consistent spelling and mixed quotation marks, for proselint and Vale | `readabilityWords` 14, `readabilityScore` 12: the rule reports a sentence with more words and a higher score. `sentenceWords` 25, `paragraphWords` 150 |
| `src/coderules/slop.js` | The 17 checks of `remove-slop-skill`, for German and English | Fixed, see [part 3 of the counts file](../research-sources-counts.md#3-the-17-checks-of-remove-slop-skill) |
| `src/coderules/de.js` | Passive voice, noun style and stacked hedges of `text-cli`. Noun style and hedges need the whole note. Also the code rules for `humanizer-de` and `klartext` | `nounStyle` 0.06 and `hedges` 0.025, the share of all words. Both report from 3 hits and 40 words on, at most 5 times, as in the source |
| `src/coderules/shared.js` | No rule, only what `slop.js` and `de.js` share | None |
| `src/coderules/slopless.js` | `slopless` rules that need code | `requiredTerms` empty, `recommendedTerms` empty, `recommendedCount` 1. With empty lists, these two rules report nothing, as in `slopless` |
| `src/coderules/thinness.js` | No rule, only the templates and word lists of `en.semantic-thinness` | None |

One table in `src/limits.js` holds the name, label, first value and type of each limit. A limit is a whole number, a share or a list of texts. The code rules and the settings tab both use it.

**The 17 checks of `remove-slop-skill`.** They belong to the group `machine`, except `gedankenstrich`, which belongs to `signs`.

| Check | Languages | Scope | Needs |
| --- | --- | --- | --- |
| `trikolon`, `gedankenstrich`, `hypophora`, `stakkato`, `negations_countdown`, `absicherungs_stapel`, `klammer_nuance`, `analogie_parade`, `artefakte` | Both | `line` | |
| `nominalstil` | German | `line` | |
| `doppelpunkt`, `anapher`, `gleichtakt`, `konnektoren_sucht`, `dramatisches_fragment` | Both | `note` | Line type |
| `listen_reflex` | Both | `note` | List items and their depth |
| `markdown_deko` | Both | `note` | Bold text, list items and headings |

The rule IDs, in the order of `rules/manual/any.json`: `any.three-items` (`trikolon`), `any.dash` (`gedankenstrich`), `any.question-answer` (`hypophora`), `any.short-sentences` (`stakkato`), `any.negation-run` (`negations_countdown`), `any.stacked-hedges` (`absicherungs_stapel`), `any.hedge-in-brackets` (`klammer_nuance`), `any.brand-parade` (`analogie_parade`), `any.artifact` (`artefakte`), `any.short-lead-in` (`doppelpunkt`), `any.same-start` (`anapher`), `any.even-rhythm` (`gleichtakt`), `any.connector-start` (`konnektoren_sucht`), `any.even-list` (`listen_reflex`), `any.decoration` (`markdown_deko`) and `any.dramatic-fragment` (`dramatisches_fragment`). `nominalstil` is `de.noun-heavy-sentence` in `rules/manual/de.json`.

**The code rules of `humanizer-de` and `klartext`.** They belong to the group `machine`, and they are off at first. The new ones are in `rules/manual/de.json`. A rule with words reports the first five:

| ID | Scope | Heading of `humanizer-de` | What it reports |
| --- | --- | --- | --- |
| `de.connector-pile` | `line` | 4 | 2 connectors, such as "zudem" |
| `de.search-address` | `line` | 22 | The address of a search, in plain text |
| `de.condition-pile` | `line` | 40 | 3 of "wenn", "falls" and "sofern" |
| `de.many-bold` | `note` | 13 | 5 bold parts. The mark is the first one |
| `de.dash-cluster` | `note` | 16 | 5 dashes and 15 per 1,000 words in a line, or 3 dashes in each of 4 lines |
| `de.cut-off` | `note` | 29 | A last paragraph of 4 words or more without an end |
| `de.mixed-list-end` | `note` | 50 | A list of 3 items or more with and without full stops |
| `de.colon-headings` | `note` | 54 | 2 headings of the levels 1 to 3 with a colon |
| `de.rhythm` | `note` | 55 | 8 sentences of almost the same length, or 2 that start as one of the 2 sentences before |
| `de.heading-steps` | `note` | 57 | A skipped level, or a line such as `---` directly before a heading |
| `de.abstract-nouns` | `note` | 58 | 3 words such as "Maßnahme" |
| `de.even-paragraphs` | `note` | 61 | 4 paragraphs or more, each with 2 sentences or more, whose numbers of sentences differ by at most 2 |
| `de.marker-words` | `note` | 64 | 3 words such as "vielschichtig" |
| `de.instead-of-is` | `note` | 65 | 2 forms such as "dient als" |

These headings join a rule that exists:

| Rule | `humanizer-de` | `klartext` |
| --- | --- | --- |
| `de.passive` | 39 | 20 |
| `any.three-items` | 9 | 17 |
| `any.even-list` | 9 | |
| `any.dash` | | 21 |
| `any.decoration` | 15, 57 | 22, 23, 24 |
| `any.dramatic-fragment` | 34 | 26 |
| `any.stacked-hedges` | | 35 |
| `any.artifact` | 24, 43 | |

The source omits headings and list items in most `line` checks. This plugin includes them, because a sentence in a list item can have the same problem.

`humanizer-de` 13 and `klartext` 22 and 23 also need bold text, so they have the scope `note`. The limit of number 13 is 5 bold parts in a note. `klartext` names no limit. Number 22 takes 3 bold parts in a paragraph, and number 23 takes 2 list items in a row, both from `markdown_deko`.

**Checks with one rule for several sources, and other short checks.** Each row is one rule, so one problem gives one finding. The exceptions of all sources count together, and all these rules give advice.

| ID | Scope | Group | `lt` | Source entries | What it reports, and exceptions |
| --- | --- | --- | --- | --- | --- |
| `any.unmatched-pair` | `line` | `pairs` | Yes | `no-unmatched-pair` | A bracket or a quotation mark without its partner. Message: "This mark has no partner." |
| `any.comma-count` | `line` | `length` | | `max-comma` | More commas in a sentence than the limit. Message: "This sentence has many commas. Consider two sentences." |
| `any.empty-section` | `note` | `sections` | | `no-empty-section` | A heading without content, see below. Message: "This section is empty." |
| `any.repeated-word` | `line` | `repeat` | Yes | `write-good`, `rousseau`, Writing Style, `lexical_illusions` of proselint, `repetition` of Vale | The same word twice, in any case. Exceptions: numbers and single signs, "had had" and "that that" from proselint, and the German list below |
| `en.passive` | `line` | `passive` | | `write-good`, `rousseau`, Writing Style, the four Vale files | A form of "to be", perhaps an adverb with "-ly", and a participle. Exceptions: "indeed" in stage 1, and 51 from two Vale files in stage 5c, for example "is supported" |
| `de.passive` | `line` | `passive` | | `text-cli`, `humanizer-de` 39, `klartext` 20 | As in `text-cli`, with its 25 exceptions |
| `de.noun-style` | `note` | `wordy` | | `nominalization` of `text-cli` | Nouns such as "Durchführung", if their share is `nounStyle` or more. 33 common nouns such as "Zeitung" are exceptions |
| `de.hedges` | `note` | `weak` | | `modal-hedge` of `text-cli` | Verbs such as "könnte", if their share is `hedges` or more |
| `en.sentence-length` | `line` | `length` | | Four Vale files | More than 25 words. The sources say 25, 30 and 32 |
| `en.paragraph-length` | `line` | `length` | | `PlainLanguage/ParagraphLength` | More than 150 words. `slopless` counts 6 sentences, which stays a rule of its own |
| `en.acronyms` | `note` | `length` | | Four Vale files | 3 to 5 capital letters without an explanation in the note. A Roman number such as "VIII" is none. "Long Name (LN)" and "LN (Long Name)" are explanations. 267 exceptions, of which 232 have 3 to 5 capital letters |
| `en.heading-capitals` | `note` | `length` | | Four Vale files | A heading in title case. 291 exceptions. German needs word classes for this, so it has no such rule |
| `en.heading-end` | `note` | `length` | | `HeadingPunctuation` of Google, Microsoft and Red Hat, `Openly/HeadingsPunctuation`, `Elastic/EndPuntuaction` | `.`, `!`, `?` or `:` at the end of a heading |
| `en.heading-wording` | `note` | `length` | | `PlainLanguage/HowToHeadings`, `PlainLanguage/FAQ`, `HeadingColons` of Elastic and Microsoft, `Microsoft/HeadingAcronyms`, `RedHat/NoGerundsInTitles` | "How to" and "FAQ" as the start, a first word with "-ing", an acronym, and a small letter after a colon |
| `en.mixed-quotes` | `note` | `signs` | | `Openly/QuoteType` | Straight and curly marks in one note |
| `en.sentence-marks` | `line` | `signs` | Yes | The three sentence checks of `rousseau`, `Microsoft/SentenceCase`, `Google/ListCapitalization`, and the missing space of the `Spacing` files of Microsoft, Google and Red Hat | No space before the start, a space before the full stop, and a small first letter. Each problem has its own message |
| `en.consistent-spelling`, `en.consistent-spelling-lt` | `note` | `terms` | Only the second | The 14 pairs of proselint | Both spellings of a word in one note. The second rule has the 6 pairs that LanguageTool also reports |
| `en.consistent-spacing` | `note` | `signs` | Yes | `typography.punctuation.spacing` of proselint | One space after some sentences and two after others |
| `en.exclamation-marks` | `note` | `signs` | | `typography.punctuation.exclamation` of proselint | The first exclamation mark above 30 in a million characters. One is always allowed |
| `en.straight-quotes` | `line` | `signs` | | `typography.symbols.curly_quotes` of proselint | Straight quotation marks around words |
| `en.readability` | `line` | `length` | | `rousseau` | The score of `rousseau` for a sentence |
| `en.readability-note` | `note` | `length` | | `Openly/Readability`, `RedHat/ReadabilityGrade` | Reading ease below 70 or a school grade above 9 |
| `en.readability-slopless` | `note` | `length` | | Three formulas of `slopless` | Reading ease below 61, Coleman-Liau above 12, or Gunning fog above 12 |
| `en.em-dashes` | `line` | `signs` | | `em-dashes` of `slopless` | Each em dash without spaces around it |
| `en.exclamation-density` | `line` | `signs` | | `exclamation-density` of `slopless` | Two exclamation marks in a line |
| `en.hidden-unicode-controls` | `line` | `signs` | | `hidden-unicode-controls` of `slopless` | A word with one of 17 hidden characters. Exception: the joiner inside an emoji |
| `en.smart-quotes` | `line` | `machine` | | `smart-quotes` of `slopless` | The first curly mark of a sentence |
| `en.paragraph-sentences` | `line` | `length` | | `paragraph-length` of `slopless` | 7 sentences or more |
| `en.word-repetition` | `line` | `machine` | | `word-repetition` of `slopless` | 6 uses of a word with 4 letters or more. Exception: "that" |
| `en.sentence-case` | `note` | `length` | | `sentence-case` of `slopless` | A heading of level 1 or 2 with 3 capitalized words after the first word |
| `en.colon-dramatic` | `line` | `machine` | | `colon-dramatic` of `slopless` | One of 10 markers before a colon, and then at most 5 words without a comma |
| `en.fake-timestamps` | `line` | `machine` | | `fake-timestamps` of `slopless` | A clock time with AM or PM in a sentence without a date |
| `en.artifact-placeholders` | `line` | `machine` | | `artifact-placeholders` of `slopless` | 8 fixed texts and 2 citation marks, outside double quotes |
| `en.actually-overuse` | `note` | `machine` | | `actually-overuse` of `slopless` | Each "actually" if a note has two or more |
| `en.quietly-overuse` | `note` | `machine` | | `quietly-overuse` of `slopless` | The first "quietly" if a note has two or more, and more than 1 in 1,000 words |
| `en.hedge-stacking` | `line` | `machine` | | `hedge-stacking` of `slopless` | 2 of 8 words of doubt in a sentence |
| `en.llm-vocabulary` | `line` | `machine` | | `llm-vocabulary` of `slopless` | 3 of 62 words in a line of at most 90 words, or in 4 sentences of at most 65 words. Exception: a sentence about the word, or about its literal field |
| `en.llm-vocabulary-density` | `line` | `machine` | | `llm-vocabulary-density` of `slopless` | The same for 4 of 75 words |
| `en.simplicity` | `line` | `wordy` | | `simplicity` of `slopless` | The same for 2 of 5 words, without the exception |
| `en.response-wrapper` | `line` | `machine` | | `response-wrapper` of `slopless` | A sentence that sounds like the answer of an assistant |
| `en.summative-closer` | `line` | `machine` | | `summative-closer` of `slopless` | A sentence with one of 37 starts, but not with a digit, a colon, "because" or "since" |
| `en.formulaic-challenges` | `line` | `machine` | | `formulaic-challenges` of `slopless` | A concession with vague challenges, and a hopeful sentence among the next four |
| `en.false-question` | `note` | `machine` | | `false-question` of `slopless` | A question that holds its answer, at the end of a section |
| `en.affirmation-closers` | `note` | `machine` | | `affirmation-closers` of `slopless` | 2 closers at the end of a section, or a formula such as "That's the point" anywhere |
| `en.boilerplate-conclusion` | `note` | `machine` | | `boilerplate-conclusion` of `slopless` | A closing frame, for most kinds only in the last 3 sentences of a note |
| `en.blame-reframe` | `line` | `machine` | | `blame-reframe` of `slopless` | A blame noun and a growth noun, such as "comes from practice, not shame" |
| `en.contrastive-aphorism` | `note` | `machine` | | `contrastive-aphorism` of `slopless` | A slogan in one or two sentences, such as "It is less talk. It is more rest." |
| `en.negation-reframe` | `note` | `machine` | | `negation-reframe` of `slopless` | "It is not X. It is Y." and its other forms, in one line or in a line and one of the next four |
| `en.component-assignment` | `line` | `machine` | | `generic-signposting` of `slopless` | Two short definitions side by side: a role, and a component such as "input" |
| `en.semantic-thinness` | `line` | `machine` | | `semantic-thinness` of `slopless` | A sentence without a concrete detail that fits one of 243 templates, such as "The work takes time." |
| `en.superficial-analysis` | `line` | `machine` | | `superficial-analysis` of `slopless` | A last clause such as ", highlighting its lasting impact" |
| `en.authority-padding` | `line` | `machine` | | `authority-padding` of `slopless` | "The evidence is clear", without the evidence |
| `en.uncited-authority` | `line` | `machine` | | `uncited-authority` of `slopless` | "Experts say" without a source |
| `en.softening-language` | `line` | `machine` | | `softening-language` of `slopless` | Two of five kinds of hedges in one sentence |
| `en.universalizing-claims` | `line` | `machine` | | `universalizing-claims` of `slopless` | "Everyone wants", and other claims about all people |
| `en.boilerplate-framing` | `line` | `machine` | | `boilerplate-framing` of `slopless` | A stock phrase before the point, such as "Here is the thing" |
| `en.formal-transition-density` | `line` | `machine` | | `formal-transition-density` of `slopless` | Three sentences near each other that start with a word such as "moreover" |
| `en.lesson-framing` | `line` | `machine` | | `lesson-framing` of `slopless` | "The lesson is simple", without a concrete detail |
| `en.llm-openers` | `note` | `machine` | | `llm-openers` of `slopless` | A stock opening in the first sentence after a heading or at the start of a note |
| `en.observer-guidance` | `line` | `machine` | | `observer-guidance` of `slopless` | "This is where most teams fail", without a concrete detail |
| `en.significance-density` | `note` | `machine` | | `significance-density` of `slopless` | Three sentences that start with a word such as "notably", and three in 1,000 words |
| `en.demonstrative-emphasis` | `note` | `machine` | | `demonstrative-emphasis` of `slopless` | Three short sentences such as "That is the point." |
| `en.empty-emphasis` | `line` | `machine` | | `empty-emphasis` of `slopless` | "That part matters." |
| `en.repeated-predicate-end` | `note` | `machine` | | `repeated-predicate-end` of `slopless` | Three sentences near each other with an ending such as "is enough" |
| `en.repeated-sentence-starts` | `line` | `machine` | Yes | `repeated-sentence-starts` of `slopless` | Three sentences near each other with the same first two words |
| `en.triple-sentence-repeat` | `line` | `machine` | Yes | `triple-sentence-repeat` of `slopless` | Sentences in a row with the same uncommon first word or the same frame |
| `en.triple-word-repeat` | `line` | `machine` | | `triple-word-repeat` of `slopless` | "bold, clear, and simple" after a word such as "platform" |
| `en.required-terms` | `note` | `terms` | | `required-terms` of `slopless` | A term of `requiredTerms` is missing |
| `en.recommended-terms` | `note` | `terms` | | `recommended-terms` of `slopless` | Fewer than `recommendedCount` terms of `recommendedTerms` |
| `en.body-action-density` | `line` | `machine` | | `body-action-density` of `slopless` | Three movements, or three parts of the body, near each other |
| `en.emotion-telling` | `line` | `machine` | | `emotion-telling` of `slopless` | "She was sad." |
| `en.empty-beat` | `line` | `machine` | | `empty-beat` of `slopless` | "He paused for a moment.", and "her ears twitched" |
| `en.low-information-beat-density` | `line` | `machine` | | `low-information-beat-density` of `slopless` | Four words for small gestures near each other |
| `en.perception-verb-density` | `line` | `machine` | | `perception-verb-density` of `slopless` | Three verbs of looking in a line of at most 80 words, or two in at most three sentences with at most 45 words. Two sentences are enough: "She looked. He watched." |
| `en.fragment-stacking` | `line` | `machine` | | `fragment-stacking` of `slopless` | Two sentences in a row of two to five words that start with "No"; three sentences without a verb, or two before a closing sentence; or a clause with two short continuations |

- **The mark `lt`** follows [part 7 of the decisions file](../research-sources-decisions.md#7-which-code-rules-does-languagetool-also-report-by-default). Stage 6 compared each code rule with the default rules of LanguageTool once more. This gave the mark to four more rules: `any.same-start`, `en.repeated-sentence-starts`, `en.triple-sentence-repeat` and `en.consistent-spacing`.
- **`so` at the start of a sentence** is a word pattern, not code. It joins `write-good`, `rousseau` and `Openly/So`. "so that", "so on" and "so as to" are exceptions.
- **German words that can stand twice** are exactly the pairs in [the table of the decisions file](../research-sources-decisions.md#german-words-that-stand-twice-in-correct-german), for example "die die", "sie sie" and "teils teils". They come from `GermanWordRepeatRule.java` of LanguageTool. Many of its conditions need word classes. This plugin allows each pair everywhere, so it misses some errors.
- **Quotation marks:** proselint wants curly marks in English. `slopless` and `RedHat/SmartQuotes` want straight ones. The three rules stay separate. They are in the groups `signs`, `machine` and `company`, and all are off by default.

Limits that the user cannot change are those of the source.

**Empty section:** a heading is followed by a heading of the same or a higher level, or by the end of the note. Every line counts as content, with three exceptions: a heading, a line of type `empty`, and a line of a prose type without text and link. So images, tables, files, queries and the line that embeds another note count. This differs from the source on purpose. The source closes a section only at the next heading of the same depth ([measurement](../probe-results.md#empty-section-in-the-source)):

| Headings | Source reports | This plugin reports |
| --- | --- | --- |
| `# A`, `## B`, `# C`, text | A | B |
| `## A`, `# B`, text | Nothing | A |

Five rules of `slopless` use the language library `compromise`: `quietly-filler`, `silently-filler`, `flat-action-cadence`, `generic-signposting` and `fragment-stacking`. They get:

- `quietly-filler`, `silently-filler`, `flat-action-cadence`: the reason "needs word classes".
- `generic-signposting`: the evaluative object, importance and narrow frames get the same reason. The others need no word classes. Two `line` rules hold them: one with an exception for a sentence with concrete details, and one without. The frame that looks at two sentences is the code rule `en.component-assignment`. [Part 10 of the decisions file](../research-sources-decisions.md#slopless-frames-of-generic-signposting) lists all frames.
- `fragment-stacking`: a code rule with the word lists that the source has.

Its three readability formulas are off in the source and use the package `text-readability`. They become the code rule `en.readability-slopless`, which is off by default too. It uses the counts of the other readability rules.

[Section 10 of the research](../research-sources-en.md#10-slopless-0242) sorts all 77 rules into lists and code. Stage 5e starts with this list, and its open points stand on the decision list.

### Module interfaces

**`src/engine.js`**

```js
createEngine({ rules, own, limits, language, groups, onRun, onFail })
  // rules: only those that are on. own: user patterns. groups: titles for the messages
  // limits: { "<name>": number or list }, with the first values of src/limits.js for the names that are missing
  .lines(texts)  // -> one list of matches per text, without overlaps
  .note(lines)   // -> [{ id, matches }] for rules that need the whole note
// match: { offset, length, message, shortMessage?, replacements: [{ value }], rule: { id, category: { id, name } } }
```

The engine runs each user expression once over a batch, between `onRun(id)` and `onRun(null)`. That gives two messages per expression and batch. A phrase of the user is an ordinary word pattern and needs no such message. The engine compiles each user expression separately. `onFail(id)` reports a rule that threw an error, and a user expression that JavaScript cannot read.

**Worker messages**

| Direction | Message |
| --- | --- |
| To the worker, once | `{ rules, groups, state, own, limits, ltOff }`. `groups` holds the titles from `PROSE_GROUPS`. `rules` is `{ any, en, de }`, each as text. `state` maps rule and group IDs to true or false. `ltOff` is true if the rules marked `lt` are off |
| To the worker | `{ n, language, lines: [{ id, text }] }`, or `{ n, language, note: [{ id, type, level, depth, text, bold }] }`. `language` is `en`, `de` or null. `type` is the Thymer line type, `level` the heading size or 0, and `depth` the number of its parents in the note. `bold` lists start and end of each bold part |
| To the worker | `{ n, list: true }`, for the list "Turned off" from stage 3 on, and for the settings tab |
| From the worker | `{ n, matches: { "<line ID>": [...] }, failed: ["<rule ID>"] }` |
| From the worker | `{ n, rules: [{ id, group, title, message, on, ltOff }] }`, the answer to `list`. `ltOff` is true if the rule is off because of its mark `lt`. The settings then show "Off beside LanguageTool" in place of a button that would do nothing. `title` is the words of the pattern in quotation marks. For other rules, it is the message without its variable parts |
| From the worker | `{ running: "<own pattern ID>" }`, and `{ running: null }` |

A rule is on if three conditions hold:

1. It has no mark `lt`, or `ltOff` is false.
2. `state[group]` is not false.
3. `state[id]` is true, or it is absent and either `state[group]` or the rule's own `on` is true.

`n` is the number of the request, so the client recognises an answer that comes too late. The worker holds one engine per language, and one for a null language. A request with an empty `lines` list gets an answer too. The checker uses it to see whether the worker works.

`failed` stays in each answer until the next start of the worker, so no note misses it. The client passes an expression of the user in `failed` to `onOff`, once per ID until the next `configure`.

The request for the whole note holds all lines of the note, without the title. Some lines have the text `null`: those that `proseLines` rejects, lines above 5,000 characters, and skipped lines. No rule checks them, but they count as content. An empty line has the text `""`, and a line with only a link has `<seg/>`. The line that embeds another note belongs to this note, so it is in the request and counts as content. The embedded lines are not in the request, because `read` leaves them out.

**`src/worker-client.js`**

```js
createWorkerClient({ start, clock, onOff })  // start() returns a new Worker. If it throws, that is no answer
  .configure(config)  // ends the worker. An open request gets null
  .check(request)     // starts a worker if none runs -> Promise<answer>. Null: no answer came or configure() ran, and no expression of the user was the cause
  .wake()             // starts a worker that ended because it had no request
  .stop()
```

`onOff(id, reason)` reports an expression of the user that hung or that JavaScript cannot read, and `plugin.js` saves it as off. This needs no `configure`, because the client already left the expression out. After it removed one that hung, the client sends the open request again itself, at most once per expression. [Engine and worker](#engine-and-worker) says under "No answer" what the checker does with null. `check-lines.mjs` shows it. The 5 seconds include the start of the worker and the reading of the rules.

**`src/checker.js`**

```js
createChecker({ read, check, settings, clock, onFindings, onState, wake, now })  // wake: an edit waits for its check. now: the time in ms
  .touch(noteId, { now })  // opened: check after 300 ms. Edited: 1,000 ms after the first edit. now: at once
  .drop(noteId)            // the note was closed
  .refresh()               // after configure(), or a changed language: clear the skipped texts and the kept languages, check all lines of the open notes
  .filter()                // a dismissal or an allowed word changed: show the findings again, without a check
  .plan(picks)             // picks: [{ finding, replacement }] -> { changes, skipped }, at once, from the segments of the last check. replacement null: skip and count it
  .stop()
```

- `read(noteId)` returns LT's `NoteInput`, with `titleEditable: false` and the heading size as `level` and the number of parents as `depth` on each line. `checker.js` has its own type for such a line, because LT's type lacks both. `read` calculates `depth` from `parentId`. It returns null if checking is off, the note is gone, or no editor panel shows it.
- `settings()` returns `{ allowed, checking, dismissed, languages, undecided }`. The checker applies them in the order of [Note language](#note-language).
- A `touch` during a check marks the note as changed, and the checker starts it again.
- `onFindings(noteId, findings)` passes the visible findings after each batch, those with a fix first.
- `onState(noteId, { kind, language, detail })` passes `off`, `checking`, `done` or `error`, and the language. The first call comes at once with the first `touch`, so the panel shows the note while its check waits. `done` with the language null means an undecided language. `detail` is `{ skipped: ["<line ID>"], failedRules: ["<rule ID>"], noteRulesOff, empty, error }`. `empty` is true if the note has no text besides its title. Then the panel does not ask for its language. `skipped` holds lines that are too long and lines that got no answer. `noteRulesOff` is true if the rules for the whole note got no answer. `error` is the text for `error`.
- `plan` also completes a fix that deletes a word, as [Writing fixes](#writing-fixes) describes. It counts a finding without a safe result as skipped.
- Typing does not postpone a check, because the check runs in the worker, and an underline appears only on unchanged text.

**`src/writer.js`**

```js
createWriter({ line, isOpen, idleFor, clock })
  .apply(changes)  // -> Promise<{ applied, skipped, unknown, undo, kept, lost }>; apply(undo) reverts
  .stop()
// change: { noteId, lineId, base, next, fixes }  fixes: number of findings
```

`line(change)` returns `{ segments, write }` or null. It takes the line from `getLineItem`, and if that returns nothing, from the lines of the note. `line` returns `'timeout'` if Thymer does not answer the read. `write(segments)` returns true, false or `'timeout'`. `isOpen(noteId)` says whether an editor panel shows the note. `idleFor(lineId)` returns the milliseconds since the last typing event or edit. `kept` holds the changes that can still work later. `lost` holds the changes that bring back a replaced edit. An open note without the line counts as skipped only. `plugin.js` keeps the last 20 `undo` lists that are not empty. After a revert, `kept` and `lost` take the place of the list if they are not empty. `undo.mjs` shows this.

**`src/store.js`**

```js
createStore(storage, workspaceId, onReset)  // onReset(name): a damaged entry was reset
  .get(name)
  .set(name, change)  // change(old) -> new. Reads the stored entry first. -> false if the browser does not save it
  .exportAll()
  .importAll(text)    // -> { ok: true }, or { error: { name, text } }: the entry, if the error is in one, and what is wrong
```

| Entry | Shape |
| --- | --- |
| `general` | `{ checking: true, languageTool: "auto", undecided: "ask", updateNotice: false, underline: "#1a73e8" }`. `languageTool` is `auto`, `on` or `off`. `undecided` is `ask`, `en` or `de`. `underline` is a colour of six hex digits |
| `rules` | `{ state: { "<rule or group ID>": false }, limits: { commasEn: 4 } }`. A group has `false`, `true` or no entry, a rule the same. An absent ID means "as delivered" |
| `own` | `[{ id, text, regex, fix, message, language, off }]` |
| `allowed` | `["word"]`: a finding on exactly this text is hidden, but not one on a whole sentence, section or note |
| `dismissed` | `["<note ID>:<line ID>:<rule ID>:<text>"]`, the key that LT uses. It hides the same text of that rule in that line. At most 5,000, and the oldest goes first |
| `languages` | `{ "<note ID>": "de" }` |

Each entry has its own storage key and one check function, which `get` and `importAll` share. `set` reads the stored entry again and changes only its own item, so a second tab loses nothing. If the browser does not save it, `get` returns the new value until the reload, and the panel says so. In `own`, `get` drops only a damaged item and keeps the others. An import refuses the file and names the item. A version number comes with the first change of a format, and its absence means the first format. The export is one JSON object with the six entries. An import checks all entries before it replaces any. It refuses a file without one of the six entries, and one with another entry. If the browser saves only a part, the import takes that part back.

**Own patterns:** the ID is `own.` and 8 random characters, so a new pattern never gets the dismissals of a deleted one. The group is `own`.

- With `regex: false`, `text` is one phrase: one or more words in any case, with spaces between them. Another phrase is another pattern. `*` stands for zero or more letters or digits inside a word, also umlauts. A word cannot be `*` alone. The phrase becomes a word pattern, and its `fix` copies the form of the match.
- With `regex: true`, it is a JavaScript expression with the flags `giu` on one line. `\b` and `\w` know the letters of English and German.
- `fix` is one text. In an expression, the text stays as the user typed it, and `$1` to `$9` insert a bracket group of the original match. An empty `fix` makes the finding advice, so an own pattern never deletes text.
- An empty `message` gives the standard text.
- A phrase that can never fit is refused too: one with an address, a path or a link, and one that goes over the end of a sentence.
- `off` alone says whether a pattern is on. "Turn off this rule" sets it, and `rules.state` holds no own ID. The state "all" of the group turns on no pattern that is off, because it can be one that hung.
- `language` is `en`, `de` or `any`. `any` also runs in an undecided note.

**`src/language.js`:** `detect(texts)` returns `en`, `de` or null. The word lists and the threshold of 15% are in the prototype file `language.mjs`, with 88 German and 80 English words. The implementer copies them. The function removes each `<seg/>` first. The checker applies the user's choice and the setting. `decide` in the prototype file shows the order.

**`src/view.js`**

```js
renderPanel(root, model, actions)      // root: the <div class="prose-panel"> in the shadow root
renderSettings(root, model, actions)
renderCard(root, finding, actions)
```

Each function draws from its arguments alone and calls `actions` on a click. LT's `view.js` is the pattern for a redraw that keeps the focus and unsaved input, with one change. Inside a shadow root, `document.activeElement` is only the host, so `view.js` reads `root.getRootNode().activeElement`. `page.mjs` shows this. If the control is gone, the nearest one that changes no note gets the focus. A second press of a key within 500 ms does nothing there, as the second click of a double-click.

| Function | `model` or `finding` | Stage |
| --- | --- | --- |
| `renderPanel` | `title` of the shown note. `state`: `{ kind, language, detail }` from `onState`. `languageChoice`: `en`, `de` or `auto`, as the user chose. `groups`: `[{ id, title, findings }]`, sorted by the number of findings | 1 |
| `renderPanel`, and `renderSettings` for `notice` and `waiting` | `notice`: the counts of the last action. `waiting`: true from the call of `apply` until its answer. `off`: `[{ id, title, group, groupOff }]`, the list "Turned off", where `group` is true for a group, and `groupOff` is true for a rule whose group is off. Each group in `groups` also has its `state`: `off`, `recommended` or `all`. `undoTitle`: the note title of the list that a revert would take, or null | 3 |
| `renderPanel` | `ltOff`: the rules with the mark `lt` are off because LT is active | 6 |
| `renderCard` | The finding | 2 |
| `renderSettings` | `groups`: `[{ id, title, state, rules: [{ id, title, message, on }] }]`. `limits`: the table of `src/limits.js` with the values of the store. `own`, `allowed` and `general`, as in the store. `failed`: the last request for the rules got no answer, so `groups` can be null or those of before. `ownState`: the state of the group `own`. `dismissed`: their number. `notices`: what happened to the settings. `imported`: the answer to the last import | 5a |

| Action | Called from | Stage |
| --- | --- | --- |
| `onGeneral(change)` for `checking`, `onCheckNow()`, `onLanguage("en", "de" or "auto")`, `onJump(finding)` | Panel | 1 |
| `onFix(finding, replacement)`, `onIgnore(finding)`, `onAllowWord(finding)` | Panel and card | 3 |
| `onRule(id, on)` | Panel, card and settings | 3 |
| `onGroup(id, "off", "recommended" or "all")` | Panel and settings | 3 |
| `onRevert()` | Panel | 3 |
| `onFixAll(picks)`: all findings of the group or rule, with `replacement: null` where the engine gave no mark | Panel | 4 |
| `onTab("findings" or "settings")` | Panel and settings | 5a |
| `onLimit(name, number or list)`, `onOwn(pattern)`, which adds a pattern or changes the one with its ID, `onRemoveOwn(id)`, `onGeneral(change)` for the other settings | Settings | 5a, and `languageTool` in 6 |
| `onAllowed(list)`, `onShowIgnored(key)`, or without a key for all | Settings | 5a |
| `onExport()`, `onImport(text)`, and `onList()`, which asks for the rules again | Settings | 5a |

What an action calls after it saved its setting:

| Action | Calls |
| --- | --- |
| `onIgnore`, `onAllowWord`, `onAllowed`, `onShowIgnored` | `checker.filter` |
| `onRule`, `onGroup`, `onLimit`, `onOwn`, `onRemoveOwn`, `onImport`, `onCheckNow`, and `onGeneral` for checking or the rules that LanguageTool also reports | `client.configure`, then `checker.refresh` |
| `onLanguage`, and `onGeneral` for undecided notes | `checker.refresh` |
| `onFix`, `onFixAll` | `checker.plan`, then `writer.apply`, then `checker.touch` with `now` |
| `onRevert` | `writer.apply`, then `checker.touch` with `now` |

`onLimit` accepts a list for `requiredTerms` and `recommendedTerms`.

The export downloads a file. The import opens the file dialog of the browser.

### `plugin.js`

| Event | Action |
| --- | --- |
| Start, `panel.focused`, `panel.navigated`, `panel.closed`, `reload` | Compare the open notes with the known ones. `activeId` is the note that had the focus last, and the panel shows it. "Go to line" moves the panel that had the focus last, if it still shows the note, and otherwise the first one that does. `touch` new ones, `drop` closed ones. `reload` also calls `refresh` |
| `lineitem.created`, `.updated`, `.deleted`, `.undeleted`, `record.updated` | `touch` the note if an editor panel shows it, also for an edit from another device. A deleted note: `drop` |
| `lineitem.moved`, `record.moved`, or an event without a note | `touch` all open notes |
| `keydown`, `beforeinput`, `input`, `cut`, `paste` and `drop` on `window` in the capture phase, `lineitem.updated` | Store the time for the writer |
| Command "Check this note", "Open panel", "Turn checking on or off" | `onCheckNow`. Open the panel and put the focus into it. `onGeneral` with `checking` |
| Every 2 seconds | `CSS.highlights?.has("lt-issue")`. If the answer changed: `configure`, then `refresh` |
| Unload | Set `unloaded`, so a late answer has no effect. Remove these listeners of `window`, the event handlers (`events.off`) and the commands (`remove()`). Stop the checker, writer, worker, underlines, card, observer and timer. Release the Blob URL |

Six parts are deliberate copies from LT's `plugin.js`: reading a note, opening the panel, `panelOpen()`, moving to a line, the note with the last focus (`activeId`), and the write with its time limit (LT's `plugin.js:410-473`). LT does not export them. A comment in each copy names the original. A ticket for LT proposes to share the writer at LT's next release.

`plugin.js` adds a `<div class="prose-host">` to the element of the panel, or finds the one of an earlier start. This `<div>` gets the shadow root, because a second `attachShadow` on the same element throws. Thymer keeps the element when the user opens a note in the same place, and a shadow root on that element would hide the note. The shadow root holds a `<style>` element with `PROSE_PANEL_CSS` and one `<div class="prose-panel">`. The second is `root` for `view.js`, so a redraw never removes the styles. The plugin draws only while `panelOpen()` says that the element still shows the panel. Stage 1 checks in Thymer that no shortcut of Thymer runs while the user types in the panel. If one does, the panel stops the key events at its shadow root.

### Bundle

`dev.js` bundles `src/worker.js` first. It passes the result and the rules to the main bundle with the `define` option of `esbuild`, as constants. The option `charset: "utf8"` keeps umlauts at 2 bytes, and stage 0 tests umlauts in the large bundle. `src/globals.d.ts` declares the constants, and tests set them on `globalThis`.

| Constant | Content |
| --- | --- |
| `PROSE_WORKER` | The worker, as text |
| `PROSE_RULES` | `{ any, en, de }`, each as text, without `from` |
| `PROSE_GROUPS` | The titles of the groups from `rules/decisions.json` |
| `PROSE_PANEL_CSS` | `src/panel.css`, as text |
| `PROSE_VERSION` | The version in `package.json` |

The plugin makes one Blob URL from `PROSE_WORKER` at its start and keeps it until unload. `start()` returns `new Worker(url)`. T1 tests this form.

`npm run dev` builds again when a file in `src/` or `rules/built/` changes, so the worker and the rules are never old. The option `define` is fixed for an `esbuild` context, so each change makes a new context.

Hot reload is a switch in Thymer that lets a local program replace the code of one plugin. It stores the plugin in the browser and has a limit of a few megabytes there. So hot reload loads only a small helper plugin, which gives access to the SDK. `dev.js` and the live tests then load the real plugin with the SDK call `savePlugin`, through [`test/live/plugin.js`](#tests).

### Files

All files are new, except `docs/probe-results.md`. In the column "Stage", 5 means several parts of stage 5.

| File | Stage | What and why |
| --- | --- | --- |
| `.gitignore` | 0 | `node_modules/`, `.beads/`, `.claude/`, `tasks/`, `.env`, `rules/cache/`, `test/live/results/`, and `/*.md` except `README.md` and `NOTICE.md` |
| `docs/development.md`, `.github/workflows/check.yml` | 6 | How to build and test, and the checks on GitHub |
| `LICENSE`, `README.md`, `package.json`, `package-lock.json`, `.npmrc` | 0 | Setup. `.npmrc` has `allow-git=root`, which npm 12 needs. Scripts: `test:live` in stage 0, and `dev`, `build`, `check`, `test`, `rules` in stage 1. The README covers use, privacy, limits and how to propose a rule. It says that LT is optional and adds spelling and more grammar. The user guide in it grows with each stage |
| `NOTICE.md` | 1, 5, 6 | Written by the compiler |
| `jsconfig.json` | 1 | From LT, with `maxNodeModuleJsDepth: 1`, `src/globals.d.ts`, `rules/**/*.js` and `dev.js` in `include`, and `rules/cache/` in `exclude` |
| `plugin.json` | 1 | `ver`, `name` ("Prose"), `icon` and `description`, as in LT. `custom` is empty |
| `thymer-plugin.json` | 1 to 6 | `id`, `name`, `author`, `version`, `type: "global"`, `description`, `homepage`, and `files` with `config`, `js` and `css`, as in LT. Each release changes `version`, also in `package.json`, and a test compares both |
| `docs/reference/thymer-types.d.ts`, `docs/reference/NOTICE.md` | 1 | Copy of the SDK types and its origin |
| `dev.js`, `src/globals.d.ts` | 1 | See [Bundle](#bundle). `dev.js` starts from LT's and also checks the size (G10) |
| `.github/workflows/check.yml` | 6 | `npm ci`, `npm run check`, `npm test` |
| `rules/sources.json`, `rules/fetch.js` | 0 | All sources with their stage. Download into `rules/cache/`, with checksums, and `--record` |
| `rules/report.js` | 1, 6 | `node rules/report.js <folder>` prints the report of T3. It reads the `.txt` files of a folder outside the repository, with one Thymer line per text line, and takes the language from `detect`. For these notes it prints only counts and rule IDs, and never their text. The pairs of text come from the examples of the rules. It also runs the rules that are on over LanguageTool's correct example sentences, and lists the hits by rule. It reads these sentences from `rules/cache/` |
| `rules/readers/lists.js` | 1, 5 | Word lists of all sources that are plain lists |
| `rules/readers/diction.js`; `vale.js`, `proselint.py` with `proselint.js`; `german.js`; `slopless.js` | 5b; 5c; 5d; 5e | One reader per format |
| `rules/readers/languagetool.js` | 6 | See above |
| `rules/manual/*.json`, `rules/decisions.json`, `rules/built/*.json` | 1, 5, 6 | They grow with each source |
| `rules/compile.js` | 1, 5, 6 | The name of the last included source, and the rule fields of the current stage. Reads, merges, compares coverage, runs examples and the stress test, writes `rules/built/` and `NOTICE.md` |
| `src/words.js`, `src/language.js`, `src/limits.js` | 1 | As above. The compiler uses `words.js` too |
| `src/engine.js` | 1, 5, 6 | As above. The compiler uses it too |
| `src/own.js` | 5a | Turns an own phrase into a word pattern and an own expression into a regular expression, and says why the engine cannot use one. The engine and the settings tab use it, and later the import |
| `src/worker.js`, `src/worker-client.js` | 1, 3, 5, 6 | As above. `worker.js` holds the switches. The list of rules in stage 3, user expressions in stage 5a, `ltOff` in stage 6 |
| `src/checker.js` | 1, 3, 4 | As above. Dismissals and `plan` in stage 3, overlapping fixes in stage 4 |
| `src/store.js` | 1, 3, 5a | As above. `allowed` and `dismissed` in stage 3, `own`, export and import in stage 5a |
| `src/view.js` | 1 to 6 | See the two tables in [Module interfaces](#module-interfaces) |
| `src/coderules/any.js` | 1 | See [Rules written as code](#rules-written-as-code) |
| `src/coderules/en.js` | 1, 5 | The same |
| `src/coderules/de.js`, `slop.js`; `slopless.js` | 5d; 5e | The same |
| `src/writer.js` | 3, 4 | As above. Several lines in stage 4 |
| `plugin.js` | 1 to 6 | The plugin class. The commands "Prose: Check this note", "Prose: Open panel" and "Prose: Turn checking on or off" in stage 1. The revert lists in stage 3. Card adapters and observer in stage 2, the switch for LT in stage 6 |
| `src/panel.css` | 1, 5a | Styles of the panel in stage 1, and of the settings tab in stage 5a. The build puts them into the bundle |
| `plugin.css` | 1, 2 | An empty file in stage 1, because the manifest names it. In stage 2, the dashed underline, and the card. The colour is the variable `--prose-underline`, which `plugin.js` sets on the page from the settings and removes at the unload. The first colour is the blue `#1a73e8`. The red wavy line belongs to LT. `.prose-card` needs the rules of LT's `.lt-card` for position and size, with `margin: 0`, `box-sizing`, `max-width` and `overflow-y` |
| `dist/plugin.js` | 1 to 6 | Committed bundle |
| `docs/probe-results.md` | 0 to 6 | The results of the trials |

### Tests

| File | Stage | Main cases |
| --- | --- | --- |
| `test/words.test.js` | 1 | Umlauts, hyphens, both apostrophes, contractions, sentence ends, abbreviations, `<seg/>` |
| `test/engine.test.js` | 1, 5, 6 | Each field of the format in the stage that brings it. Overlaps (G2), a chain of three overlaps, a fix inside a sentence with its own finding. Capital letters: "iPhone", "UTILIZE", a German noun. A message with parts, a rule that throws, an unreadable user expression. An exception of a `line` rule, a match that touches `<seg/>`, a rule that only lowers a capital, two equal findings, German letters in an own expression. A replacement that is not safe: a deleted word before a comma and in brackets, and "a" before "approximate" and before a deleted "extremely". A `find` with a capital in the text, with and without `case`. An own phrase with `*` and an umlaut. An own expression with a look at its neighbours, `$1`, and a fix equal to the text |
| `test/compile.test.js` | 1, 5, 6 | Merging, double IDs, default state, a missing or unknown source entry. The build also stops at a slow expression, a slow complete rule, a slow code rule, a wrong `count`, a source without a notice, and a message with `\` and a digit. It skips the sources after the last included one and names them. Before version 1.0, it skips none, and no reason starts with "Not built yet". `NOTICE.md` holds the texts that the owner decided. A template of `slopless` fits each listed value and no mixture. A word pattern merged in a later stage keeps its ID and group. The coverage table names each source of the finished stages, and all sources at stage 6 (G1) |
| `test/readers.test.js` | 1, 5, 6 | One small sample per format. For proselint, a saved sample of the JSON |
| `test/coderules.test.js` | 1, 5 | Cases from the tests of the source, and both cases of the empty section. For each check with several sources, one exception of each source |
| `test/language.test.js` | 1 | English, German, short, mixed, and the six other languages of the measurement |
| `test/worker-client.test.js` | 1, 5a | New configuration, no answer, a crash, an empty request. No start without a request, one start per failed request, and a `start()` that throws. In stage 5a: a hanging or unreadable expression, two hanging ones in one request, one report per expression, and a timeout after it has ended |
| `test/checker.test.js` | 1, 3, 4 | Batches, kept finding objects, note changed during a check, titles, segments, language (G9), an English heading before German text, a kept language, a request with only the changed lines, and a line whose text stays but turns bold. Batch 1 answers and one line in batch 2 always hangs: only this line is skipped, and the next check does not send it. A broken worker stops the checks. A setting that changes during the empty request does not. The rules for the whole note hang. The search stops after three lines that hang. In stage 3: dismissals, and each case of a deleted word. In stage 4: overlapping fixes |
| `test/store.test.js` | 1, 5a | Damaged entry, full storage, and two tabs that change different items of one entry. In stage 5a: one damaged item of `own`, export and import (G7), and settings of an older version after an update |
| `test/view.test.js` | 1 to 6 | States, keyboard, HTML in a message, and the parts of each stage. A redraw inside a shadow root keeps the focus, the text and the caret. A group with 101 findings |
| `test/plugin.test.js` | 1, 2, 3, 5a, 6 | Embedded lines, edits from another device in an open and in a closed note, the language for undecided notes, CUJ 5, 6 and 7, start without `lt-issue` (G12), no write while checking (G5), blocked network (G3), unload, a second start with the same shadow root. The styles of the panel after two redraws. An empty section that holds only a line with an embedded note, which gives no finding. The card adapters and the observer in stage 2. The revert lists in stage 3: at most 20, a closed note, a note that closes during the revert, a double-click. In stage 5a: the startup notice with a newer, an equal and an older version, without a network and switched off, an export and an import through the file dialog, and a failed save. The switch for LT in stage 6 (G11) |
| `test/bundle.test.js` | 1 | Size (G10), and the plugin registers no name of LT |
| `test/writer.test.js` | 3, 4 | Key press during the wait, changed line, refused write, no answer, two calls at once. A line that has another text at the second reading. Revert of one line, a note that closes during the wait, and a deleted line that does not block an older revert list. In stage 4: several fixes in one line, many lines, a double-click on "Fix all" (G6) |
| `test/examples.test.js` | 5, 6 | All examples in `rules/built/examples.json`. LanguageTool's come in stage 6 |
| `test/samples/` | 1, 5, 6 | One small sample per format for the reader tests. The proselint sample is the JSON of `proselint.py` |
| `test/fakes.js` | 1 | From `test/fakes.js` of LT. New: `getBoundingClientRect`, all line types with `getHeadingSize`, a highlight list on `CSS`, and a shadow root that hides its focus from `document.activeElement`, as a browser does. The fake worker can answer, hang, crash, and hang after `running` |

`npm test` runs `node --test --test-timeout=5000 test/*.test.js`. The examples run as one test with its own limit of 60 seconds, which overrides the general one.

**Inside Thymer**, `npm run test:live`, on the desktop and on the web:

| File | Stage | Cases |
| --- | --- | --- |
| `test/live/run.js` | 0 | Connects through the Chrome debugger, port 9222 for the browser and 9223 for the desktop app. Starts both on a hidden screen. Prepares the plugins, as described below. Puts the panels back at the end, or at the next start after a killed run. Creates its scratch notes in the collection "Notes", or else in the first collection that is not a journal, with `createRecord`. This gives the ID of the note, or null, which stops the run. Deletes them with `trash`. A collection is a set of notes in Thymer |
| `test/live/helper.js` | 0 | The helper plugin for hot reload, see [Bundle](#bundle) |
| `test/live/plugin.js` | 0 | Finds the plugin "Prose (test)" or creates it, loads a bundle into it, and moves it to the trash at the end of the tests. `dev.js` uses it too and keeps the plugin |
| `test/live/start.live.js` | 0 | T1, T6, and a bundle just under 5 MiB |
| `test/live/two-plugins.live.js` | 2, 3, 6 | T5 in stage 2, with an underline of LT inside a longer one of ours and a late finding of LT, the buttons of T5 and CUJ 4 with clicks in both cards in stage 3, CUJ 8 in stage 6 |
| `test/live/writer.live.js` | 3, 4 | CUJ 1 and 3 in stage 3. T4a in stage 3. T4b and CUJ 2 in stage 4. For T4a, the runner opens a second client. This is a second tab if Thymer treats it as another device, otherwise a second browser profile on port 9224. It edits the same line while the writer waits |
| `test/live/speed.live.js` | 1, 5, 6 | The speed for T3 from stage 1 on. G4 in both workspaces in stage 6 |

`npm run test:live -- <file>` runs one file. The runner works in these steps:

1. It reads three environment variables: `PROSE_WORKSPACE_LT` and `PROSE_WORKSPACE_ALONE` (the names of two test workspaces, one with LT and one without) and `PROSE_DESKTOP_APP` (the path of the desktop app). `npm run test:live` also reads them from the ignored file `.env`. Both names can be the same workspace. It skips a client that is not signed in and says so.
2. It creates the empty plugin "Prose helper" and enables hot reload on it, without a person. After the last file, or after a file that failed, it moves each plugin with this name to the trash. If another plugin has hot reload in this client, that plugin gets it back at the end. The runner puts the helper of [Bundle](#bundle) there, which gives the test access to `data` of the SDK.
3. `test/live/plugin.js` looks for the plugin "Prose (test)". Only if it is missing, it creates the plugin with `createGlobalPlugin()`. It fills it with `savePlugin` (configuration and code) and `saveCSS`.
4. It stops and starts LT with `trashPlugin()` and `untrashPlugin()`. These calls return nothing, so the runner waits until the highlight `lt-issue` is gone or back.
5. It answers all requests of LT to its server locally through the Chrome debugger (`Fetch`), after a fixed 200 ms. The tests therefore send no text to a server and need no real key. If none is stored, the runner saves the word "placeholder" as the user name and the key of LT in the test workspace, and removes it at the end. In a test in Node, LT 0.2.0 sent its request with this key. It also answers the request of the update notice. Without a version from the test, that request fails, as without a network.

These calls are in the SDK types. Stage 0 confirms that they work this way.

All live cases that do not need LT run in the workspace without it (G12). A behaviour gets a live case only if Node cannot show it.

**Where each goal and journey is tested**

| Goal | Test |
| --- | --- |
| G1 | `compile.test.js` |
| G2 | `engine.test.js` |
| G3, G5, G11, G12 | `plugin.test.js` |
| G4 | `speed.live.js` |
| G6 | `writer.test.js`, `writer.live.js` |
| G7 | `store.test.js` (also after an update), `view.test.js`, `engine.test.js` |
| G8 | `two-plugins.live.js` |
| G9 | `checker.test.js` |
| G10 | `bundle.test.js`, `dev.js` |
| G13 | Report of T3, and the owner's limit |
| CUJ 1, 2, 3 | `writer.live.js` |
| CUJ 4, 8 | `two-plugins.live.js` |
| CUJ 5, 6, 7 | `plugin.test.js` |

### Verification Plan

| Check | Command | Passes when |
| --- | --- | --- |
| Types and bundle, from stage 1 | `npm run check` | No type error, and `dist/plugin.js` equals a new build |
| Tests | `npm test` | All pass |
| Rules | `npm run rules` twice | No missing source entry, and no change the second time |
| Inside Thymer | `npm run test:live` | The trials and limits of the stage pass |

**Commands**

| Command | From stage | What it does | Network |
| --- | --- | --- | --- |
| `npm run rules` | 1 | Runs the compiler on `rules/cache/`. It downloads only a file that is missing there, and compares its checksum | Only for a missing file |
| `npm run check` | 1 | Types, and the comparison of the bundle | No |
| `npm test` | 1 | All tests in Node | No |
| `npm run build` | 1 | Writes `dist/plugin.js` and prints its size | No |
| `npm run dev` | 1 | Builds after each change and loads the plugin into Thymer | Thymer only |
| `npm run test:live` | 0 | The tests inside Thymer | Thymer only |

The implementing agent runs all commands and copies the results into `docs/probe-results.md`. GitHub runs everything except `rules` and `test:live`.

**Steps that need a person**

The owner is needed at two times: once at the start, and once before the publication. Between them, the work stops only if T1 fails or if the bundle is above the limit of Thymer, because both change what the plugin is.

| Step | Why |
| --- | --- |
| Start: sign in to Thymer in the test browser profile and the desktop app, if they are not signed in yet. The runner keeps the profile. A second browser profile is needed only if a second tab cannot act as another device | A program must not enter the password |
| Start: approve the question to the LanguageTool project before it is posted | It is public |
| End: answer the decision list once | It holds the owner's choices of behaviour |
| Start: name a collection whose notes the runner may read on this computer for T3. The runner copies them to a folder outside the repository and deletes the copies after the report. Without this, T3 uses public texts in both languages, and the decision list says so | Only the owner can allow this |
| End: approve the GitHub repository, the first push and the release, in the same answer | They publish something |

`npm run dev` uses the same hot reload.

### Decision list

`docs/decision-list.md` collects each point that the owner could decide differently. The implementing agent takes the default of this design, or the most careful choice if there is none, and continues. Each point has one row: the question, the choice, the reason, and what changes with another answer. A choice must be a change of data, such as an entry in `rules/decisions.json`, so that a later answer is cheap. The list holds at least:

- the groups in `defaultOn`, and the noise limit with the rules that it disabled
- the final form of the 108 German headings, and of the 77 rules of `slopless`
- the entries of GNU Diction that got a fix
- all reasons written by hand
- the pairs of text from T3 that look doubtful
- each trial, goal or licence that did not pass, with its fallback

No source is removed this way. The owner answers the whole list once, before version 1.0.

### Conditions between the stages

- **Before stage 1:** T1 passes. T6 and T2 have a result, and a failed point stands on the decision list.
- **Before stage 3 is complete:** T4a passes. If it still fails after a repair of the writer, the fix buttons stay off, and the point goes on the decision list.
- **Before stage 4 is complete:** T4b passes. If it still fails after a repair of the writer, the bulk action stays off, and the point goes on the decision list.
- **Before the rules of stage 5d:** the table of the German headings is complete.
- **Before version 1.0:** the owner has answered the decision list. All sources are in or have the owner's decision, no source entry is missing, and G4, G10 and G13 hold. The owner has decided whether to wait for the answer of the LanguageTool project.

---

*Drafted with EGM*
