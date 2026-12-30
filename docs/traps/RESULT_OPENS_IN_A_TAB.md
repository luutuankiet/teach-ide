---
symptom: "the result of a check opens in a tab or as a notification instead of the pop-up"
area: extension, result page
verified: 2026-12-30
---

# The result opens in a tab instead of the pop-up

**Symptom.** After an editor update or a settings change, the result of a check is no longer a pop-up. Nothing looks broken.

**Mechanism.** The public API cannot open the pop-up window. `extension/src/result.ts` calls the internal command `_workbench.openWith` with group `-4`. An internal command can change in any editor release, so there are fallbacks:

1. The pop-up, only if the editor knows the setting `workbench.editor.useModal`. An older editor would open a split.
2. An ordinary tab, if the page is not ready within 5 seconds or the command fails.
3. A notification, shown by `showVerdict` in `register-exercises.ts` when `show()` returns false.

With `useModal` set to `off`, step 1 itself opens a tab. That is correct.

**Fix.** Read the extension's log for "The result page did not load" or "did not open", then compare the command and group number with the editor's source.

**Verify.** Run `extension/test/result.e2e.ts` in the newest editor. It covers the pop-up and the fallbacks.

**The rule.** Give every internal command a public fallback and a log line. The fallback hides the break, so only the log or a test shows it.
