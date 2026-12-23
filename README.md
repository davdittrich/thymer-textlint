# Prose for Thymer

A local style checker for English and German notes in [Thymer](https://thymer.com). The plugin is in development, and there is no release yet.

## Use

There is nothing to install yet. The user guide grows with the plugin.

### Check a note

- Prose checks each note that you open, and again about a second after an edit, also after an edit from another device. The panel shows the findings of the note that you used last. Below each message stand the words around the finding. "Go to line" shows the place in the note.
- A dashed line marks each finding in the note. It is blue at first, and "Colour of the underlines" in the settings changes it. Rest the mouse pointer on it to open a card with the message and a button for each replacement. With a finger, tap on the line. A finding in the title, or one that crosses a link or a change of the format, has no line.
- Prose checks each note in one language, English or German. It takes the language from the common words of the note, without the title. The panel shows it, and you can choose another one there. Your choice stays until you choose "Automatic". If the language is unclear, the panel asks, and only rules for all languages check the note.
- Three commands are in the command palette: "Prose: Check this note", "Prose: Open panel" and "Prose: Turn checking on or off". "Check this note" checks all open notes again. The panel has buttons for the first and the third.
- To use the panel with the keyboard, run the command "Prose: Open panel". Then press Tab to go to a button, and the space bar to press it. A click in the note goes back to the note. While you type in a field of the panel, no shortcut of Thymer runs, and Ctrl+Z does nothing. Press Tab to leave the field first.
- If a line takes too long, Prose skips it and names it in the panel. It checks this line again after a change of its text or after "Check this note". If the rules for the whole note take too long, they stay off for this note until "Check this note", and the panel says so. The other rules continue.

### Fix a finding, and take a fix back

- If a phrase has a better one, the finding names it, as in `Use "to" instead of "in order to".` Prose leaves it out if it would damage the sentence, and then gives advice only, as in `Consider "choice" instead of "option".` These findings stand first in each group. A button in the panel and in the card applies the replacement.
- "Fix all" beside a group fixes all its findings whose rule has exactly one replacement, or whose other replacements only follow from the first one. If a rule has two and only one fits the sentence, you still choose. A button such as `Replace 6 x "utilize" with "use"` does the same for one rule. Both appear from two such findings on. The other findings of the group or rule count as skipped. So does one of two fixes that overlap or that stand side by side if one deletes a word. A second click fixes what is left. A group shows 100 findings, and a button shows more. "Fix all" includes those that are not shown.
- After a click, Prose waits until you have not typed for 1.5 seconds. It then writes only if the line still has the text that it checked. Otherwise it skips the fix. The panel shows how many fixes it applied and skipped. If the panel is closed, a short message shows it.
- "Revert last change" in the panel restores the text before the last fix. One click also takes back a whole "Fix all". Prose remembers the last 20 fixes until you reload the page. It does not revert a line that has changed since the fix. If a fix replaced an edit that another device made in the same instant, the message says so, and the button brings that edit back. Use this button and not Ctrl+Z: Ctrl+Z can also remove text that you typed.

### What Prose reports

- Prose also reports a word that stands twice, a bracket or quotation mark without a partner, and a section without content. An embedded note counts as content.
- Passive voice in English and German is off at first, because most texts have much of it. Turn on the group "Passive voice" in the settings. For the same reason, the rules for "it is" and for three dots after a word (`...`) are off. So are rules whose replacement is mostly wrong, for example "function" to "act". You can turn on each one.
- Advice about word choice is off at first, for example weak words, considerate language ("chairman") and words that are rarely offensive ("cemetery"). Turn on such a group in the settings. "He or she" gives no finding. The advice of GNU Diction on wordy phrases, English and German, is in the group "Wordy phrases". Its text stands in the message. Names such as "github" get their usual form, "GitHub". Turn off the group "Names and spelling" to stop this. In English, the group "Length and readability" also reports sentences that are hard to read, and "Punctuation and signs" a missing or extra space at the end of a sentence, and a small first letter. Both are off at first. The settings have the limits.
- In German, the group "Wordy phrases" also reports officialese such as "seitens", and a note with a high share of nouns such as "Durchführung". The group "Weak and vague words" also reports fillers such as "quasi", and a note with a high share of verbs such as "könnte". The settings have both limits, and 0.06 stands for 6%.

### Turn findings and rules off or on

- You can quiet a finding in the card, or in the panel behind "…". "Ignore here" hides one text of one rule in one line. "Always allow this word" hides each finding on exactly this text, in all notes. "Turn off this rule" stops the rule. Prose keeps the last 5,000 findings that you ignored.
- Each group in the panel has three states: "off", "recommended" (the rules that are on in a new installation) and "all". "Off" also stops a rule that you turned on yourself. The list "Turned off" at the end of the panel shows each group and rule that you turned off. There you can turn it on again.
- "Settings" in the panel shows all groups and rules, also those without a finding. Search for words of a rule, or open a group with "Show rules", and turn a rule on or off. A list shows 100 rules, and a button shows more. Below them are the limits, for example the number of commas that a sentence may have in each language, the language for notes whose language is unclear, and the words that you allowed. "Show again" beside an ignored finding brings back this one. "Show all ignored findings again" brings back each one, and you cannot undo it. A limit counts when you leave its field or press Enter. "Findings" goes back.

### Your own patterns

- Under "My patterns" in the settings you add your own phrases. A phrase is one or more words, in any case. `*` stands for letters or digits inside a word: `touch b*` finds "touch base" and "touch bases". If you type a replacement, the finding gets its button, and the replacement copies the capital letters of the text. Without one, the finding is advice. A replacement never deletes a word.
- Instead of a phrase, you can type a regular expression of JavaScript. Upper and lower case do not matter, and `\b` and `\w` know the letters of English and German. Its replacement stays as you type it, and `$1` to `$9` insert a group in brackets. If an expression needs more than 5 seconds, Prose turns it off and says so. It stays off until you change it or turn it on again.
- The form says why it refuses a pattern. An own pattern finds nothing in an address, a path or a link. It can check all notes, or only those in one language. You can turn it off, change it and delete it. You cannot undo "Delete".

### Prose beside LanguageTool

[LanguageTool for Thymer](https://github.com/davdittrich/thymer-languagetool) is optional. Prose works without it. LanguageTool adds spelling and more grammar.

- With LanguageTool, one word can have both lines and both cards. The card of Prose then stands on the other side of the word. Without enough room there, it stays closed, and the panel shows the finding.
- While LanguageTool runs, Prose turns off its own rules that LanguageTool also reports, so one problem does not give two findings. The panel says so. When LanguageTool stops, they are on again after about 2 seconds. The setting "Rules that LanguageTool also reports" can change this: "Automatic", "Always on" or "Always off".
- "Automatic" sees only whether LanguageTool runs, and not whether it checks this note. So neither plugin may report a problem if the note is in a collection that you excluded in LanguageTool, if its check stopped, if its key is missing, or if you disabled the rule there. Choose "Always on" in these cases.

### Move your settings, and look for updates

- "Export settings" at the end of the settings downloads one file, `prose-settings.json`, with all your settings. "Import settings from a file" replaces all your settings with those of the file, and you cannot undo it. So you can move them to another browser or workspace. The file contains words from your notes. If one item of the file is damaged, or the engine cannot use one of its patterns, the import changes nothing and names the item.
- "Look for a newer version at each start" in the settings is off at first. If you turn it on, Prose shows a message at each start while a newer version exists. It counts from the next start, and it installs nothing. To install the version, use "Plugins → Check for updates" in Thymer.

## Privacy

Checking runs on your device and needs no network. No note text leaves the device. Prose changes a note only after you click.

Prose makes a request only if you turn on "Look for a newer version at each start". It then reads one public file from GitHub at each start. The request holds no note text and no setting. As with each request of a web page, GitHub sees your IP address, your browser and the web address of your Thymer account, without the note that is open.

## Limits

Prose checks style, not spelling. It knows English and German only. It does not check a line with more than 5,000 characters, and the panel names such a line. Your settings, also the languages that you chose and the texts that you ignored or allowed, stay in this browser. If Prose cannot read or save them, the panel says so.

## Propose a rule

Open an issue with an example sentence, the better sentence and the source of the rule.

## Development

Node 24.3 or newer is necessary. Run `npm ci` first.

- `npm run rules` writes `rules/built/` and `NOTICE.md` from the downloaded sources. `node rules/fetch.js` downloads them.
- `node rules/report.js <folder>` counts the findings of each rule in the `.txt` files of a folder. It also prints the rules per source, the findings in the correct example sentences of LanguageTool by rule, and for each replacement a text before and after. Run `npm run rules` once before, because it downloads these sentences. Of your files it prints only counts, never their text or names.
- `npm run build` writes `dist/plugin.js` and prints its size. It fails above the limit of Thymer.
- `npm run check` checks the types, and that `dist/plugin.js` is up to date.
- `npm test` runs the tests without Thymer.
- `npm run dev` builds after each change in `src/`, `rules/built/` or a `plugin.*` file, and loads the plugin into the desktop app as "Prose (test)". It needs the file `.env` from the next section. The plugin checks each note that you open, and it stays in Thymer when you stop the command. After a change of a rule source, run `npm run rules`. After a change of `rules/decisions.json`, `package.json`, `thymer-plugin.json` or `NOTICE.md`, start it again.

## Tests inside Thymer

The tests create notes with the title "Prose scratch" and a number, and move them to the trash. They never change a note that they did not create. Some tests show their own notes in your panels. The runner then shows again what was there, also after a failed or stopped run. After a killed run, the next run does it. It does the same with the settings of Prose. For the panels, it stores only the IDs, so a note opens at its start and not where you were in it.

1. Write a file `.env` with `PROSE_WORKSPACE_LT` and `PROSE_WORKSPACE_ALONE` (the names of the test workspaces with and without LanguageTool) and `PROSE_DESKTOP_APP` (the path of the desktop app). Git ignores this file. With one workspace, use its name twice. Install `gamescope`: the runner starts the app on a hidden screen, so no window opens on yours. Without `gamescope`, it does not test the desktop app.
2. Sign in once in the desktop app. To test the web too, set `PROSE_WEB=1` for that run, and sign in once in the profile of the tests: run `thorium-browser --user-data-dir="$HOME/.local/state/thymer-prose-live/thorium"`, sign in to Thymer and close Thorium. The runner starts Thorium on the hidden screen with this profile. It never opens your normal profile, so your tabs, tab groups and recently closed tabs stay as they are. It starts the desktop app for a moment and takes the address of your account from there. It does not print or store the address. Without `gamescope`, it does not test the web.
3. Run `npm ci`, then `npm run test:live`. To run one file: `npm run test:live -- test/live/scratch.live.js`. The speed test, `test/live/speed.live.js`, takes about three minutes. `test/live/two-plugins.live.js` moves a mouse pointer inside Thymer and makes its page smaller for a moment. `test/live/writer.live.js` takes about nine minutes. It opens a second window of the app, which edits the scratch note as a second device. `test/live/quiet.live.js` takes about two minutes, and also opens a second window. `test/live/settings.live.js` takes about two minutes and types in the settings and in its scratch note. `test/live/own.live.js` takes about one minute, and `test/live/export.live.js` and `test/live/update.live.js` less. Use no other heavy program meanwhile.

The runner skips a client that is not signed in and prints `NOT TESTED`. It does the same for the desktop app if the app already runs. Close it before a test. It does the same for the web if Thorium already runs: it never closes or changes a browser that it did not start. Any program with "thorium" in its command line counts as Thorium. The runner fails if it tested no client.

In each workspace, the runner creates one empty plugin, "Prose helper", and enables hot reload on it. Both stay for the next run. If another plugin has hot reload, it gets it back after the run.

The tests load their code into a plugin "Prose (test)". The runner empties it and moves it to the trash. After a restart of the app it creates a new one.

Some tests stop LanguageTool for a moment and start it again. If the runner stops in between, the open page starts LanguageTool after 30 seconds. If the app closes before that, LanguageTool stays in the trash until the next run takes it out. For this, the runner keeps its ID in a file in `~/.local/state/thymer-prose-live`.

The runner uses debugger port 9222 for the browser and 9223 for the desktop app. Any local program can control Thymer through an open debugger port. The runner closes the programs that it started, and it never closes a Thorium that you start. If you stop a run with Ctrl+C, the runner cleans up and closes both. This can last a minute. A second Ctrl+C ends both at once. After a `SIGKILL` of the runner, end the program `gamescope` yourself.

The runner answers the requests of LanguageTool and of the update notice itself while it is connected. After a run, LanguageTool in an open workspace sends requests to its server again.

## License

GPL-3.0-or-later. See [LICENSE](LICENSE). The built plugin also holds data of other projects, and as a whole it is under GPL version 3 only. See [NOTICE.md](NOTICE.md).
