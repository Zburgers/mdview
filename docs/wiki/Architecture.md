# Architecture

`mdview` is a Tauri v2 app with a Rust backend and a React/Vite TypeScript
frontend.

## Frontend (`src/`)

- `App.tsx` owns tabs, files, commands, menus, and shortcuts. One command list
  feeds the menu bar and the keyboard shortcuts.
- `components/` holds the window chrome, menus, dialogs, editor, and preview.
- `rendering/` turns Markdown into one sanitized result with heading, resource,
  and diagnostic metadata. Enhancers then add code controls, table scrolling,
  images, and Mermaid diagrams to the page.
- `lib/documents.ts` keeps line endings and byte-order marks intact between disk
  and editor.
- `styles/tokens.css` defines every theme colour. Other stylesheets use only
  those tokens, and tests check that each theme defines all of them with readable
  contrast.

Printing mounts a separate light copy of the page, so paper output does not
depend on the current view or theme.

## Backend (`src-tauri/`)

- `lib.rs` reads and writes the selected files, authorizes local links and images,
  persists settings, and delivers files opened from the desktop to one window.
- `linux_frame.rs` keeps the native frame on Wayland, so the compositor supplies
  shadow, corners, and resizing while the app draws its own title bar. On X11 the
  window stays plain and opaque.

## Security model

- Tauri capabilities are explicit and minimal.
- Rendered Markdown is sanitized with DOMPurify. Scripts, frames, objects, and
  forms are never allowed.
- External links open in the browser only after confirmation.
- Remote images are blocked unless the reader turns them on.

Details: [`docs/security/markdown-rendering-sandbox.md`](../security/markdown-rendering-sandbox.md).
