# Changelog

All notable changes to this project will be documented in this file.

## [1.3.2]

_Fixes for the Linux packages. The app itself is the same as 1.3.1._

### Fixed
- The AppImage opened as a blank window on newer Linux systems such as Fedora 44. It carried old Wayland libraries that do not work with current graphics drivers; it now uses the system's own.
- "Check for updates" could not update an installed `.deb` or `.rpm`. It downloaded the AppImage and then reported an error. Each package now gets its own format.

### Upgrading
- If your AppImage window is blank, download the new AppImage by hand once.
- An installed `.deb` or `.rpm` can update from inside mdview from now on. It asks for your password, because it installs a system package.

## [1.3.1]

_A redesigned interface, plus fixes for text that was cut off, dropped, or drawn wrongly. It includes everything prepared for 1.3.0, which was never published._

### Highlights
- **New interface.** A real menu bar, right-click menus, a status bar, a Preferences window, and a cleaner Home screen, in one consistent style.
- **Long lines wrap.** Source text, code blocks, and wide tables now stay readable without running off the page.
- **Eight retuned themes.** Quartz, Paper, Graphite, Midnight, Nordic, Sage, Velvet, and Crimson. Every theme is tested for readable contrast, and diagrams follow the theme.
- **A window that behaves like one.** On GNOME/Wayland the window now has a shadow, rounded corners, native resizing, and double-click to maximize.

### Added
- File, Edit, View, and Help menus that work from the keyboard (F10), and context menus for pages, tabs, and links.
- Search with a match count and next/previous (F3, Shift+F3).
- Page zoom, page width, interface size, and separate wrap switches for source and code.
- Syntax colouring, line numbers, and a current-line marker in the source editor.
- Tabs can be reordered, moved to a new window, or closed in groups. Each tab keeps its own scroll position and undo history.
- Files reload when another program changes them. If you have unsaved edits, mdview keeps them and asks before replacing the newer file.
- YAML front matter appears as a small "Document properties" section.
- Outline navigation, links between local documents, an image viewer, and an expandable diagram view.
- Highlighted code with copy buttons, more callout types, `==highlights==`, footnotes, and math.

### Fixed: rendering
- Long source lines were cut off instead of wrapping; long code lines and wide tables ran past the page.
- Prices such as "$5 to $10" turned into math, and ordinary sentences starting with "graph" or "timeline" turned into broken diagrams.
- `<kbd>`, `<sub>`, `<b>`, `<u>`, definition lists, image sizes, merged table cells, named anchors, and list start numbers were dropped.
- Front matter was shown as one huge heading.
- `==Highlights==` disappeared as soon as a document opened.
- Important and Caution callouts looked the same as Tip and Warning.
- The preview flickered, lost its place, and redrew every diagram on each keystroke.
- Ticking a checkbox could change the wrong line in files that start with a blank line or define the same link twice.
- Printing from Source view could give blank pages, and dark themes printed dark. Paper output is now always light, and headings stay with their diagrams.

### Fixed: files and tabs
- On Windows, preferences and recent files were saved only the first time. Every later change was lost when the app closed.
- Saving changed Windows line endings to Unix ones. Line endings and byte-order marks are now kept.
- Saving or ticking a checkbox could silently overwrite changes made by another program. mdview now asks first.
- On Linux, saving a new file as "notes" could silently replace an existing "notes.md".
- Ticking a checkbox also saved other unsaved edits.
- Saving a file that is not UTF-8 destroyed its accented characters without a warning.
- Installing an update could restart the app and lose unsaved files, including those in other windows.
- An image pasted just before switching tabs could be linked in the wrong document.
- Opening several files at once kept only the last one.
- Error messages hid the real reason, and missing recent files did nothing when clicked.
- Undo and Redo did nothing on Linux, and could duplicate text after a checkbox was ticked.
- Tab replaced several selected lines with two spaces. It now indents them.

### Fixed: desktop
- "Open With" and file-manager launches now accept several files, `file://` addresses, and names with spaces.
- Dropped files and links opened in every window instead of the one you used.
- The task switcher now shows the document name.
- New windows fit the screen instead of opening partly outside a small display.
- Print now works on macOS.
- The app icon is redrawn from one vector source at every size.

### Security
- A document can no longer reuse the app's own styles to imitate its dialogs.
- A crafted math formula could place styled content over the whole window and load a remote image. Scripts were always blocked.
- Wikilinks no longer open files from the folder the app was started in.
- The web page's permission to create arbitrary windows was removed.

### Known limits
- Automation builds and opens the app on Windows and macOS, but nobody has used this version by hand on those systems yet.
- macOS packages are not notarized. The first launch has to be allowed in System Settings, under Privacy & Security.

## [1.3.0]

_Not published. All of its changes shipped in 1.3.1._

### Added
- Structured per-render Markdown output with heading metadata and Outline navigation.
- Document-relative Markdown links and images, including parent-folder image paths and visible missing-image placeholders.
- Highlighted code fences with language labels and copy controls; expanded Mermaid diagram/chart support and standalone diagram blocks.
- Callouts, highlights, footnotes, bounded KaTeX math, contained tables, and reader styling.

### Changed
- Reworked preview rendering around a single sanitized result shared by the document preview and Outline.
- Kept external links behind explicit native confirmation and local file access behind Rust authorization.

### Fixed
- Preserved preview enhancers across search-only rerenders and identical HTML results.
- Isolated rendering failures so a malformed diagram or other block does not blank unrelated content.

## [1.2.6]

_Includes the changes since v1.2.4. The v1.2.5 tag was not published as a release._

### Added
- Multi-tab editing with unsaved-change protection for reloads, tab closure, and native window closure.
- Task-list checkbox synchronization, foldable callouts, wikilinks with heading navigation, and KaTeX math rendering.
- Markdown-relative attachments for pasted and dropped files.

### Fixed
- Resolve sibling wikilink documents before recent-file matches, and reject ambiguous recent-file matches.
- Respect initially expanded and collapsed callout markers using accessible native disclosure controls.
- Bound Markdown reads and make writes atomic, with symlink and path-containment checks.
- Block Mermaid SVG remote resources hidden by CSS escapes, comments, and special-scheme URLs.
- Test the prepared release version instead of a hardcoded historical tag.

### Changed
- Validate code, build all native bundles, and verify signed updater metadata before creating an immutable release tag.
- Publish the validated artifacts from the same candidate source tree, with pinned actions, dependency caches, and restricted workflow permissions.

## [1.2.5]

### Added
- Added multi-tab editing with unsaved-change protection for reloads, tab closure, and native window closure.
- Added task-list checkbox synchronization, foldable callouts, wikilinks with heading navigation, and KaTeX math rendering.
- Added Markdown-relative attachments for pasted and dropped files.

### Fixed
- Bounded Markdown reads and made writes atomic, with symlink and path-containment checks.
- Blocked Mermaid SVG remote resources hidden by CSS escapes, comments, and special-scheme URLs.
- Hardened release version, tag, and updater-manifest validation before native bundle publishing.

## [1.2.4]

_Unreleased release candidate_

### Added
- Added a **Remote Images** preference that keeps external Markdown and raw HTML images blocked by default.
- Added native confirmation before HTTP and HTTPS links open in the operating system's default browser.
- Added native error and blocked-link dialogs for failed, local-file, or unsupported navigation attempts.
- Added Mermaid source preflight and generated-SVG resource filtering so diagrams cannot bypass the remote-image preference.
- Added atomic settings writes with temporary-file flushing, last-known-good backups, corrupt-file preservation, and backup recovery.
- Added native frameless-window edge and corner resize handles using Tauri's window resize API.
- Added regression coverage and security documentation for the Markdown, raw HTML, image, Mermaid, and link sandbox.

### Changed
- Rendered Markdown links are intercepted before the embedded webview can navigate.
- Protocol-relative remote image URLs are normalized to HTTPS only after the user enables Remote Images.
- Settings finish loading before frontend persistence begins, preventing default startup state from overwriting saved preferences.
- Application-level scrolling is constrained to the source and preview panes so the title bar, tabs, toolbar, and status area remain stable.
- Redesigned document tabs as compact, theme-aware editor tabs while preserving keyboard, ARIA, close, dirty-state, and reorder behavior.
- The settings drawer now owns its vertical scrolling and remains usable at the minimum window height.
- The displayed application version comes from the installed Tauri application metadata, and updater responses are checked with semantic-version ordering before installation.
- Removed transformed workspace-layer behavior that could interfere with desktop text rendering and pane layout.

### Fixed
- Fixed issue #4, where opening a Markdown file could automatically request a remote tracking image.
- Fixed Mermaid-generated SVG and external image nodes as a bypass around ordinary Markdown image filtering.
- Fixed external links falling through to in-app webview navigation paths instead of a native confirmation flow.
- Fixed issue #5, where an interrupted settings write could corrupt `settings.json` and silently reset preferences.
- Fixed startup settings hydration racing with the first automatic settings save.
- Fixed long documents causing the full webview page to scroll instead of the intended editor or reader pane.
- Fixed a Marked inline-token crash caused by manually reparsing nested link tokens, including valid codespans in links.
- Stabilized manual frameless title-bar drag and maximize/restore handling by removing competing drag-region behavior.
- Added release-version and updater-manifest validation so package, native, tag, and published updater versions cannot silently diverge.

## [1.2.3]

_Released: 2026-07-08_

### Added
- Added a signed Tauri updater flow in Settings that checks the latest public GitHub Release, installs a newer release when available, and reports when mdview is already current.
- Added in-window Markdown tabs so multiple local Markdown files and drafts can stay open at the same time.
- Added updater release metadata generation for `latest.json` plus signed updater artifacts in GitHub Actions.

### Changed
- Open-file, drag-and-drop, and file-association opens now create or focus document tabs instead of replacing a dirty document.
- Tightened the release workflow triggers to `main`, PR validation, version tags, and manual dispatch while preserving Linux, Windows, and macOS bundle outputs.

## [1.2.2]

_Released: 2026-07-07_

### Added
- **Three Premium Themes**:
  - `Nordic`: Frost-inspired cool dark theme with a clean slate canvas and ice-blue highlights.
  - `Velvet`: Royal dark purple theme featuring a deep plum canvas and rich violet highlights.
  - `Crimson`: Elegant burgundy theme featuring a dark cherry canvas and rose-red highlights.
- **Visual Theme Swatches**: Integrated dual-tone gradient preview swatches into the Settings theme selector and Toolbar dropdown, representing each theme's canvas and accent combination.

### Changed
- **Landing Page**: Redesigned the default empty state into a polished landing dashboard with a file/sparkles logo badge, dual action cards, and a feature overview.
- **Custom Theme Dropdown**: Replaced the native browser dropdown with a custom theme switcher featuring theme swatches and click-outside dismissal.
- **Settings Drawer**: Upgraded editor preferences with interactive sliding toggles.
- **Theme Color Refinements**: Retuned Graphite, Quartz, Paper, Midnight, and Sage for improved contrast and consistency.
- **Recent Files Grid**: Redesigned recent-file entries as rounded cards with icons and hover feedback.
