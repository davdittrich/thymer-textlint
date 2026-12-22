# Prose for Thymer

A local style checker for English and German notes in [Thymer](https://thymer.com). The plugin is in development, and there is no release yet.

## Use

There is nothing to install yet. The user guide grows with the plugin.

[LanguageTool for Thymer](https://github.com/davdittrich/thymer-languagetool) is optional. Prose works without it. LanguageTool adds spelling and more grammar.

## Privacy

Checking runs on your device and needs no network. No note text leaves the device. Prose changes a note only after you click.

## Limits

Prose checks style, not spelling. It knows English and German only.

## Propose a rule

Open an issue with an example sentence, the better sentence and the source of the rule.

## Tests inside Thymer

Use two test workspaces only, one with LanguageTool and one without. The tests create notes and move them to the trash.

1. Set `PROSE_WORKSPACE_LT`, `PROSE_WORKSPACE_ALONE` (the workspace names) and `PROSE_DESKTOP_APP` (the path of the desktop app).
2. Sign in once in the test browser (profile `~/.local/share/thymer-textlint/chromium`) and in the desktop app.
3. In each test workspace, in the test browser and in the desktop app, enable hot reload once on an empty plugin.
4. Run `npm ci`, then `npm run test:live`. To run one file: `npm run test:live -- test/live/scratch.live.js`.

The runner uses debugger port 9222 for the browser and 9223 for the desktop app. Any local program can control Thymer through an open debugger port. Close both programs after the tests.

The runner answers the requests of LanguageTool itself while it is connected. After a run, LanguageTool in an open test workspace sends requests to its server again.

## License

GPL-3.0-or-later. See [LICENSE](LICENSE).
