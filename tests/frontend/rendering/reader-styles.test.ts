import { describe, expect, it } from "vitest";
import { enhanceTables } from "../../../src/rendering/enhancers/tables";
import { renderMarkdownDocument } from "../../../src/rendering/render";
import { readAppCss, ruleFor } from "../../setup/css";

const css = readAppCss();
const rule = (selector: string) => ruleFor(css, selector);

describe("reader CSS contract", () => {
  it("preserves GFM alignment through the renderer, sanitizer, and wrapper", async () => {
    const result = await renderMarkdownDocument("| Left | Center | Right |\n| :--- | :---: | ---: |\n| a | b | c |");
    const root = document.createElement("article");
    root.innerHTML = result.html;
    enhanceTables(root);

    expect(root.querySelectorAll("th[align]")).toHaveLength(3);
    expect(root.querySelector("th[align=\"left\"]")).not.toBeNull();
    expect(root.querySelector("th[align=\"center\"]")).not.toBeNull();
    expect(root.querySelector("th[align=\"right\"]")).not.toBeNull();
  });

  it("wraps tables without changing their semantics or GFM alignment", () => {
    const root = document.createElement("article");
    root.innerHTML = '<table><thead><tr><th align="right">Amount</th></tr></thead><tbody><tr><td align="right">42</td></tr></tbody></table>';
    const table = root.querySelector("table");

    enhanceTables(root);
    enhanceTables(root);

    expect(root.querySelectorAll(".table-scroll")).toHaveLength(1);
    expect(root.querySelector(".table-scroll table")).toBe(table);
    expect(root.querySelector("th")?.getAttribute("align")).toBe("right");
    expect(root.querySelector("td")?.textContent).toBe("42");
  });

  it("shows long content in full: text and code wrap, wide tables scroll", () => {
    expect(rule(".markdown-body")).toContain("overflow-wrap: break-word");
    expect(rule(".markdown-body .table-scroll")).toContain("overflow-x: auto");
    expect(rule(".markdown-body table")).toContain("width: 100%");
    expect(rule(".markdown-body pre")).toContain("overflow: auto");
    expect(rule('[data-code-wrap="on"] .code-frame:not([data-wrap="off"]) pre, .markdown-body .code-frame[data-wrap="on"] pre'))
      .toContain("white-space: pre-wrap");
    expect(rule(".markdown-body img")).toContain("max-width: 100%");
    expect(rule(".markdown-body .mermaid-host")).toContain("overflow-x: auto");
  });

  it("gives every callout type an icon and a hue", () => {
    for (const type of ["note", "abstract", "info", "todo", "tip", "important", "success", "question", "warning", "caution", "failure", "danger", "bug", "example", "quote"]) {
      expect(rule(`.callout-${type}`), type).toMatch(/--hue: var\(--hue-\w+\); --icon: url/);
    }
  });

  it("docks Outline beside the document and overlays it only when asked", () => {
    expect(rule(".workspace")).toContain("position: relative");
    expect(rule(".outline-panel")).not.toContain("position: absolute");
    expect(rule(".outline-panel.is-overlay")).toContain("position: absolute");
    expect(rule(".workspace:has(> .outline-panel:not(.is-overlay))")).toContain("grid-template-columns");
  });

  describe("print", () => {
    const print = css.slice(css.indexOf("@media print"));

    it("hides every part of the interface", () => {
      const hidden = print.match(/([^{}]+)\{\s*display: none !important;/)?.[1] ?? "";
      for (const part of [".toolbar", ".window-titlebar", ".tab-strip", ".app-statusbar", ".source-scroll", ".preview-scroll", ".outline-panel", ".code-toolbar", ".diagram-viewer-controls", ".toast-region", ".modal-backdrop"]) {
        expect(hidden).toContain(part);
      }
    });

    it("releases every viewport-height ancestor so long documents paginate", () => {
      expect(print).toMatch(/html, body, #root \{[^}]*height: auto;[^}]*overflow: visible;/);
      expect(print).toMatch(/\.app-shell, \.workspace, \.workspace > \.print-page \{[^}]*height: auto;[^}]*overflow: visible;/);
    });
  });
});
