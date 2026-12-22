# Decision list

The owner answers this list once, before version 1.0.

| Question | Choice taken | Reason | What changes with another answer |
| --- | --- | --- | --- |
| Do the texts of "After the Deadline" fit into a GPL-3.0-or-later bundle? They are `en/grammar.xml` of LanguageTool and `redundancy/after-the-deadline` of proselint. | They stay in the local build. Nothing is public before version 1.0. Decide before the release. | The project's own site names version 2, and no "or later" grant was found (`probe-results.md`, ttl-zjn.4). | To leave them out: the build omits `en/grammar.xml`, and `rules/decisions.json` gives the proselint list a reason. |
| Which workspace do the live tests use? | The owner's only workspace, under both names. | No test workspaces are available. | Two names in `.env`. No code change. |
| What if a client is not signed in? | The runner skips it and prints `NOT TESTED`. It fails if it tested no client. | A program must not sign in. | The run fails until someone signs in. |
| Which browser is the web client? | Thorium with the owner's normal profile, on port 9222. The runner starts it only if no Thorium runs. If one runs without the port, the runner prints `NOT TESTED web` and leaves it alone. The web client is not tested yet. | The owner is signed in there. The runner must not close the owner's browser or copy its profile. | Another browser: the command and the process name in `startWeb` in `test/live/run.js`. |
| How does hot reload start? | By the debugger, on the plugin "Prose helper". It stays on. | No click is needed. | Remove the storage keys after each run. |
| T3 without a note collection? | Public texts in both languages. | The owner said no. | Name a collection. |
| Each start of the app for the live tests leaves one more empty plugin "Prose (test)" in the trash. Is that acceptable? | Yes. The plugin goes to the trash after each run, as the design says. | After a restart, the SDK does not find a trashed plugin (`probe-results.md`, ttl-zjn.2). | Keep one empty "Prose (test)" out of the trash, like "Prose helper". One line in `test/live/plugin.js`. |
| May the live tests stop LanguageTool in the owner's only workspace? | Yes, for a moment, as the design says. The page starts it again after 30 seconds if the runner dies. | T6 needs it. If the app itself ends in that moment, LanguageTool stays in the trash, and the runner cannot bring it back. | Skip the T6 part of `test/live/start.live.js`. |
