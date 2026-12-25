# mdview

A fast, local-first Markdown reader and editor for Linux, Windows, and macOS.

![mdview in Reader view with the outline open](docs/screenshots/reader.png)

Open a Markdown file and read it as a clean page. Switch to Split to edit beside
the result, or to Source to work on the text alone. Files stay on your computer,
and mdview works offline.

[Download the latest release](https://github.com/Zburgers/mdview/releases/latest)
· [What's new](docs/releases/v1.3.1.md)

## Features

**Reading**

- GitHub-flavored Markdown: tables, task lists, footnotes, and common inline HTML.
- Callouts, `==highlights==`, math, front matter, and wikilinks.
- Highlighted code with copy and wrap buttons.
- Mermaid diagrams and charts, drawn offline, with a zoomable full view.
- An outline, links between local documents, and an image viewer.
- Eight themes: Quartz, Paper, Graphite, Midnight, Nordic, Sage, Velvet, and
  Crimson. System follows your desktop's light or dark setting.
- Page zoom, four page widths, and three interface sizes.
- Print or export a clean light page as PDF from any view.

**Editing**

- Source editor with syntax colouring, line numbers, and line wrapping.
- Scroll-synced split view, and checkboxes you can tick on the page.
- Tabs you can reorder or move to a new window.
- Files reload when another program changes them. Unsaved edits are kept, and
  mdview asks before replacing a newer file.
- Line endings are saved the way they were found.
- Paste or drop an image to store it beside the document.

![Split view in the Graphite theme](docs/screenshots/split.png)

**Privacy and safety**

- Documents are untrusted. Scripts, frames, and forms are always removed.
- Remote images are blocked until you allow them in Preferences.
- Web links ask before opening your browser.
- The only network request mdview makes on its own behalf is an update check, and
  only when you ask for one.

Details are in the [rendering sandbox notes](docs/security/markdown-rendering-sandbox.md).

## Install

Get the file for your system from the
[releases page](https://github.com/Zburgers/mdview/releases/latest):

| System | File | How |
| --- | --- | --- |
| Windows | `*-setup.exe` | Run the installer. |
| Debian, Ubuntu | `.deb` | `sudo apt install ./mdview*.deb` |
| Fedora, RHEL, openSUSE | `.rpm` | `sudo dnf install ./mdview*.rpm` |
| Other Linux | `.AppImage` | `chmod +x ./mdview*.AppImage`, then run it. |
| macOS | `.dmg` | Drag mdview to Applications. |

macOS packages are not notarized. The first launch has to be allowed in System
Settings, under Privacy & Security. Windows may show a SmartScreen notice for the
same reason.

## Keyboard shortcuts

Use Cmd instead of Ctrl on macOS. The full list is under Help, Keyboard Shortcuts.

| Action | Shortcut |
| --- | --- |
| Open, new, save, save as | Ctrl+O, Ctrl+N, Ctrl+S, Ctrl+Shift+S |
| Reader, Split, Source | Ctrl+1, Ctrl+2, Ctrl+3 |
| Outline | Ctrl+Shift+O |
| Search, next match, previous match | Ctrl+F, F3, Shift+F3 |
| Next tab, previous tab, close tab | Ctrl+Tab, Ctrl+Shift+Tab, Ctrl+W |
| Zoom in, zoom out, actual size | Ctrl++, Ctrl+-, Ctrl+0 |
| Wrap source lines | Alt+Z |
| Reload from disk | F5 |
| Print or export PDF | Ctrl+P |
| Menu bar | F10 |

![Themes in Preferences](docs/screenshots/themes.png)

## Development

You need Node.js 22 or newer, pnpm 10 or newer, stable Rust, and on Linux the
[Tauri v2 system packages](https://v2.tauri.app/start/prerequisites/).

```bash
pnpm install
pnpm tauri dev    # the desktop app
pnpm dev          # the frontend alone, in a browser
```

Checks:

```bash
pnpm test
pnpm typecheck
pnpm build
node --test tests/release-integrity.test.mjs
cd src-tauri
cargo fmt --check
cargo test
cargo clippy -- -D warnings
```

### Project layout

- `src/` - React and TypeScript frontend. `src/rendering/` turns Markdown into a
  sanitized page, and `src/styles/tokens.css` holds the theme colours.
- `src-tauri/` - Tauri v2 Rust backend, permissions, icons, and packaging.
- `tests/` - active tests; see [`tests/index.md`](tests/index.md).
- `docs/` - release notes, architecture, security, and design decisions.

## Packaging

Build Linux AppImage, `.deb`, and `.rpm` bundles:

```bash
./scripts/build-linux-bundles.sh
```

Windows and macOS installers have to be built on those systems:

```bash
pnpm tauri build --bundles nsis       # Windows
pnpm tauri build --bundles app,dmg    # macOS
```

Bundles are written to `src-tauri/target/release/bundle/`. Update files are
signed, so a local build needs the signing key or
`--config '{"bundle":{"createUpdaterArtifacts":false}}'`. The Linux script passes
its options on to Tauri.

Merging a branch named `X.Y.Z` into `main` validates the source, builds every
installer, and publishes the release. The steps are in
[Packaging and Release](docs/wiki/Packaging-and-Release.md).

## Known limits

- Documents can be up to 20 MB, and only Markdown and plain text files open.
- Only documents that are open are watched for changes. There is no folder view.
- On Linux the window uses its native frame on Wayland. On X11 mdview draws a
  plain frame without a shadow. The AppImage always runs through X11.
- On macOS, mdview draws its own menus and window buttons inside the window.
- Automation builds the Windows and macOS packages, runs the tests there, and
  opens the app. Nobody has used version 1.3.1 by hand on those systems yet.

The [roadmap](docs/wiki/Roadmap.md) lists what may come next.

## Legacy Python app

The first mdview was a Python GTK app. It remains in the repository for reference
(`markdown_editor.py`, `mdview_utils.py`, `install.sh`, `uninstall.sh`) and is not
the supported install. See
[Legacy Python GTK App](docs/wiki/Legacy-Python-GTK-App.md).

## License

MIT
