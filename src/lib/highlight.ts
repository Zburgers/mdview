const HIT = "search-hit";
const SKIPPED = "script, style, svg, button, .code-toolbar, .mermaid-host, .katex, .sr-only";
const BLOCKS = "p, li, dt, dd, td, th, h1, h2, h3, h4, h5, h6, pre, summary, caption, figcaption, blockquote, div, section, details, article";

/**
 * Marks every match of `query` and returns how many there are. A match may span
 * several inline elements, such as "const answer" inside highlighted code, so
 * one match can produce more than one <mark>; `data-match` ties them together.
 * Only marks created here are ever removed: `==highlight==` marks are content.
 */
export function highlightText(root: HTMLElement, query: string): number {
  clearSearchHits(root);
  const needle = query.trim();
  if (!needle) return 0;

  const matcher = new RegExp(escapeRegExp(needle), "giu");
  let count = 0;
  for (const nodes of textRuns(root)) {
    const text = nodes.map((node) => node.data).join("");
    const matches = Array.from(text.matchAll(matcher), (match) => ({
      start: match.index,
      end: match.index + match[0].length,
      id: count++
    }));
    if (matches.length > 0) markRun(nodes, matches);
  }
  return count;
}

/** Emphasises one match, scrolls to it, and returns whether it exists. */
export function activateMatch(root: HTMLElement, index: number): boolean {
  root.querySelectorAll(`mark.${HIT}.is-current`).forEach((mark) => mark.classList.remove("is-current"));
  const marks = root.querySelectorAll<HTMLElement>(`mark.${HIT}[data-match="${index}"]`);
  if (marks.length === 0) return false;
  marks.forEach((mark) => mark.classList.add("is-current"));
  // A match inside a collapsed callout has no position until it is opened.
  for (let details = marks[0].closest("details"); details; details = details.parentElement?.closest("details") ?? null) {
    if (!marks[0].closest("summary")) details.open = true;
  }
  marks[0].scrollIntoView({ block: "center", inline: "nearest" });
  return true;
}

export function findInText(text: string, query: string): Array<{ start: number; end: number }> {
  const needle = query.trim();
  if (!needle) return [];
  return Array.from(text.matchAll(new RegExp(escapeRegExp(needle), "giu")), (match) => ({
    start: match.index,
    end: match.index + match[0].length
  }));
}

function textRuns(root: HTMLElement): Text[][] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => node.parentElement?.closest(SKIPPED) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
  });
  const runs: Text[][] = [];
  let container: Element | null = null;
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const block = node.parentElement?.closest(BLOCKS) ?? root;
    if (block !== container || runs.length === 0) {
      runs.push([]);
      container = block;
    }
    runs[runs.length - 1].push(node);
  }
  return runs;
}

function markRun(nodes: Text[], matches: Array<{ start: number; end: number; id: number }>): void {
  let offset = 0;
  for (const node of nodes) {
    const text = node.data;
    const nodeStart = offset;
    offset += text.length;
    const inside = matches.filter(({ start, end }) => start < offset && end > nodeStart);
    if (inside.length === 0) continue;

    const fragment = document.createDocumentFragment();
    let position = 0;
    for (const { start, end, id } of inside) {
      const from = Math.max(0, start - nodeStart);
      const to = Math.min(text.length, end - nodeStart);
      if (from > position) fragment.append(text.slice(position, from));
      const mark = document.createElement("mark");
      mark.className = HIT;
      mark.dataset.match = String(id);
      mark.textContent = text.slice(from, to);
      fragment.append(mark);
      position = to;
    }
    if (position < text.length) fragment.append(text.slice(position));
    node.replaceWith(fragment);
  }
}

function clearSearchHits(root: HTMLElement): void {
  const parents = new Set<Node>();
  root.querySelectorAll(`mark.${HIT}`).forEach((mark) => {
    if (mark.parentNode) parents.add(mark.parentNode);
    mark.replaceWith(document.createTextNode(mark.textContent ?? ""));
  });
  parents.forEach((parent) => parent.normalize());
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
