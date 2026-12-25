import { describe, expect, it } from "vitest";
import { themes } from "../../../src/lib/themes";
import { readAppCss } from "../../setup/css";

const css = readAppCss();

function tokensFor(theme: string): Record<string, string> {
  const body = css.match(new RegExp(`\\[data-theme="${theme}"\\] \\{([^}]*)\\}`))?.[1] ?? "";
  return Object.fromEntries([...body.matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)].map(([, name, value]) => [name, value]));
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const names = themes.map((theme) => theme.value).filter((value) => value !== "system");
const chrome = ["app", "bar", "pop", "field"];
const readable: Array<[foreground: string, backgrounds: string[]]> = [
  ["text", [...chrome, "canvas", "page", "code-bg"]],
  ["text-2", [...chrome, "canvas", "page", "code-bg"]],
  ["text-3", [...chrome, "page"]],
  ["accent-text", [...chrome, "page", "field"]],
  ["accent-ink", ["accent", "accent-hover"]],
  ["mark-ink", ["mark"]],
  ...["info", "tip", "important", "warning", "danger", "neutral"].map((hue): [string, string[]] => [`hue-${hue}`, ["page", "bar"]]),
  ...["comment", "keyword", "string", "number", "title", "type", "attr"].map((hue): [string, string[]] => [`hue-${hue}`, ["code-bg", "field"]])
];

describe.each(names)("%s theme", (name) => {
  const tokens = tokensFor(name);

  it("defines the same tokens as every other theme", () => {
    expect(Object.keys(tokens).sort()).toEqual(Object.keys(tokensFor("light")).sort());
    expect(Object.keys(tokens).length).toBeGreaterThan(30);
  });

  it("keeps every text and surface pair at 4.5:1 or better", () => {
    const failures = readable.flatMap(([foreground, backgrounds]) => backgrounds
      .map((background) => ({ pair: `${foreground} on ${background}`, ratio: contrast(tokens[foreground], tokens[background]) }))
      .filter(({ ratio }) => ratio < 4.5)
      .map(({ pair, ratio }) => `${pair}: ${ratio.toFixed(2)}`));
    expect(failures).toEqual([]);
  });

  it("separates the page from the canvas behind it", () => {
    expect(contrast(tokens.page, tokens.canvas)).toBeGreaterThanOrEqual(1.2);
  });

  it("keeps text readable over a search hit", () => {
    const mixed = `#${[1, 3, 5].map((start) => {
      const [page, accent] = [tokens.page, tokens["accent-text"]].map((hex) => Number.parseInt(hex.slice(start, start + 2), 16));
      return Math.round(page + (accent - page) * 0.32).toString(16).padStart(2, "0");
    }).join("")}`;
    expect(css).toContain("--hit: color-mix(in srgb, var(--accent-text) 32%, var(--page));");
    expect(contrast(tokens.text, mixed)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps control outlines at 3:1 against the surfaces they sit on", () => {
    for (const surface of ["bar", "pop", "page"]) {
      expect(contrast(tokens["line-strong"], tokens[surface])).toBeGreaterThanOrEqual(3);
    }
  });
});
