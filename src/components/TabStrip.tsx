import { Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatShortcut } from "../lib/platform";
import type { MarkdownTab } from "../types";

const DRAG_THRESHOLD = 6;
const DETACH_DISTANCE = 56;

type TabStripProps = {
  tabs: MarkdownTab[];
  activeTabId: string;
  onSelect: (tabId: string) => void;
  onClose: (tab: MarkdownTab) => void;
  onNew: () => void;
  onMove: (tabId: string, toIndex: number) => void;
  onDetach: (tab: MarkdownTab) => void;
  onMenu: (tab: MarkdownTab, x: number, y: number) => void;
};

export function TabStrip(props: TabStripProps) {
  const { tabs, activeTabId, onSelect, onClose, onNew, onMenu } = props;
  const listRef = useRef<HTMLDivElement>(null);
  const latestRef = useRef(props);
  latestRef.current = props;
  const stopDragRef = useRef<(() => void) | null>(null);
  const [dragging, setDragging] = useState<{ tabId: string; detaching: boolean } | null>(null);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(".document-tab.active")?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [activeTabId, tabs.length]);

  useEffect(() => () => stopDragRef.current?.(), []);

  // Listens on the window because reordering moves the tab's own element, which
  // would drop pointer capture in the middle of the drag.
  function startDrag(tabId: string, startX: number, startY: number) {
    stopDragRef.current?.();
    let active = false;

    const onPointerMove = (event: PointerEvent) => {
      if (!active && Math.hypot(event.clientX - startX, event.clientY - startY) < DRAG_THRESHOLD) return;
      active = true;
      const detaching = Math.abs(event.clientY - startY) >= DETACH_DISTANCE;
      setDragging({ tabId, detaching });
      if (detaching) return;
      const elements = Array.from(listRef.current?.querySelectorAll<HTMLElement>(".document-tab") ?? []);
      const from = latestRef.current.tabs.findIndex((tab) => tab.id === tabId);
      // Swap only past a neighbour's midpoint, so tabs of different widths do not flicker.
      const to = elements.findIndex((element, index) => {
        const box = element.getBoundingClientRect();
        const middle = box.left + box.width / 2;
        return index < from ? event.clientX < middle : index > from && event.clientX > middle && event.clientX < box.right;
      });
      if (to >= 0 && to !== from) latestRef.current.onMove(tabId, to);
    };
    const onPointerUp = (event: PointerEvent) => {
      stop();
      const tab = latestRef.current.tabs.find((candidate) => candidate.id === tabId);
      if (active && tab && Math.abs(event.clientY - startY) >= DETACH_DISTANCE) latestRef.current.onDetach(tab);
    };
    const stop = () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", stop);
      stopDragRef.current = null;
      setDragging(null);
    };
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", stop);
    stopDragRef.current = stop;
  }

  return (
    <div className="tab-strip">
      <div
        aria-label="Open Markdown files"
        className="tab-list"
        onKeyDown={(event) => {
          const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
          if (!step || !(event.target instanceof HTMLElement) || event.target.getAttribute("role") !== "tab") return;
          event.preventDefault();
          const index = tabs.findIndex((tab) => tab.id === activeTabId);
          const next = tabs[(index + step + tabs.length) % tabs.length];
          onSelect(next.id);
          listRef.current?.querySelector<HTMLElement>(`[data-tab-id="${next.id}"] [role="tab"]`)?.focus();
        }}
        onWheel={(event) => {
          if (listRef.current && Math.abs(event.deltaY) > Math.abs(event.deltaX)) listRef.current.scrollLeft += event.deltaY;
        }}
        ref={listRef}
        role="tablist"
      >
        {tabs.map((tab) => {
          const active = tab.id === activeTabId;
          const state = dragging?.tabId === tab.id ? (dragging.detaching ? " is-detaching" : " is-dragging") : "";
          return (
            <div
              className={`document-tab${active ? " active" : ""}${state}`}
              data-tab-id={tab.id}
              key={tab.id}
              onAuxClick={(event) => {
                if (event.button !== 1) return;
                event.preventDefault();
                onClose(tab);
              }}
              onContextMenu={(event) => {
                event.preventDefault();
                onMenu(tab, event.clientX, event.clientY);
              }}
              onMouseDown={(event) => { if (event.button === 1) event.preventDefault(); }}
              role="presentation"
            >
              <button
                aria-label={`${tab.name}${tab.dirty ? " unsaved" : ""}`}
                aria-selected={active}
                onClick={() => onSelect(tab.id)}
                onPointerDown={(event) => { if (event.button === 0) startDrag(tab.id, event.clientX, event.clientY); }}
                role="tab"
                tabIndex={active ? 0 : -1}
                title={tab.path ?? tab.name}
                type="button"
              >
                <span>{tab.name}</span>
              </button>
              <button
                aria-label={`Close ${tab.name}`}
                className={`tab-close${tab.dirty ? " is-dirty" : ""}`}
                onClick={() => onClose(tab)}
                tabIndex={active ? 0 : -1}
                title={`${tab.dirty ? "Unsaved changes. " : ""}Close (${formatShortcut("Mod+W")})`}
                type="button"
              >
                {tab.dirty ? <span aria-hidden="true" className="dirty-dot" /> : null}
                <X aria-hidden="true" size={13} />
              </button>
            </div>
          );
        })}
      </div>
      <button aria-label="New tab" className="tab-new" onClick={onNew} title={`New Markdown File (${formatShortcut("Mod+N")})`} type="button">
        <Plus size={15} />
      </button>
    </div>
  );
}
