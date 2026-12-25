# Test Index

This directory is the single home for repo test inventory.

## Layout

- `frontend/app/` - app shell, layout, theme contrast, and top-level workflow tests
- `frontend/components/` - component behavior tests
- `frontend/lib/` - frontend helper and utility tests
- `frontend/rendering/` - per-render metadata, sanitization, rich Markdown, failure isolation, reader CSS, Mermaid, and large-document qualification
- `fixtures/rendering/` - shared kitchen-sink and Mermaid documents plus local rendering assets
- `setup/` - shared Vitest environment/bootstrap files and the stylesheet reader used by CSS tests
- `release-integrity.test.mjs` - version, changelog, updater manifest, and release workflow checks, run with `node --test`
- `legacy/python/` - archived legacy Python unittest coverage not run by `pnpm test`

## Runner Contract

- `pnpm test` runs the active Vitest suite from `tests/frontend/`
- `pnpm test:coverage` runs the active Vitest suite with coverage
- `pnpm typecheck` includes both `src/` and `tests/`
- legacy Python tests stay documented here, but are not part of the default Tauri app validation path

## Add New Tests

- add new active frontend tests under the matching `tests/frontend/` scope
- keep imports pointing back to `src/`
- update this file when adding a new test area or a new non-obvious suite

`rendering/everyday-markdown.test.ts` covers plain documents that used to render wrongly: prices, prose that resembles diagrams, front matter, common HTML tags, and checkbox line numbers.

The rendering corpus runs through `renderMarkdownDocument`; DOM-only enhancement behavior stays covered by component/enhancer tests. `performance.test.ts` uses a deterministic 512-section document and checks completion plus heading/resource counts without asserting elapsed time.
