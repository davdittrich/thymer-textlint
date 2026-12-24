# Prose for Thymer

Prose checks the style of your English and German notes in [Thymer](https://thymer.com). It finds phrases such as "in order to", doubled words, and brackets that nobody closed. You see each finding in a panel and as a dashed line in the note, often with a button that writes the better text.

- **It works on your device.** Checking needs no account, no key and no network.
- **You decide.** Prose changes a note only after your click, and one click takes the change back.
- **It starts quiet.** The rules come from more than 20 open style guides and linters. About a third of them are on at first, mostly those with a replacement. The rest wait in the settings.
- **It checks style, not spelling.** For spelling, add [LanguageTool for Thymer](https://github.com/davdittrich/thymer-languagetool). It is optional, and both work side by side.

This is version 0.1.1. It makes one rule faster and changes nothing else. I tested version 0.1.0 in the Thymer desktop app. Earlier builds also passed in the web app. Nobody has tried it in the mobile app yet.

## Install

A plugin runs with your access to the workspace, so read the code before you install it.

1. In Thymer, open the **Plugins** panel.
2. On the **Global Plugins** tab, open **Add plugin** and select **Install from URL**.
3. Paste `https://github.com/davdittrich/thymer-textlint`.
4. Select **Load Plugin**, look at the details, then select **Install**.

Then open a note and run the command **Prose: Open panel**. To update later, select **Check for updates** in the Plugins panel. Your settings stay.

## Use

### Check a note

Prose checks each note when you open it, and again about a second after an edit. That includes edits from another device. The panel shows the findings of the note that you used last, each with the words around it. "Go to line" shows the place in the note.

In the note, a dashed line marks each finding. Rest the mouse pointer on it, or tap it, to open a card with the message and the replacements. A finding in the title, or one that crosses a link or a change of the format, appears only in the panel.

Prose checks a note in one language. It guesses English or German from the common words of the note, and you can choose another one in the panel. Your choice stays until you choose "Automatic". If the language is unclear, the panel asks you, and until then only the few rules for all languages run.

The command palette has three commands:

| Command | What it does |
| --- | --- |
| **Prose: Check this note** | Checks all open notes again, from the start |
| **Prose: Open panel** | Opens the panel and puts the keyboard focus there. Tab moves between the buttons, and the space bar presses one |
| **Prose: Turn checking on or off** | Stops all checks, or starts them again |

While you type in a field of the panel, the shortcuts of Thymer and Ctrl+Z do nothing. Press Tab to leave the field.

### Fix a finding, and take a fix back

Some findings name a better text, as in `Use "to" instead of "in order to".` A button in the panel or in the card writes it. If the replacement would damage the sentence, you get advice without a button, as in `Consider "choice" instead of "option".`

- **"Fix all"** beside a group fixes the findings that leave no choice. `Replace 6 x "utilize" with "use"` does the same for one rule. If a rule offers two texts, you choose, even if only one of them fits the sentence.
- **Prose never writes while you type.** It waits until you have paused for 1.5 seconds. If the line has changed since the check, it skips the fix. The panel counts the fixes that it applied and skipped. If two fixes overlap, click a second time for the rest.
- **"Revert last change"** restores the text before the last fix, or before a whole "Fix all". Prose remembers the last 20 until you reload the page. It leaves a line alone that has changed since.

Use "Revert last change" and not Ctrl+Z to take a fix back. Ctrl+Z can also remove text that you typed.

### Choose what Prose reports

Each group of rules has three states in the panel: "off", "recommended" (as installed) and "all".

| Group | Finds | At first |
| --- | --- | --- |
| Wordy phrases | "in order to", officialese such as "seitens", too many nouns such as "Durchführung" | On |
| Names and spelling | `github` for `GitHub` | On |
| Repeated words, unmatched brackets and quotes, empty sections | "the the", a lost bracket, a heading without content | On |
| LanguageTool: grammar and style | Grammar rules that need no server | On |
| Word choice, weak and vague words, clichés and jargon | Wrong or weak words, fillers such as "quasi" | Partly on |
| Passive voice | English and German passives | Off |
| Considerate language | "chairman" | Mostly off |
| Words that are rarely offensive | "cemetery" | Off |
| Length and readability, punctuation and signs | Long sentences, sentences that are hard to read, missing spaces | Mostly off |
| Machine-written text, company style guides | Patterns of generated text, the house rules of Microsoft, Google and others | Off |

"Settings" in the panel lists every rule, with a search field. There you also set the limits, for example how many commas a sentence may have, and the colour of the lines.

To silence one finding, open the "…" beside it, or its card:

- **Ignore here** hides this text of this rule in this line.
- **Always allow this word** hides findings on exactly this text in all notes.
- **Turn off this rule** stops the rule everywhere.

The settings bring each one back. "Show all ignored findings again" has no undo.

### Your own patterns

Add your own phrases under "My patterns" in the settings. `*` stands for letters or digits inside a word, so `touch b*` finds "touch base" and "touch bases". Type a replacement to get a button, or leave it out to get advice. A pattern can check all notes or only those in one language.

You can also type a regular expression of JavaScript. Upper and lower case do not matter, and `$1` to `$9` insert a group in brackets into the replacement. If an expression needs more than 5 seconds, Prose turns it off and tells you.

### Prose beside LanguageTool

With both plugins, one word can have both lines and both cards. While LanguageTool runs, Prose turns off its own rules that LanguageTool also reports, so you don't see one problem twice.

Prose sees only whether LanguageTool runs, and not whether it checks this note. If you excluded a collection in LanguageTool, or its key is missing, neither plugin may report a problem there. Set "Rules that LanguageTool also reports" to "Always on" to close this gap.

### Move your settings

Your settings live in this browser. "Export settings" saves them as `prose-settings.json`, and "Import settings from a file" replaces them with those of a file, without an undo. The file contains words from your notes, so look at it before you share it.

## Privacy

No note text leaves your device. Prose sends one kind of request, and only if you turn on "Look for a newer version at each start". It then reads a public file from GitHub at each start of Thymer. The request holds no note text and no setting. GitHub sees your IP address, your browser and the web address of your Thymer account, but not which note is open.

## Limits

- Prose knows English and German only.
- It skips a line with more than 5,000 characters, and the panel names the line. The same happens to a line that takes too long.
- Rules are patterns. They don't understand your sentence, so some findings are wrong. Turn off a rule that annoys you.
- Settings do not sync between devices. Use the export.

## How it works

```mermaid
flowchart LR
    T[Thymer note] -->|open, edit| P[plugin.js]
    P --> C[Checker]
    C -->|changed lines| W[Engine in a Web Worker]
    W -->|findings| C
    C --> V[Panel, dashed lines, cards]
    V -->|your click| R[Writer]
    R -->|one fix, or its revert| T
```

The checker (`src/checker.js`) sends only the lines that changed. The engine (`src/engine.js`) runs in a background thread, so a check does not hold up your typing. The first 20 lines of a note go first, so a long note shows findings at once. After five minutes without work, the thread ends and frees its memory. The next edit starts it again.

Only `src/writer.js` changes a note. It compares the line with the text that was checked before it writes. A build step (`rules/compile.js`) turns the sources into the rules in `rules/built/`, and no rule is downloaded later.

For the reasons behind this, read the [design](docs/designs/thymer-textlint.md). To build and test the plugin, read [Development](docs/development.md).

## Propose a rule

Open an [issue](https://github.com/davdittrich/thymer-textlint/issues) with an example sentence, the better sentence and the source of the rule. Wrong findings are welcome there too: the sentence and the message are enough.

## License

The code of Prose is under GPL-3.0-or-later, see [LICENSE](LICENSE). The built plugin also holds data of other projects, so as a whole it is under GPL version 3 only. [NOTICE.md](NOTICE.md) lists each source with its licence.

Prose is not affiliated with Thymer or LanguageTool.
