---
symptom: "file names in Claude's replies are links in some messages and plain text in others"
area: plugin, links hook
verified: 2026-12-30
---

# File links vanish when another plugin is installed

**Symptom.** Some replies have file links and others do not, with no error. Another installed plugin also changes how messages look.

**Mechanism.** Claude Code gives every `MessageDisplay` hook the same original text and keeps **one** replacement. Hooks do not build on each other. When two change the same piece of a message, one result is lost.

**What this rests on.** Only the comment at the top of `plugin/hooks/links.mjs`. No test covers two display hooks, and we found nothing about it in the MessageDisplay part of the [hooks reference](https://code.claude.com/docs/en/hooks).

**Fix.** Within this plugin, keep every display change in `plugin/hooks/links.mjs`. Never add a second `MessageDisplay` hook. We cannot fix a clash with another plugin from here; one of the two hooks has to go.

**Verify.** Start Claude Code with only this plugin. If the links are back, a clash is the likely cause. We have not tried this step on a real clash.

**The rule.** A display hook is a single slot, not a chain.
