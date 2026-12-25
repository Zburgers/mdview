export type FrontMatter = {
  /** Markdown after the front matter block. */
  body: string;
  /** Number of source lines the block occupied. */
  lineCount: number;
  entries: Array<{ key: string; value: string }>;
};

const OPENING = /^---[ \t]*\r?\n/;
const CLOSING = /^(?:---|\.\.\.)[ \t]*$/;
const KEY = /^([A-Za-z_][\w .-]*?)[ \t]*:(?:[ \t]+(.*))?$/;

/**
 * Reads a leading YAML block for display only. This is deliberately not a YAML
 * parser: nested values are shown as written, never evaluated.
 */
export function splitFrontMatter(markdown: string): FrontMatter | null {
  if (!OPENING.test(markdown)) return null;
  const lines = markdown.split("\n");
  const end = lines.findIndex((line, index) => index > 0 && CLOSING.test(line.replace(/\r$/, "")));
  if (end < 2) return null;

  const entries: FrontMatter["entries"] = [];
  for (const raw of lines.slice(1, end)) {
    const line = raw.replace(/\r$/, "");
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    const match = KEY.exec(line);
    if (match) {
      entries.push({ key: match[1], value: unquote((match[2] ?? "").trim()) });
      continue;
    }
    // A continuation needs a key to belong to; otherwise this is ordinary
    // Markdown between two thematic breaks.
    const current = entries.at(-1);
    if (!current || !/^(?:[ \t]+|-[ \t])/.test(line)) return null;
    const item = unquote(line.trim().replace(/^-[ \t]+/, ""));
    current.value = /^[>|][+-]?$/.test(current.value) || !current.value ? item : `${current.value}, ${item}`;
  }
  if (entries.length === 0) return null;
  return { body: lines.slice(end + 1).join("\n"), lineCount: end + 1, entries };
}

export function renderFrontMatter(entries: FrontMatter["entries"], escape: (value: string) => string): string {
  const rows = entries
    .map(({ key, value }) => `<dt>${escape(key)}</dt><dd>${escape(value.replace(/^\[(.*)\]$/, "$1")) || "—"}</dd>`)
    .join("");
  return `<details class="front-matter"><summary>Document properties</summary><dl>${rows}</dl></details>\n`;
}

function unquote(value: string): string {
  return /^(["']).*\1$/.test(value) && value.length > 1 ? value.slice(1, -1) : value;
}
