import { Link2, Minus, Plus, WrapText } from "lucide-react";
import { useMemo } from "react";
import { documentStats } from "../lib/documents";
import { formatShortcut } from "../lib/platform";
import type { MarkdownTab, ViewMode } from "../types";
import type { CaretPosition } from "./SourceEditor";

type StatusBarProps = {
  tab: MarkdownTab;
  mode: ViewMode;
  caret: CaretPosition;
  wordWrap: boolean;
  syncScroll: boolean;
  zoom: number;
  saving: boolean;
  onToggleWrap: () => void;
  onToggleSync: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
};

export function StatusBar({ tab, mode, caret, wordWrap, syncScroll, zoom, saving, onToggleWrap, onToggleSync, onZoomIn, onZoomOut, onZoomReset }: StatusBarProps) {
  const stats = useMemo(() => documentStats(tab.markdown), [tab.markdown]);
  const state = saving ? "Saving" : !tab.path ? "Not saved yet" : tab.dirty ? "Edited" : "Up to date";
  const words = stats.words.toLocaleString("en-US");

  return (
    <footer aria-label="Document status" className="app-statusbar">
      <span className={`status-state${tab.dirty || !tab.path ? " is-dirty" : ""}`}>{state}</span>
      <span>{words} {stats.words === 1 ? "word" : "words"}</span>
      {stats.minutes > 0 ? <span className="status-optional">{stats.minutes} min read</span> : null}
      <span className="spacer" />
      {mode !== "reader" ? (
        <>
          <span className="status-caret">Ln {caret.line}, Col {caret.column}</span>
          <span className="status-toggles">
            {mode === "split" ? (
              <button aria-pressed={syncScroll} onClick={onToggleSync} title="Sync source and reader scrolling" type="button">
                <Link2 aria-hidden="true" size={14} />
                Sync
              </button>
            ) : null}
            <button aria-pressed={wordWrap} onClick={onToggleWrap} title={`Wrap long source lines (${formatShortcut("Alt+Z")})`} type="button">
              <WrapText aria-hidden="true" size={14} />
              Wrap
            </button>
          </span>
        </>
      ) : null}
      <span className="status-optional" title="Line endings used when saving">{tab.lineEnding === "\r\n" ? "CRLF" : "LF"}</span>
      <div aria-label="Document zoom" className="status-zoom" role="group">
        <button aria-label="Zoom out" onClick={onZoomOut} title={`Zoom out (${formatShortcut("Mod+Minus")})`} type="button"><Minus size={13} /></button>
        <button aria-label={`Zoom ${zoom}%. Reset to actual size`} className="zoom-value" onClick={onZoomReset} title={`Actual size (${formatShortcut("Mod+0")})`} type="button">{zoom}%</button>
        <button aria-label="Zoom in" onClick={onZoomIn} title={`Zoom in (${formatShortcut("Mod+Plus")})`} type="button"><Plus size={13} /></button>
      </div>
    </footer>
  );
}
