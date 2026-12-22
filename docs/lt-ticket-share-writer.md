# Ticket text for thymer-languagetool: share the writer

This is the text of a ticket for the tracker of `thymer-languagetool` (LT). It proposes a change there. Nothing in LT has changed yet.

---

**Title:** Export the code that Prose copied from `plugin.js`, first the writer

## Goal

LT and Prose use one tested copy of the code that writes a fix into a note.

## Context

- **State:** Prose for Thymer (`thymer-textlint`) is a second plugin. It installs LT as a Git dependency and imports `text.js`, `marks.js` and `card.js`. The rest of the code that it needs stands in LT's `plugin.js`, which exports only the plugin. So Prose copied it.
- **Problem:** A repair in one copy does not reach the other one. The writer matters most, because an error there can lose text.
- **The six copies.** Each one names its original in a comment in Prose. The lines are those of LT 0.2.0.

| Copy | In LT's `plugin.js` | In Prose |
| --- | --- | --- |
| Read a note | `read` | `read` in `plugin.js` |
| Open the panel | `open` | `open` in `plugin.js` |
| Is the panel open? | `panelOpen` | `panelOpen` in `plugin.js` |
| Move to a line | `jump` | `jump` in `plugin.js` |
| The note that had the focus last | `activeId` | `activeId`, `focus` and `sync` in `plugin.js` |
| The write with its time limit | `writeFix`, `within` and `sdk`, about lines 410 to 473 | `src/writer.js`, and `line`, `within` and `sdk` in `plugin.js` |

- **What the writer of Prose does more than LT:** it reads the line again 500 ms after the write, it restores the old text with the same steps, and it checks that the line still belongs to the note. It has no code for a title and does not know ignored issues.
- **Its interface:** `createWriter({ line, isOpen, idleFor, clock })` gives `apply(changes)` and `stop()`. It has no call of the SDK, so it runs in Node.

## Constraints

- **Must:** LT keeps its behavior: the fix in a title, the messages, and no message for an issue that the user ignored during the wait.
- **Must:** The shared code stays under the MIT licence of LT. The author of both plugins must release the new parts of `src/writer.js` under MIT, because Prose is under GPL-3.0-or-later.
- **Avoid:** Do not move all six parts at once. The writer comes first. The other five are short and need the plugin object.
- **Lock:** `Writer compare then write once ! write on newer text`

## Tools

`src/writer.js` and `test/writer.test.js` of Prose, `segmentsEqual` in LT's `src/text.js`, and `node --test`.

## Definition of done

- [ ] LT has a module `src/writer.js` without a call of the SDK, and `plugin.js` uses it for lines.
- [ ] The tests of LT pass without a change of an expected value.
- [ ] A release of LT contains the module, so that Prose can import it and delete its copy.
- [ ] For each of the other five copies, a comment on this ticket says whether LT will export it.

## Verification

Run the tests of LT, and `test/writer.test.js` of Prose against the module of LT. One test must fail for each of these changes: no comparison before the write, no wait after a key press, and no second comparison of the time after the reading.
