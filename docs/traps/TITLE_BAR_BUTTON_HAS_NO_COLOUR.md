---
symptom: "the Check solution text in the editor title bar cannot be made green"
area: extension, check button
verified: 2026-12-30
---

# A title bar button has no colour

**Symptom.** You want a coloured text button in the editor title bar and find no setting for it.

**Mechanism.** Title bar buttons are `editor/title` menu entries in `extension/package.json`. An entry has a command, a condition and a place, and the command gives its text. The [contribution points reference](https://code.visualstudio.com/api/references/contribution-points) lists no text colour for either. A status bar item does: `StatusBarItem.color`.

**What we do.** `extension/src/check-button.ts` shows the action twice: plain text in the title bar, and a green item at the bottom right. This is deliberate. The title text changes with the state because three commands take turns, each with its own `when` condition on a `teachIde.files.*` list.

**Verify.** Open an exercise file and look at both places.

**The rule.** If the colour matters, use a status bar item or a page of our own.
