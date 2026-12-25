export type SourceSegment = { text: string; kind: string | null };

/** What a line starts inside of: ordinary Markdown, YAML front matter, or a fence. */
export type LineState = "text" | "meta" | "fence" | "code";

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const INLINE = /(`+)(?!`)[^\n]*?[^`]\1(?!`)|!?\[[^\]\n]*\](?:\([^)\n]*\)|\[[^\]\n]*\])|\[\[[^\]\n]+\]\]|<\/?[a-zA-Z][^>\n]*>|https?:\/\/[^\s)>\]]+|\*\*[^\s*][^\n]*?\*\*|__[^\s_][^\n]*?__|~~[^\n]+?~~|==[^\n]+?==|\*[^\s*][^*\n]*\*|\$[^\s$][^$\n]*\$/g;

/** One pass over the whole document, so each line can be highlighted on its own. */
export function lineStates(lines: readonly string[]): LineState[] {
  const states: LineState[] = [];
  let fence: { marker: string; length: number } | null = null;
  let inMeta = lines[0]?.trimEnd() === "---" && lines.some((line, index) => index > 1 && line.trimEnd() === "---");
  lines.forEach((line, index) => {
    if (inMeta) {
      states.push("meta");
      if (index > 0 && line.trimEnd() === "---") inMeta = false;
      return;
    }
    const match = FENCE.exec(line);
    if (fence) {
      const closes = match && match[1][0] === fence.marker && match[1].length >= fence.length && !line.trim().replace(/^[`~]+/, "");
      states.push(closes ? "fence" : "code");
      if (closes) fence = null;
      return;
    }
    if (match && !(match[1][0] === "`" && line.slice(match[0].length).includes("`"))) {
      fence = { marker: match[1][0], length: match[1].length };
      states.push("fence");
      return;
    }
    states.push("text");
  });
  return states;
}

export function tokenizeLine(line: string, state: LineState): SourceSegment[] {
  if (!line) return [];
  if (state === "code") return [{ text: line, kind: "code" }];
  if (state === "fence") return [{ text: line, kind: "fence" }];
  if (state === "meta") {
    const key = /^([\w .-]+)(:)/.exec(line);
    return key
      ? [{ text: key[1], kind: "meta-key" }, { text: line.slice(key[1].length), kind: "meta" }]
      : [{ text: line, kind: "meta" }];
  }
  if (/^ {0,3}#{1,6}(?:\s|$)/.test(line)) return [{ text: line, kind: "heading" }];
  if (/^ {0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/.test(line)) return [{ text: line, kind: "marker" }];

  const prefix = /^[ \t]*(?:>[ \t]?)*(?:(?:[-*+]|\d{1,9}[.)])[ \t]+(?:\[[ xX]\][ \t]+)?)?/.exec(line)?.[0] ?? "";
  const segments: SourceSegment[] = prefix.trim() ? [{ text: prefix, kind: "marker" }] : [];
  const rest = prefix.trim() ? line.slice(prefix.length) : line;
  let position = 0;
  for (const match of rest.matchAll(INLINE)) {
    if (match.index > position) segments.push({ text: rest.slice(position, match.index), kind: null });
    segments.push({ text: match[0], kind: inlineKind(match[0]) });
    position = match.index + match[0].length;
  }
  if (position < rest.length) segments.push({ text: rest.slice(position), kind: null });
  return segments;
}

function inlineKind(text: string): string {
  if (text.startsWith("`")) return "code";
  if (/^(?:!?\[|https?:)/.test(text)) return "link";
  if (text.startsWith("<")) return "tag";
  if (text.startsWith("$")) return "math";
  if (text.startsWith("==")) return "mark";
  return "strong";
}

/** Splits segments at match boundaries so search hits can be shown over syntax colours. */
export function withHits(
  segments: readonly SourceSegment[],
  hits: ReadonlyArray<{ start: number; end: number; current: boolean }>
): Array<SourceSegment & { hit: "hit" | "current" | null }> {
  const output: Array<SourceSegment & { hit: "hit" | "current" | null }> = [];
  let offset = 0;
  for (const segment of segments) {
    let position = 0;
    for (const hit of hits) {
      const from = Math.max(0, hit.start - offset);
      const to = Math.min(segment.text.length, hit.end - offset);
      if (to <= position || from >= segment.text.length || to <= from) continue;
      if (from > position) output.push({ ...segment, text: segment.text.slice(position, from), hit: null });
      output.push({ ...segment, text: segment.text.slice(Math.max(from, position), to), hit: hit.current ? "current" : "hit" });
      position = to;
    }
    if (position < segment.text.length) output.push({ ...segment, text: segment.text.slice(position), hit: null });
    offset += segment.text.length;
  }
  return output;
}
