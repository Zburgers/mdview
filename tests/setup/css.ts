/// <reference types="node" />

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(__dirname, "../../src");

/** The app's own stylesheets in cascade order, without the bundled font imports. */
export function readAppCss(): string {
  const entry = readFileSync(resolve(root, "styles.css"), "utf8");
  return [...entry.matchAll(/@import "\.\/(styles\/[\w-]+\.css)";/g)]
    .map(([, file]) => readFileSync(resolve(root, file), "utf8").replaceAll("\r\n", "\n"))
    .join("\n");
}

/** The declarations of the first rule whose selector list is exactly `selector`. */
export function ruleFor(css: string, selector: string): string {
  const normalize = (value: string) => value.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ").trim();
  for (const [, selectors, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (normalize(selectors) === selector) return body;
  }
  return "";
}
