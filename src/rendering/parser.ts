import { Marked, Renderer, Tokenizer, type Token, type Tokens } from "marked";
import markedFootnote from "marked-footnote";
import { createCalloutExtension } from "./extensions/callouts";
import { createCodeRenderer } from "./extensions/code";
import { highlightExtension } from "./extensions/highlights";
import { createMathExtensions } from "./extensions/math";
import { Slugger } from "./slugger";
import { preserveSourceLayout, sourceLayoutExtensions } from "./sourceLayout";
import type { HeadingEntry, RenderDiagnostic, RenderResource } from "./types";

export type RenderSession = {
  markdown: string;
  headings: HeadingEntry[];
  resources: RenderResource[];
  diagnostics: RenderDiagnostic[];
  /** Placeholder to generated markup, plus the source to show where markup cannot go. */
  math: Map<string, { html: string; source: string }>;
  slugger: Slugger;
  mathPrefix: string;
  nextMathIndex: number;
  headingMarkerPrefix: string;
  sourceMarkerPrefix: string;
  sourceLines: number[];
};

export function createRenderSession(markdown: string): RenderSession {
  // Unguessable, so a document cannot write a marker itself, encoded or not.
  const secret = Array.from(crypto.getRandomValues(new Uint32Array(2)), (part) => part.toString(36)).join("");
  return {
    markdown,
    headings: [],
    resources: [],
    diagnostics: [],
    math: new Map(),
    slugger: new Slugger(),
    mathPrefix: `__MDVIEW_KATEX_${secret}_`,
    nextMathIndex: 0,
    headingMarkerPrefix: `__MDVIEW_HEADING_${secret}_`,
    sourceMarkerPrefix: `__MDVIEW_SOURCE_${secret}_`,
    sourceLines: []
  };
}

export function createRenderParser(session: RenderSession): Marked {
  const parser = new Marked({ async: false, breaks: true, gfm: true });
  let repeatedDefinitions = 0;
  parser.use({
    tokenizer: {
      def(src) {
        const token = Tokenizer.prototype.def.call(this, src);
        // Marked drops a repeated link definition, which would shift the line
        // number of everything after it. The first definition still wins.
        if (token && this.lexer.tokens.links[token.tag]) token.tag += `\n${repeatedDefinitions++}`;
        return token;
      }
    },
    hooks: { processAllTokens: (tokens) => preserveSourceLayout(tokens, session.sourceLines) },
    renderer: {
      ...createCodeRenderer(escapeAttribute),
      listitem(token) {
        const line = (token as typeof token & { sourceLine?: number }).sourceLine;
        const html = Renderer.prototype.listitem.call(this, token);
        if (line === undefined) return html;
        const task = token.task ? ` ${session.sourceMarkerPrefix}TASK` : "";
        return html.replace(/^<li>/, `<li class="${session.sourceMarkerPrefix}${line}${task}">`);
      },
      image(token) {
        // Marked pastes rendered markup from extensions into alt="", unescaped.
        const text = token.tokens ? mathToSource(inlineTokenText(this.parser.parseInline(token.tokens)), session) : token.text;
        return Renderer.prototype.image.call(this, { ...token, tokens: undefined, text: escapeAttribute(text) } as unknown as Tokens.Image);
      },
      heading(token) {
        const level = token.depth as HeadingEntry["level"];
        const rendered = this.parser.parseInline(token.tokens);
        const text = mathToSource(inlineTokenText(rendered), session);
        const id = session.slugger.slug(text);
        const ordinal = session.headings.length;
        session.headings.push({ id, text, level, ordinal });
        return `<h${level} class="${session.headingMarkerPrefix}${ordinal}">${rendered}</h${level}>\n`;
      }
    },
    walkTokens(token: Token) {
      if ((token.type === "image" || token.type === "link") && "href" in token) {
        const raw = token.href;
        session.resources.push({
          kind: token.type === "image" ? "image" : /^https?:\/\//i.test(raw) ? "remote-link" : "local-link",
          raw
        });
      }
    },
    extensions: [
      ...sourceLayoutExtensions(session.sourceMarkerPrefix),
      createCalloutExtension(escapeAttribute),
      {
        name: "wikilink",
        level: "inline",
        start(src: string) {
          const idx = src.indexOf("[[");
          return idx >= 0 ? idx : undefined;
        },
        tokenizer(src: string) {
          const match = /^\[\[([^\]]+)\]\]/.exec(src);
          if (!match) return undefined;
          const [linkTarget, aliasText] = match[1].split("|", 2);
          const targetEnd = linkTarget.search(/[#^]/);
          const target = (targetEnd < 0 ? linkTarget : linkTarget.slice(0, targetEnd)).trim();
          if (!target) return undefined;
          const fragment = targetEnd < 0 ? "" : linkTarget.slice(targetEnd);
          const headingStart = fragment.startsWith("#") ? 1 : 0;
          const blockStart = fragment.indexOf("^");
          return {
            type: "wikilink",
            raw: match[0],
            target,
            alias: aliasText?.trim() || target,
            heading: headingStart ? fragment.slice(headingStart, blockStart < 0 ? undefined : blockStart).trim() : "",
            block: blockStart < 0 ? "" : fragment.slice(blockStart + 1).trim()
          };
        },
        renderer(token: unknown) {
          const t = token as { target: string; alias: string; heading: string; block: string };
          const slug = slugifyWikilink(t.target);
          const headingAttr = t.heading ? ` data-heading="${escapeAttribute(t.heading)}"` : "";
          const blockAttr = t.block ? ` data-block="${escapeAttribute(t.block)}"` : "";
          return `<a class="wikilink" data-wikilink="${escapeAttribute(t.target)}"${headingAttr}${blockAttr} href="#wikilink-${escapeAttribute(slug)}">${escapeAttribute(t.alias)}</a>`;
        }
      },
      highlightExtension,
      ...createMathExtensions(session, escapeAttribute)
    ]
  });
  parser.use(markedFootnote());
  return parser;
}

export function mathToSource(text: string, session: RenderSession): string {
  if (!text.includes(session.mathPrefix)) return text;
  return text.replace(mathPlaceholder(session), (placeholder) => session.math.get(placeholder)?.source ?? "");
}

export function mathPlaceholder(session: RenderSession): RegExp {
  return new RegExp(`${session.mathPrefix}\\d+__`, "g");
}

export function escapeAttribute(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export function promoteStandaloneMermaid(markdown: string, sourceLines?: number[]): string {
  const lines = markdown.split("\n");
  const output: string[] = [];
  let fence: { marker: string; length: number } | null = null;
  for (let index = 0; index < lines.length;) {
    const line = lines[index];
    const fenceMarker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence || fenceMarker) {
      if (fence) {
        if (fenceMarker && fenceMarker[1][0] === fence.marker &&
            fenceMarker[1].length >= fence.length && !fenceMarker[2].trim()) fence = null;
      } else if (fenceMarker && (fenceMarker[1][0] !== "`" || !fenceMarker[2].includes("`"))) {
        fence = { marker: fenceMarker[1][0], length: fenceMarker[1].length };
      }
      output.push(line);
      sourceLines?.push(index);
      index += 1;
      continue;
    }
    if (isMermaidStart(line, lines[index + 1]) && startsAtBlockBoundary(output)) {
      const block: string[] = [];
      const start = index;
      while (index < lines.length && lines[index].trim() !== "") block.push(lines[index++]);
      output.push("```mermaid");
      sourceLines?.push(start);
      block.forEach((line, offset) => {
        output.push(line);
        sourceLines?.push(start + offset);
      });
      output.push("```");
      sourceLines?.push(index - 1);
      continue;
    }
    output.push(line);
    sourceLines?.push(index);
    index += 1;
  }
  return output.join("\n");
}

function inlineTokenText(html: string): string {
  const document = new DOMParser().parseFromString(html, "text/html");
  document.querySelectorAll("script, style").forEach((element) => element.remove());
  return document.body.textContent ?? "";
}

function slugifyWikilink(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

// A bare keyword such as "graph" or "timeline" is also ordinary prose, so a
// diagram needs its real opening line, not just a matching first word.
const mermaidOpenings = [
  /^ {0,3}(?:graph|flowchart)(?:-elk)?[ \t]+(?:TB|TD|BT|RL|LR)\b/,
  /^ {0,3}(?:sequenceDiagram|classDiagram(?:-v2)?|stateDiagram(?:-v2)?|erDiagram|journey|gantt|mindmap|timeline)[ \t]*$/,
  /^ {0,3}gitGraph(?:[ \t]+(?:LR|TB|BT))?[ \t]*:?[ \t]*$/,
  /^ {0,3}pie(?:[ \t]+showData)?(?:[ \t]+title\b.*)?[ \t]*$/
];

function isMermaidStart(line: string, nextLine: string | undefined): boolean {
  return Boolean(nextLine?.trim()) && mermaidOpenings.some((opening) => opening.test(line));
}

function startsAtBlockBoundary(output: string[]): boolean {
  const previous = output[output.length - 1];
  return previous === undefined || previous.trim() === "";
}
