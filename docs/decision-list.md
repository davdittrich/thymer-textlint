# Decision list

The owner answers this list once, before version 1.0.

| Question | Choice taken | Reason | What changes with another answer |
| --- | --- | --- | --- |
| Do the texts of "After the Deadline" fit into a GPL-3.0-or-later bundle? They are `en/grammar.xml` of LanguageTool and `redundancy/after-the-deadline` of proselint. | They stay in the local build. Nothing is public before version 1.0. Decide before the release. | The project's own site names version 2, and no "or later" grant was found (`probe-results.md`, ttl-zjn.4). | To leave them out: the build omits `en/grammar.xml`, and `rules/decisions.json` gives the proselint list a reason. |
