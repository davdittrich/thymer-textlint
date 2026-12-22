# Prototype (throwaway)

This code answered questions for the design. It is not the plugin. The real files are written new, with tests first. Results are in [`../probe-results.md`](../probe-results.md).

| File | Purpose |
| --- | --- |
| `convert.py` | Reads LanguageTool XML and keeps the rules that need only the text |
| `format.mjs` | Writes those rules in the rule format of the design |
| `engine.mjs` | The engine: words, sentences, index, patterns, overlaps, messages with parts |
| `language.mjs` | The word lists, the abbreviations, the decision about the note language, and the letters for `\b` and `\w` |
| `check-lines.mjs` | Sends lines in batches, finds a line that hangs and skips it |
| `write.mjs` | Writes a fix, also one that deletes a word. The writer without its waiting |
| `undo.mjs` | The lists for "Revert last change" |
| `template.mjs` | Turns a template with slots into word patterns |
| `cases.mjs` | Tests of the files above that need no browser |
| `run.sh`, `check.mjs`, `stress.mjs`, `language-check.mjs` | Convert, test with LanguageTool's own examples, measure the speed, look for slow rules, measure the language choice. Needs a network. Takes about 80 seconds, because Wikipedia limits the requests |
| `demo.html` | Open it in a browser. It shows a real worker, and two underlines and two cards on one word |
| `worker.mjs`, `worker-client.mjs`, `page.mjs`, `page.html`, `panel.css`, `build.mjs` | Source of `demo.html` |
| `drive.mjs` | Tests `demo.html` in Chromium without a person, in four parts at the same time |

```bash
node docs/trial/cases.mjs
docs/trial/run.sh
node docs/trial/build.mjs ../thymer-languagetool   # writes demo.html
node docs/trial/drive.mjs ../thymer-languagetool   # needs chromium
```
