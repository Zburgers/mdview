# Packaging and Release

Release artifacts are built through Tauri v2.

Published targets:

- Linux: AppImage, `.deb`, `.rpm`.
- Windows: NSIS installer.
- macOS: `.app` bundle and `.dmg`.

GitHub Actions runs validation first, then bundles on native runners:

- Ubuntu builds Linux artifacts.
- Windows builds NSIS.
- macOS builds `.app` and `.dmg`.

Pull requests and branches run validation only. Installers are built when a
release branch is merged.

Local Linux packaging command:

```bash
./scripts/build-linux-bundles.sh
```

Native packaging commands:

```bash
pnpm tauri build --bundles nsis
pnpm tauri build --bundles app,dmg
```

## Releasing

1. Create a branch named `X.Y.Z` in this repository.
2. Run `node scripts/bump-version.mjs --version X.Y.Z` and write a real
   `## [X.Y.Z]` section in `CHANGELOG.md`. That section becomes the release text.
3. Commit, then run `./release.sh --version vX.Y.Z` to push the branch and open
   its pull request.
4. Merge it once the `Validate` check passes.

The merge starts `.github/workflows/release-on-merge.yml`. It validates the
merged source, builds every installer, checks the signed updater manifest, then
creates the `vX.Y.Z` tag and publishes those same files. It never pushes commits
to `main`.

Merging a newer version branch that contains an older, unreleased one releases
only the newer version.

If a build fails before the tag exists, fix the branch and merge a new pull
request. If publishing fails after the tag exists, rerun only the failed job. If
the source must change after tagging, use the next patch version.

Windows installers use the embedded WebView2 bootstrapper. File associations are
declared for Markdown and plain text documents in `src-tauri/tauri.conf.json`.
Linux bundles also ship `src-tauri/packaging/linux/dev.zburgers.mdview.metainfo.xml`
as AppStream metadata. `scripts/build-linux-bundles.sh` packs the AppImage a second
time without the build machine's Wayland libraries, which do not work with newer
graphics drivers, and signs it again.

The updater manifest `latest.json` lists the AppImage, `.deb`, `.rpm`, Windows, and
macOS files, each with its signature. An installed package updates in its own
format.

Artifact names should include `mdview`, version, platform, architecture, and
bundle type.
