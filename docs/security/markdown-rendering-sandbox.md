# Markdown Rendering Sandbox

This document describes the rendering and navigation boundary used by mdview `1.3.1`.

## Security objective

Opening a local Markdown file must not grant that document the capabilities of an application page. Markdown content is treated as untrusted input. It may describe formatted content, but it must not execute scripts, embed active documents, navigate the mdview webview, or make network requests unless the user explicitly enables the narrow remote-image preference.

The preview has two rendering boundaries:

1. Markdown and raw HTML are compiled by Marked, sanitized by DOMPurify, and filtered by mdview before insertion.
2. Mermaid source is rendered separately into SVG, so it receives both a source preflight and a second SVG sanitization pass.

Each Markdown render gets a fresh Marked parser session. `renderMarkdownDocument` returns sanitized HTML with heading, resource, and diagnostic metadata. The active render result feeds both Preview and Outline; search and Outline state changes reuse it. DOM enhancers add code controls, table scrolling, local-resource handling, search marks, and Mermaid viewers after sanitization. They do not parse Markdown or authorize local files.

## Markdown features that render

The parser uses GitHub-flavored Markdown and supports:

- headings
- paragraphs and line breaks
- emphasis, strong text, deletion, and inline code
- fenced code blocks
- blockquotes
- ordered and unordered lists
- disabled task-list checkboxes
- tables
- horizontal rules
- links
- images subject to the image-resource policy
- `details` and `summary`
- fenced code with Highlight.js common-language highlighting and escaped plaintext fallback
- callouts, `==highlights==`, and footnotes
- bounded inline and block KaTeX math
- Mermaid fenced blocks and promoted standalone Mermaid diagrams
- stable heading IDs and Outline metadata
- document-relative Markdown links, resolved only after a click

## HTML allowlist

Raw HTML is never trusted as an unrestricted document. The sanitized preview allowlist contains:

- text: `a`, `abbr`, `b`, `br`, `cite`, `code`, `del`, `dfn`, `em`, `i`, `ins`, `kbd`, `mark`, `q`, `s`, `samp`, `small`, `span`, `strike`, `strong`, `sub`, `sup`, `u`, `var`, `wbr`, and ruby text (`ruby`, `rp`, `rt`)
- blocks: `blockquote`, `details`, `summary`, `div`, `section`, `figure`, `figcaption`, `h1` through `h6`, `hr`, `p`, and `pre`
- lists: `ul`, `ol`, `li`, `dl`, `dt`, and `dd`
- tables: `table`, `caption`, `colgroup`, `col`, `thead`, `tbody`, `tfoot`, `tr`, `th`, and `td`
- `img`
- `input`, restricted after sanitization to disabled checkboxes generated for task lists

Allowed attributes are limited to formatting and renderer metadata: `align`, `valign`, `alt`, `aria-describedby`, `aria-label`, `checked`, `class`, `colspan`, `rowspan`, `scope`, `span`, `disabled`, `height`, `width`, `href`, `id`, `open`, `rel`, `reversed`, `start`, `value`, `src`, `title`, `type`, and specific `data-*` attributes for tasks, callouts, footnotes, math, code, anchors, and wikilinks. The sanitizer also permits `target` for the existing link handling; Preview intercepts activation and prevents browser navigation. KaTeX output passes through a separate sanitizer that permits its generated inline styles, while arbitrary Markdown style attributes remain blocked.

Three attributes are narrowed further after sanitization:

- `class` keeps only names the renderer itself emits, so a document cannot borrow the app's dialog or toolbar styles to imitate its interface.
- `width` and `height` accept plain numbers, `px`, or `%`, up to five digits.
- `id` and `<a name>` from a document become an inert `data-anchor` used only as a link target. Real heading IDs come from renderer metadata; untrusted input cannot choose them.

Math is inserted after sanitization, because its generated styles would not survive it. It replaces placeholder text nodes only. Placeholders carry a random part for each render, so a document cannot write one, and a placeholder inside an attribute becomes the formula's source text.

YAML front matter is split off before parsing and shown as escaped text. It is never evaluated.

Footnote IDs are retained only on the expected footnote section, list entries, and reference anchors. Highlighted code is generated before the main sanitizer so its `span` elements and classes pass through the same HTML boundary. Unknown and unlabelled code fences are escaped plaintext.

The following active-content surfaces are explicitly removed:

- scripts
- iframes
- objects and embeds
- forms
- audio and video
- source elements
- active text, button, submit, and image inputs
- raw SVG and MathML supplied through Markdown
- inline event handlers
- arbitrary style elements and style attributes
- custom data attributes from document input

There is no "trusted HTML" mode. No document can bypass sanitization.

## Image-resource policy

Remote images are blocked by default before sanitized HTML is inserted into the preview DOM. The policy applies equally to Markdown image syntax and raw HTML `img` elements.

Allowed document inputs by default:

- relative image paths resolved from the opened Markdown file's directory, including `../` references to parent folders
- blob URLs
- raster image data URLs for AVIF, BMP, GIF, JPEG, PNG, WebP, and supported icon formats

Relative paths do not enter the preview as privileged URLs. After the document source has passed the image policy, Rust decodes percent-encoded path bytes once, resolves and canonicalizes the path against the opened document, and requires a regular file with a supported image extension no larger than 20 MiB. mdview then creates the Tauri asset URL itself. Canonicalization also resolves filesystem aliases before authorization.

Blocked document inputs by default:

- `http://` and `https://` images
- protocol-relative URLs such as `//example.com/image.png`
- `file://` URLs
- document-supplied `asset:` and `tauri:` URLs
- FTP and other unsupported URI schemes
- SVG data documents
- non-image data URLs such as `data:text/html`

When **Remote Images** is explicitly enabled, HTTP and HTTPS images are permitted. Protocol-relative image URLs are normalized to HTTPS.

Blocked or unresolved images retain their alternative text and show an inline placeholder; their document-supplied source is removed before any request can be issued.

## Mermaid boundary

Mermaid does not share the ordinary Markdown HTML pipeline. It generates SVG after the Markdown preview has already been inserted, so mdview applies additional controls:

1. Mermaid source is scanned before `mermaid.render` runs.
2. When remote images are disabled, diagrams containing HTTP, HTTPS, FTP, WebSocket, or protocol-relative resource references are not rendered.
3. Mermaid runs with `securityLevel: "strict"`.
4. Generated SVG is sanitized with the DOMPurify SVG profile.
5. Scripts, `foreignObject`, iframes, objects, and embeds are forbidden.
6. Generated SVG image elements receive the same URL policy as ordinary Markdown images, including rejection of privileged schemes and SVG data documents.
7. Remote `href`, `xlink:href`, `src`, and remote style references are stripped from generated SVG unless remote images are enabled.

Diagram errors, including malformed source and blocked resource references, stay inside that diagram's viewer. Expanded-view and source-copy controls use the sanitized SVG and inert source text.

The source preflight is deliberately conservative. A Mermaid label containing a literal external URL may be blocked even when it was intended only as text. This is preferable to starting a network request before post-render SVG sanitization can run.

## Link navigation

Rendered documents cannot navigate the mdview webview directly.

For every Markdown link:

- default browser/webview navigation is prevented
- event propagation is stopped
- HTTP and HTTPS links show a native Tauri confirmation dialog
- confirmed links open through the Tauri opener in the operating system's default browser
- declined links remain unopened
- opener failures are reported in a native error dialog
- ordinary relative Markdown/text links (including `../` and percent-encoded paths) are resolved and canonicalized by Rust only after a click, then opened through mdview's existing tab path; targets must exist, be regular files, and use a supported Markdown/text extension
- local links are never resolved during rendering, hover, or automatic resource loading
- absolute paths and URI schemes supplied as document links remain blocked
- unsupported schemes such as `javascript:`, `mailto:`, or custom protocols are blocked and explained in a native dialog
- same-document fragment links only scroll to an existing element ID

Primary clicks and middle clicks pass through the same confirmation policy. Link context menus are suppressed so the embedded webview cannot expose an unconfirmed direct-navigation action.

## Application CSP

The Tauri webview content-security policy provides a second containment layer:

- scripts are limited to the application itself
- frames, objects, media, and forms are disabled
- network connections are disabled through `connect-src 'none'`
- image network access exists only because the runtime remote-image preference may opt in; mdview's render filters enforce the per-document decision before insertion

## Validation coverage

The current rendering branch's regression suite covers:

- script and active HTML removal
- the raw HTML allowlist
- task checkbox preservation with active-input removal
- Markdown and raw HTML remote-image blocking
- protocol-relative and unsupported image schemes
- whitespace-normalized image URLs
- document-supplied Tauri asset scheme rejection
- safe raster image data URLs and blocked SVG data documents
- explicit remote-image opt-in
- Mermaid source network-resource detection
- Mermaid SVG script and image-resource policy enforcement
- native external-link confirmation
- document-relative Markdown link canonicalization, percent decoding, aliases, missing/directory/unsupported targets, and privileged/absolute-path rejection
- parent-relative local image resolution, percent decoding, aliases, and existing file/extension/20 MiB checks
- one kitchen-sink Markdown corpus covering heading levels, duplicate IDs, rich blocks, resource metadata, and hostile raw HTML
- failure isolation for malformed math, Mermaid, unknown code languages, missing images, and broken local links
- deterministic 512-section render completion and heading/resource counts
- one-parse App behavior when search or Outline state changes
- declined and failed browser opens
- blocked protocol messaging
- link context-menu suppression
- Mermaid preflight before renderer invocation

## Residual assumptions

- DOMPurify, Marked, Mermaid, Tauri, and the platform webview remain security dependencies and should be kept updated.
- The remote-image setting is global application state, not a per-document trust decision.
- Local relative image loading intentionally permits a document to display supported images referenced relative to its location, including images in parent folders.
- mdview does not currently provide a host allowlist, one-time image consent, or per-document remembered trust.
