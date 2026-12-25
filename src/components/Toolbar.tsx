import {
  ArrowDown, ArrowUp, ChevronDown, CodeXml, Columns2, FilePlus, FileText, FolderOpen,
  PanelLeft, Printer, Save, Search, Settings, X
} from "lucide-react";
import type { ReactNode, RefObject } from "react";
import { formatShortcut } from "../lib/platform";
import { themeLabel } from "../lib/themes";
import type { ThemePreference, ViewMode } from "../types";
import { MenuButton, type MenuItem } from "./menu/Menu";

type ToolbarProps = {
  hasDocument: boolean;
  mode: ViewMode;
  theme: ThemePreference;
  themeItems: MenuItem[];
  query: string;
  matchCount: number;
  activeMatch: number;
  outlineOpen: boolean;
  onNewFile: () => void;
  onOpen: () => void;
  onSave: () => void;
  onSaveAs: () => void;
  onPrint: () => void;
  onOpenSettings: () => void;
  onModeChange: (mode: ViewMode) => void;
  onQueryChange: (query: string) => void;
  onStepMatch: (direction: 1 | -1) => void;
  onToggleOutline: () => void;
  searchInputRef?: RefObject<HTMLInputElement | null>;
};

const modes: Array<{ value: ViewMode; label: string; shortcut: string; icon: typeof FileText }> = [
  { value: "reader", label: "Reader", shortcut: "Mod+1", icon: FileText },
  { value: "split", label: "Split", shortcut: "Mod+2", icon: Columns2 },
  { value: "source", label: "Source", shortcut: "Mod+3", icon: CodeXml }
];

export function Toolbar(props: ToolbarProps) {
  const { hasDocument, query, matchCount, activeMatch } = props;
  const searching = query.trim().length > 0;

  return (
    <header className="toolbar">
      <div className="toolbar-group toolbar-start">
        <ToolButton label="Toggle document outline" shortcut="Mod+Shift+O" pressed={hasDocument && props.outlineOpen} disabled={!hasDocument} onClick={props.onToggleOutline}>
          <PanelLeft size={18} />
        </ToolButton>
        <span className="toolbar-divider" />
        <ToolButton label="New Markdown File" shortcut="Mod+N" onClick={props.onNewFile}><FilePlus size={18} /></ToolButton>
        <ToolButton label="Open Markdown File" shortcut="Mod+O" onClick={props.onOpen}><FolderOpen size={18} /></ToolButton>
        <ToolButton label="Save" shortcut="Mod+S" disabled={!hasDocument} onClick={props.onSave}><Save size={18} /></ToolButton>
        <ToolButton label="Save As" shortcut="Mod+Shift+S" disabled={!hasDocument} onClick={props.onSaveAs}><SaveAsIcon /></ToolButton>
        <ToolButton label="Print or Export PDF" shortcut="Mod+P" disabled={!hasDocument} onClick={props.onPrint}><Printer size={18} /></ToolButton>
      </div>

      <div className="toolbar-group toolbar-center">
        <div className="mode-control" role="group" aria-label="View mode">
          {modes.map(({ value, label, shortcut, icon: Icon }) => (
            <button
              aria-label={label}
              aria-pressed={props.mode === value}
              disabled={!hasDocument}
              key={value}
              onClick={() => props.onModeChange(value)}
              title={`${label} view (${formatShortcut(shortcut)})`}
              type="button"
            >
              <Icon aria-hidden="true" size={15} />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="toolbar-group toolbar-end">
        <div className={`search-box${searching ? " is-active" : ""}`} role="search">
          <Search aria-hidden="true" size={15} />
          <input
            aria-label="Search document"
            disabled={!hasDocument}
            onChange={(event) => props.onQueryChange(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                props.onStepMatch(event.shiftKey ? -1 : 1);
              } else if (event.key === "Escape") {
                event.preventDefault();
                props.onQueryChange("");
                event.currentTarget.blur();
              }
            }}
            placeholder="Search document"
            ref={props.searchInputRef}
            spellCheck={false}
            title={`Search document (${formatShortcut("Mod+F")})`}
            value={query}
          />
          {searching ? (
            <>
              <span aria-live="polite" className={`search-count${matchCount === 0 ? " is-empty" : ""}`}>
                {matchCount === 0 ? "None" : `${activeMatch + 1}/${matchCount}`}
              </span>
              <button aria-label="Previous match" disabled={matchCount === 0} onClick={() => props.onStepMatch(-1)} title="Previous match (Shift+Enter)" type="button"><ArrowUp size={14} /></button>
              <button aria-label="Next match" disabled={matchCount === 0} onClick={() => props.onStepMatch(1)} title="Next match (Enter)" type="button"><ArrowDown size={14} /></button>
              <button aria-label="Clear search" onClick={() => props.onQueryChange("")} title="Clear search (Esc)" type="button"><X size={14} /></button>
            </>
          ) : null}
        </div>
        <span className="toolbar-divider" />
        <MenuButton align="end" className="theme-button" items={props.themeItems} label="Select Theme" title={`Theme: ${themeLabel(props.theme)}`}>
          <span aria-hidden="true" className="theme-chip" data-theme={props.theme} />
          <ChevronDown aria-hidden="true" size={13} />
        </MenuButton>
        <ToolButton label="Preferences" shortcut="Mod+," onClick={props.onOpenSettings}><Settings size={18} /></ToolButton>
      </div>
    </header>
  );
}

type ToolButtonProps = {
  label: string;
  shortcut?: string;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
};

function ToolButton({ label, shortcut, pressed, disabled, onClick, children }: ToolButtonProps) {
  return (
    <button
      aria-label={label}
      aria-pressed={pressed}
      className="icon-button"
      disabled={disabled}
      onClick={onClick}
      title={shortcut ? `${label} (${formatShortcut(shortcut)})` : label}
      type="button"
    >
      {children}
    </button>
  );
}

/** Lucide has no "save as"; its stacked disks mean "save all" in other apps. */
function SaveAsIcon() {
  return (
    <svg aria-hidden="true" fill="none" height="18" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24" width="18">
      <path d="M10 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h10.2a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V10" />
      <path d="M7 3v4a1 1 0 0 0 1 1h7" />
      <path d="M7 21v-7a1 1 0 0 1 1-1h4" />
      <path d="M20.4 13.6a1.9 1.9 0 0 1 2 2L17 21l-3 1 1-3Z" />
    </svg>
  );
}
