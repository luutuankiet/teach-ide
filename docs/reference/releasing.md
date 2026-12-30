---
title: Releasing
summary: the screenshots, README updates and version numbers a release needs before its tag is pushed
verified: 2026-12-30
---

# Releasing

Pushing a tag such as `v1.2.3` runs `.github/workflows/publish.yml`. It creates the GitHub release and publishes to the VS Code Marketplace and Open VSX. The stores never take the same version twice, so check everything before you push the tag.

## Screenshots and READMEs

Every release needs these:

1. **Pick the highlights.** Choose the one to three changes a user will notice most.
2. **Take a screenshot of each one** in the real editor, using the packaged extension. Save it in `docs/images/`. Also retake any existing picture that no longer matches the product.
3. **Put the pictures in the release notes**, `releases/vX.Y.Z.md`, each beside the text about that change.
4. **Update both READMEs**, `README.md` and `extension/README.md`. Describe the highlights in the feature list and show at least one of the pictures from the release notes. The stores show `extension/README.md` as the extension's page.
5. **Open every picture and look at it.** Check that it is sharp and shows the change. It must not show private names, host names, paths or accounts; a shell prompt often does.

If a release has nothing new to see, such as a bug fix, show the part of the product it fixes. An existing picture is fine if it is still accurate.

In the release notes and `extension/README.md`, use full links that contain the new tag:

```markdown
![What the picture shows](https://raw.githubusercontent.com/luutuankiet/teach-ide/vX.Y.Z/docs/images/name.png)
```

These links work once the tag is pushed. The root `README.md` uses `docs/images/name.png`.

## Before the tag

- Set the same version in `extension/package.json`, `extension/package-lock.json` and `plugin/.claude-plugin/plugin.json`.
- Add a `## X.Y.Z` entry to `extension/CHANGELOG.md`.
- Run `node scripts/check-release.mjs vX.Y.Z`. The publish workflow runs it too, and publishes nothing if it fails.

The script checks that the notes have a picture, that each README shows one of the pictures from the notes, that the picture files exist, and that full links use the new tag. It cannot tell whether a picture is current or whether the README text is up to date. Check those yourself.
