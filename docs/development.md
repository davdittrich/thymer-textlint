# Development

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

In each workspace, the runner creates one empty plugin, "Prose helper", and enables hot reload on it. After the last test file it moves the plugin to the trash, also one that an earlier run left. After a killed run, the next one does it. `npm run dev` leaves the plugin there. If another plugin has hot reload, it gets it back after the run.

The tests load their code into a plugin "Prose (test)". The runner empties it and moves it to the trash. After a restart of the app it creates a new one.

Some tests stop LanguageTool for a moment and start it again. If the runner stops in between, the open page starts LanguageTool after 30 seconds. If the app closes before that, LanguageTool stays in the trash until the next run takes it out. For this, the runner keeps its ID in a file in `~/.local/state/thymer-prose-live`.

The runner uses debugger port 9222 for the browser and 9223 for the desktop app. Any local program can control Thymer through an open debugger port. The runner closes the programs that it started, and it never closes a Thorium that you start. If you stop a run with Ctrl+C, the runner cleans up and closes both. This can last a minute. A second Ctrl+C ends both at once. After a `SIGKILL` of the runner, end the program `gamescope` yourself.

The runner answers the requests of LanguageTool and of the update notice itself while it is connected. After a run, LanguageTool in an open workspace sends requests to its server again.
