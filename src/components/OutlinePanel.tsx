import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { HeadingEntry } from "../rendering/types";

type OutlinePanelProps = {
  headings: readonly HeadingEntry[];
  activeHeadingId?: string | null;
  overlay?: boolean;
  onClose: () => void;
  onNavigate: (headingId: string) => void;
};

export function OutlinePanel({ headings, activeHeadingId, overlay = false, onClose, onNavigate }: OutlinePanelProps) {
  const listRef = useRef<HTMLOListElement>(null);
  // A document that starts at H2 should not begin with an empty indent.
  const topLevel = headings.reduce((lowest, heading) => Math.min(lowest, heading.level), 6);

  useEffect(() => {
    if (!overlay) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [overlay, onClose]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(".is-active")?.scrollIntoView?.({ block: "nearest" });
  }, [activeHeadingId]);

  return (
    <aside
      aria-label="Document outline"
      className={`outline-panel${overlay ? " is-overlay" : ""}`}
      id="document-outline"
    >
      <div className="panel-heading">
        <h2>Outline</h2>
        <button aria-label="Close outline" className="icon-button is-small" onClick={onClose} title="Close outline" type="button">
          <X size={14} />
        </button>
      </div>
      {headings.length === 0 ? (
        <p className="outline-empty">No headings in this document.</p>
      ) : (
        <nav aria-label="Headings">
          <ol className="outline-list" ref={listRef}>
            {headings.map((heading) => (
              <li key={`${heading.id}-${heading.ordinal}`}>
                <button
                  aria-current={activeHeadingId === heading.id ? "location" : undefined}
                  className={`outline-item${activeHeadingId === heading.id ? " is-active" : ""}`}
                  data-depth={heading.level - topLevel}
                  onClick={() => {
                    onNavigate(heading.id);
                    if (overlay) onClose();
                  }}
                  style={{ paddingInlineStart: `${(heading.level - topLevel) * 0.875 + 0.75}rem` }}
                  title={heading.text}
                  type="button"
                >
                  {heading.text}
                </button>
              </li>
            ))}
          </ol>
        </nav>
      )}
    </aside>
  );
}
