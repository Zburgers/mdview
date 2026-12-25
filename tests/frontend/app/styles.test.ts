import { describe, expect, it } from "vitest";
import { readAppCss, ruleFor } from "../../setup/css";

const css = readAppCss();
const rule = (selector: string) => ruleFor(css, selector);

describe("desktop layout CSS", () => {
  it("prevents the webview page from becoming the scroll container", () => {
    expect(rule("html, body, #root")).toContain("height: 100%");
    expect(rule("html, body, #root")).toContain("overflow: hidden");
    expect(rule(".app-shell")).toContain("height: 100dvh");
    expect(rule(".app-shell")).toContain("overflow: hidden");
    expect(rule(".workspace")).toContain("overflow: hidden");
  });

  it("keeps scrolling scoped to the markdown panes", () => {
    for (const pane of [".source-scroll", ".preview-scroll"]) {
      expect(rule(pane)).toContain("height: 100%");
      expect(rule(pane)).toContain("overflow: auto");
    }
  });

  it("keeps editor and preview text out of transformed workspace layers", () => {
    for (const layer of [".workspace", ".source-scroll", ".source-backdrop", ".preview"]) {
      expect(rule(layer)).not.toMatch(/animation:|transform:/);
    }
  });

  it("keeps the preferences header fixed while its content scrolls", () => {
    expect(rule(".settings-panel")).toContain("grid-template-rows: auto minmax(0, 1fr)");
    expect(rule(".settings-panel")).toContain("overflow: hidden");
    expect(rule(".settings-content")).toContain("overflow-y: auto");
    expect(rule(".settings-content")).toContain("overscroll-behavior: contain");
  });

  it("wraps source text the same way in the textarea and the layer drawn over it", () => {
    expect(rule(".source-pane, .source-backdrop")).toContain("white-space: pre;");
    const wrapped = rule(".is-wrapped .source-pane, .is-wrapped .source-backdrop");
    expect(wrapped).toContain("white-space: pre-wrap");
    expect(wrapped).toContain("overflow-wrap: break-word");
    // Anything that changes glyph width would push text away from the caret.
    const tokens = [...css.matchAll(/\.tk-[\w-]+[^{}]*\{([^}]*)\}/g)].map(([, body]) => body).join("");
    expect(tokens).not.toMatch(/font-(?!weight)|letter-spacing|padding|margin/);
  });
});
