import {
  memo, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState,
  type ClipboardEvent, type DragEvent, type Ref, type RefObject
} from "react";
import { findInText } from "../lib/highlight";
import { lineStates, tokenizeLine, withHits, type LineState } from "../lib/sourceTokens";

// Past this size, one element per line costs more than colouring is worth.
const MAX_HIGHLIGHTED_LINES = 8_000;
const MAX_HIGHLIGHTED_LENGTH = 600_000;

export type SourceEditorHandle = {
  focus: () => void;
  /** Inserts through the browser so the edit can be undone. */
  insert: (text: string) => void;
  selectRange: (start: number, end: number) => void;
};

export type CaretPosition = { line: number; column: number };

type SourceEditorProps = {
  ref?: Ref<SourceEditorHandle>;
  value: string;
  /** A new number means the text was replaced from outside; the browser's undo history no longer fits it. */
  revision: number;
  wordWrap: boolean;
  searchQuery: string;
  activeMatch: number;
  scrollerRef: RefObject<HTMLElement | null>;
  onChange: (value: string) => void;
  onScroll: () => void;
  onCaret: (position: CaretPosition) => void;
  onPaste: (event: ClipboardEvent<HTMLTextAreaElement>) => void;
  onDragOver: (event: DragEvent<HTMLTextAreaElement>) => void;
  onDrop: (event: DragEvent<HTMLTextAreaElement>) => void;
};

export function SourceEditor({
  ref, value, revision, wordWrap, searchQuery, activeMatch, scrollerRef,
  onChange, onScroll, onCaret, onPaste, onDragOver, onDrop
}: SourceEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const plainScrollRef = useRef(0);
  const [currentLine, setCurrentLine] = useState(0);
  const lines = useMemo(() => value.split("\n"), [value]);
  const highlighted = lines.length <= MAX_HIGHLIGHTED_LINES && value.length <= MAX_HIGHLIGHTED_LENGTH;
  const states = useMemo(() => highlighted ? lineStates(lines) : [], [highlighted, lines]);
  const hitsByLine = useMemo(
    () => highlighted ? hitsPerLine(value, lines, searchQuery, activeMatch) : new Map<number, string>(),
    [activeMatch, highlighted, lines, searchQuery, value]
  );

  useLayoutEffect(() => {
    scrollerRef.current = highlighted ? wrapperRef.current : textareaRef.current;
    return () => { scrollerRef.current = null; };
  }, [highlighted, revision, scrollerRef]);

  // Without highlighting the textarea itself scrolls, and a new one starts at the top.
  useLayoutEffect(() => {
    if (!highlighted && textareaRef.current) textareaRef.current.scrollTop = plainScrollRef.current;
  }, [highlighted, revision]);

  useImperativeHandle(ref, () => ({
    focus: () => textareaRef.current?.focus({ preventScroll: true }),
    insert: (text) => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      textarea.focus({ preventScroll: true });
      if (typeof document.execCommand === "function" && document.execCommand("insertText", false, text)) return;
      const { selectionStart, selectionEnd } = textarea;
      const position = selectionStart + text.length;
      onChange(textarea.value.slice(0, selectionStart) + text + textarea.value.slice(selectionEnd));
      requestAnimationFrame(() => textarea.setSelectionRange(position, position));
    },
    selectRange: (start, end) => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      textarea.setSelectionRange(start, end);
      const line = textarea.value.slice(0, start).split("\n").length - 1;
      const scroller = scrollerRef.current;
      if (!scroller) return;
      const element = scroller.querySelectorAll<HTMLElement>(".ln")[line];
      const top = element?.offsetTop ?? line * (Number.parseFloat(getComputedStyle(textarea).lineHeight) || 20);
      scroller.scrollTop = Math.max(0, top - scroller.clientHeight / 2);
    }
  }), [onChange, scrollerRef]);

  function reportCaret() {
    const textarea = textareaRef.current;
    if (!textarea) return;
    const before = textarea.value.slice(0, textarea.selectionStart);
    const lineStart = before.lastIndexOf("\n") + 1;
    const line = before.split("\n").length;
    setCurrentLine(line - 1);
    onCaret({ line, column: before.length - lineStart + 1 });
  }

  useEffect(reportCaret, [value]);

  const digits = Math.max(2, String(lines.length).length);
  return (
    <div
      className={`source-scroll${wordWrap ? " is-wrapped" : ""}${highlighted ? "" : " is-plain"}`}
      onScroll={highlighted ? onScroll : undefined}
      ref={wrapperRef}
      style={{ "--gutter-digits": digits } as React.CSSProperties}
    >
      <div className="source-sheet">
        <textarea
          aria-label="Markdown source"
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          className="source-pane"
          key={revision}
          onChange={(event) => onChange(event.currentTarget.value)}
          onDragOver={onDragOver}
          onDrop={onDrop}
          onKeyDown={(event) => {
            if (event.key !== "Tab" || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
            if (typeof document.execCommand !== "function") return;
            event.preventDefault();
            const textarea = event.currentTarget;
            const { selectionStart, selectionEnd } = textarea;
            if (!textarea.value.slice(selectionStart, selectionEnd).includes("\n")) {
              document.execCommand("insertText", false, "  ");
              return;
            }
            const start = textarea.value.lastIndexOf("\n", selectionStart - 1) + 1;
            const indented = textarea.value.slice(start, selectionEnd).replace(/^(?=.)/gm, "  ");
            textarea.setSelectionRange(start, selectionEnd);
            document.execCommand("insertText", false, indented);
            textarea.setSelectionRange(start, start + indented.length);
          }}
          onPaste={onPaste}
          onScroll={highlighted ? undefined : (event) => {
            plainScrollRef.current = event.currentTarget.scrollTop;
            onScroll();
          }}
          onSelect={reportCaret}
          placeholder="Start with a heading, paste notes, or drop in a Mermaid sketch."
          ref={textareaRef}
          spellCheck={false}
          value={value}
          wrap={wordWrap ? "soft" : "off"}
        />
        {highlighted && (
          <div aria-hidden="true" className="source-backdrop">
            {lines.map((line, index) => (
              <SourceLine current={index === currentLine} hits={hitsByLine.get(index) ?? ""} key={index} state={states[index]} text={line} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const SourceLine = memo(function SourceLine({ text, state, hits, current }: { text: string; state: LineState; hits: string; current: boolean }) {
  const segments = tokenizeLine(text, state);
  const parsedHits = hits ? hits.split(";").map((hit) => {
    const [start, end, current] = hit.split(",").map(Number);
    return { start, end, current: current === 1 };
  }) : [];
  return (
    <div className={`ln${state === "text" ? "" : ` in-${state}`}${current ? " is-current" : ""}`}>
      {segments.length === 0 ? <br /> : withHits(segments, parsedHits).map((segment, index) => (
        segment.kind || segment.hit
          ? <span className={[segment.kind && `tk-${segment.kind}`, segment.hit && `source-hit is-${segment.hit}`].filter(Boolean).join(" ")} key={index}>{segment.text}</span>
          : segment.text
      ))}
    </div>
  );
});

/** Encoded as a string per line so unaffected lines keep their memoized output. */
function hitsPerLine(value: string, lines: readonly string[], query: string, activeMatch: number): Map<number, string> {
  const result = new Map<number, string>();
  const matches = findInText(value, query);
  let line = 0;
  let lineStart = 0;
  matches.forEach((match, index) => {
    while (line < lines.length - 1 && match.start > lineStart + lines[line].length) {
      lineStart += lines[line].length + 1;
      line += 1;
    }
    const encoded = `${match.start - lineStart},${match.end - lineStart},${index === activeMatch ? 1 : 0}`;
    result.set(line, result.has(line) ? `${result.get(line)};${encoded}` : encoded);
  });
  return result;
}
