import { describe, expect, it, vi } from "vitest";
import { activateMatch, findInText, highlightText } from "../../../src/lib/highlight";

function article(html: string) {
  const root = document.createElement("article");
  root.innerHTML = html;
  return root;
}

describe("highlightText", () => {
  it("highlights text nodes without changing attributes or tags", () => {
    const root = article('<a href="https://example.com/search">Search result</a>');

    expect(highlightText(root, "search")).toBe(1);
    expect(root.querySelector("a")?.href).toBe("https://example.com/search");
    expect(root.querySelector("mark.search-hit")?.textContent).toBe("Search");
    expect(root.textContent).toBe("Search result");
  });

  it("clears its own hits but keeps marks that belong to the document", () => {
    const root = article("<p>Hello <mark>important world</mark> and world</p>");
    const original = root.innerHTML;

    expect(highlightText(root, "world")).toBe(2);
    expect(root.querySelectorAll("mark.search-hit")).toHaveLength(2);
    expect(highlightText(root, "")).toBe(0);
    expect(root.innerHTML).toBe(original);
  });

  it("counts a match once when it spans several inline elements", () => {
    const root = article('<pre><code><span class="hljs-keyword">const</span> answer = 42;</code></pre><p>const</p><p>answer</p>');

    expect(highlightText(root, "const answer")).toBe(1);
    const marks = [...root.querySelectorAll<HTMLElement>("mark.search-hit")];
    expect(marks.map((mark) => mark.textContent).join("")).toBe("const answer");
    expect(new Set(marks.map((mark) => mark.dataset.match))).toEqual(new Set(["0"]));
  });

  it("leaves rendered diagrams, math, and code controls untouched", () => {
    const root = article('<div class="mermaid-host"><svg><text>find</text></svg></div><div class="code-toolbar"><button>find</button></div><p>find</p>');
    expect(highlightText(root, "find")).toBe(1);
    expect(root.querySelector("svg mark, button mark")).toBeNull();
  });

  it("moves the current match and opens a collapsed callout around it", () => {
    const root = article("<p>one</p><details><summary>More</summary><p>one</p></details>");
    HTMLElement.prototype.scrollIntoView = vi.fn();
    highlightText(root, "one");

    expect(activateMatch(root, 0)).toBe(true);
    expect(activateMatch(root, 1)).toBe(true);
    expect(root.querySelectorAll(".is-current")).toHaveLength(1);
    expect(root.querySelector("details")?.open).toBe(true);
    expect(activateMatch(root, 9)).toBe(false);
  });

  it("finds literal text in the source", () => {
    expect(findInText("a.b a.b axb", "a.b")).toEqual([{ start: 0, end: 3 }, { start: 4, end: 7 }]);
    expect(findInText("abc", "  ")).toEqual([]);
  });
});
