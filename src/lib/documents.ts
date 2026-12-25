import type { LineEnding, MarkdownTab, ReadFileResponse } from "../types";
import { getMarkdownFileName, normalizeMarkdownText } from "./markdown";

const BOM = "\uFEFF";

export function createEmptyTab(id: string, isOpen = false): MarkdownTab {
  return {
    id,
    isOpen,
    path: null,
    name: isOpen ? "Untitled" : "Home",
    markdown: "",
    savedMarkdown: "",
    lineEnding: "\n",
    hasBom: false,
    modifiedMs: null,
    warning: null,
    dirty: false
  };
}

export function tabFromFile(response: ReadFileResponse, id: string): MarkdownTab {
  const hasBom = response.contents.startsWith(BOM);
  const text = hasBom ? response.contents.slice(1) : response.contents;
  const markdown = text.replaceAll("\r\n", "\n");
  return {
    ...createEmptyTab(id, true),
    path: response.path,
    name: getMarkdownFileName(response.path),
    markdown,
    savedMarkdown: markdown,
    lineEnding: dominantLineEnding(text),
    hasBom,
    modifiedMs: response.modifiedMs ?? null,
    warning: response.lossy ? normalizeMarkdownText(response.contents).warning : null
  };
}

/** A textarea only ever holds "\n". Writing its value as-is would rewrite every line of a CRLF file. */
export function fileContents(tab: Pick<MarkdownTab, "lineEnding" | "hasBom">, markdown: string): string {
  const text = tab.lineEnding === "\r\n" ? markdown.replaceAll("\n", "\r\n") : markdown;
  return tab.hasBom ? BOM + text : text;
}

export function editTab(tab: MarkdownTab, markdown: string): MarkdownTab {
  return { ...tab, markdown, dirty: markdown !== tab.savedMarkdown };
}

export function isBlankStartTab(tab: MarkdownTab): boolean {
  return !tab.isOpen && !tab.dirty && tab.path === null && tab.markdown.length === 0;
}

function dominantLineEnding(text: string): LineEnding {
  const windows = text.split("\r\n").length - 1;
  const all = text.split("\n").length - 1;
  return windows > 0 && windows * 2 >= all ? "\r\n" : "\n";
}

export type DocumentStats = { words: number; minutes: number };

export function documentStats(markdown: string): DocumentStats {
  const text = markdown
    .replace(/^---\n[\s\S]*?\n---(?:\n|$)/, "")
    .replace(/<[^>\n]*>/g, " ")
    .replace(/\]\([^)\n]*\)/g, "] ");
  const words = text.match(/[\p{L}\p{N}][\p{L}\p{N}'’_-]*/gu)?.length ?? 0;
  return { words, minutes: words === 0 ? 0 : Math.max(1, Math.round(words / 230)) };
}
