import { X } from "lucide-react";
import { useRef } from "react";
import { formatShortcut } from "../lib/platform";
import { useDialogFocus } from "./useDialogFocus";

const groups: Array<{ title: string; rows: Array<[label: string, ...shortcuts: string[]]> }> = [
  {
    title: "File",
    rows: [
      ["New file", "Mod+N"], ["Open", "Mod+O"], ["Save", "Mod+S"], ["Save as", "Mod+Shift+S"],
      ["Reload from disk", "F5"], ["Print or export PDF", "Mod+P"], ["Close tab", "Mod+W"], ["Next tab", "Ctrl+Tab"],
      ["Previous tab", "Ctrl+Shift+Tab"]
    ]
  },
  {
    title: "View",
    rows: [
      ["Reader", "Mod+1"], ["Split", "Mod+2"], ["Source", "Mod+3"], ["Outline", "Mod+Shift+O"],
      ["Wrap source lines", "Alt+Z"], ["Zoom in", "Mod+Plus"], ["Zoom out", "Mod+Minus"], ["Actual size", "Mod+0"],
      ["Full screen", "F11"]
    ]
  },
  {
    title: "Find and navigate",
    rows: [
      ["Search document", "Mod+F"], ["Next match", "Enter", "F3"], ["Previous match", "Shift+Enter", "Shift+F3"],
      ["Clear search", "Esc"], ["Open the menu bar", "F10"], ["Preferences", "Mod+,"]
    ]
  }
];

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const onKeyDown = useDialogFocus(true, dialogRef, dialogRef, onClose);

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }} role="presentation">
      <div aria-labelledby="shortcuts-title" aria-modal="true" className="dialog shortcuts-dialog" onKeyDown={onKeyDown} ref={dialogRef} role="dialog" tabIndex={-1}>
        <header className="dialog-header">
          <h2 id="shortcuts-title">Keyboard Shortcuts</h2>
          <button aria-label="Close keyboard shortcuts" className="icon-button" onClick={onClose} title="Close" type="button"><X size={17} /></button>
        </header>
        <div className="shortcuts-grid">
          {groups.map((group) => (
            <section key={group.title}>
              <h3>{group.title}</h3>
              <dl>
                {group.rows.map(([label, ...shortcuts]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{shortcuts.map((shortcut) => <kbd key={shortcut}>{formatShortcut(shortcut)}</kbd>)}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
