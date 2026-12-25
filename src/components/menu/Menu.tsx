import { Check, ChevronRight } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { formatShortcut } from "../../lib/platform";

export type MenuItem =
  | { type: "separator" }
  | {
      type: "item";
      label: string;
      shortcut?: string;
      disabled?: boolean;
      /** Present on toggles and choices; absent on plain commands. */
      checked?: boolean;
      radio?: boolean;
      swatch?: string;
      hint?: string;
      onSelect: () => void;
    }
  | { type: "submenu"; label: string; disabled?: boolean; items: MenuItem[] };

type MenuListProps = {
  items: MenuItem[];
  label: string;
  /** Closes the whole menu, after a command or when dismissed. */
  onClose: () => void;
  /** Left or Right pressed where this list has nothing to open or leave. */
  onMoveSideways?: (direction: 1 | -1) => void;
  /** Focus the first command immediately, for menus opened from the keyboard. */
  focusFirst?: boolean;
  nested?: boolean;
};

export function MenuList({ items, label, onClose, onMoveSideways, focusFirst = false, nested = false }: MenuListProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const [openSubmenu, setOpenSubmenu] = useState<{ index: number; focusFirst: boolean } | null>(null);
  const [shift, setShift] = useState({ x: 0, y: 0, flip: false });
  const hasMarks = items.some((item) => item.type === "item" && (item.checked !== undefined || item.swatch));

  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const box = list.getBoundingClientRect();
    const overflowX = box.right - window.innerWidth + 8;
    const overflowY = box.bottom - window.innerHeight + 8;
    setShift({
      x: !nested && overflowX > 0 ? -overflowX : 0,
      y: overflowY > 0 ? -Math.min(overflowY, box.top - 8) : 0,
      flip: nested && overflowX > 0
    });
    if (focusFirst) commands(list)[0]?.focus();
    else if (!nested) list.focus();
    // Placement is measured once, when the menu opens.
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const list = listRef.current;
    if (!list || !(event.target instanceof HTMLElement) || event.target.closest("[role=menu]") !== list) return;
    const entries = commands(list);
    const position = entries.indexOf(event.target);
    const focusAt = (index: number) => entries[(index + entries.length) % entries.length]?.focus();

    switch (event.key) {
      case "ArrowDown": focusAt(position + 1); break;
      case "ArrowUp": focusAt(position < 0 ? entries.length - 1 : position - 1); break;
      case "Home": focusAt(0); break;
      case "End": focusAt(entries.length - 1); break;
      case "ArrowRight": {
        const index = Number(event.target.dataset.index);
        if (items[index]?.type === "submenu") setOpenSubmenu({ index, focusFirst: true });
        else onMoveSideways?.(1);
        break;
      }
      case "ArrowLeft": onMoveSideways?.(-1); break;
      case "Escape":
      case "Tab": onClose(); break;
      default: {
        if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey || event.key === " ") return;
        const letter = event.key.toLowerCase();
        const ordered = [...entries.slice(position + 1), ...entries.slice(0, position + 1)];
        ordered.find((entry) => entry.dataset.label?.toLowerCase().startsWith(letter))?.focus();
      }
    }
    event.preventDefault();
    event.stopPropagation();
  }

  return (
    <div
      aria-label={label}
      className={`menu${hasMarks ? " has-marks" : ""}${nested ? " is-nested" : ""}${shift.flip ? " is-flipped" : ""}`}
      onKeyDown={onKeyDown}
      ref={listRef}
      role="menu"
      style={shift.x || shift.y ? { translate: `${shift.x}px ${shift.y}px` } : undefined}
      tabIndex={-1}
    >
      {items.map((item, index) => {
        if (item.type === "separator") return <div className="menu-separator" key={`separator-${index}`} role="separator" />;
        if (item.type === "submenu") {
          const open = openSubmenu?.index === index;
          return (
            <div
              className="menu-branch"
              key={item.label}
              onMouseEnter={() => { if (!item.disabled) setOpenSubmenu({ index, focusFirst: false }); }}
              onMouseLeave={() => setOpenSubmenu(null)}
            >
              <button
                aria-disabled={item.disabled || undefined}
                aria-expanded={open}
                aria-haspopup="menu"
                className="menu-item"
                data-index={index}
                data-label={item.label}
                onClick={() => { if (!item.disabled) setOpenSubmenu({ index, focusFirst: false }); }}
                onMouseEnter={(event) => { if (!item.disabled) event.currentTarget.focus(); }}
                role="menuitem"
                tabIndex={-1}
                type="button"
              >
                <span className="menu-mark" />
                <span className="menu-label">{item.label}</span>
                <ChevronRight aria-hidden="true" className="menu-chevron" size={14} />
              </button>
              {open && (
                <MenuList
                  focusFirst={openSubmenu.focusFirst}
                  items={item.items}
                  label={item.label}
                  nested
                  onClose={onClose}
                  onMoveSideways={(direction) => {
                    if (direction > 0) return onMoveSideways?.(1);
                    setOpenSubmenu(null);
                    listRef.current?.querySelector<HTMLElement>(`:scope > .menu-branch > [data-index="${index}"]`)?.focus();
                  }}
                />
              )}
            </div>
          );
        }
        const role = item.checked === undefined ? "menuitem" : item.radio ? "menuitemradio" : "menuitemcheckbox";
        return (
          <button
            aria-checked={item.checked}
            aria-disabled={item.disabled || undefined}
            aria-keyshortcuts={item.shortcut}
            className="menu-item"
            data-index={index}
            data-label={item.label}
            key={`${item.label}-${index}`}
            onClick={() => {
              if (item.disabled) return;
              onClose();
              item.onSelect();
            }}
            onMouseEnter={(event) => {
              setOpenSubmenu(null);
              if (!item.disabled) event.currentTarget.focus();
            }}
            role={role}
            tabIndex={-1}
            title={item.hint}
            type="button"
          >
            <span className="menu-mark">{item.checked ? <Check aria-hidden="true" size={14} /> : null}</span>
            {item.swatch ? <span aria-hidden="true" className="theme-chip" data-theme={item.swatch} /> : null}
            <span className="menu-label">{item.label}</span>
            {item.shortcut ? <span className="menu-shortcut">{formatShortcut(item.shortcut)}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

function commands(list: HTMLElement): HTMLElement[] {
  return Array.from(list.querySelectorAll<HTMLElement>(
    ':scope > .menu-item:not([aria-disabled="true"]), :scope > .menu-branch > .menu-item:not([aria-disabled="true"])'
  ));
}

type MenuButtonProps = {
  label: string;
  title: string;
  className: string;
  items: MenuItem[];
  align?: "start" | "end";
  children: ReactNode;
};

/** A button that opens one menu below itself. */
export function MenuButton({ label, title, className, items, align = "start", children }: MenuButtonProps) {
  const [open, setOpen] = useState<false | "pointer" | "keyboard">(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  useDismiss(Boolean(open), wrapRef, () => setOpen(false));

  return (
    <div className={`menu-anchor align-${align}`} ref={wrapRef}>
      <button
        aria-expanded={Boolean(open)}
        aria-haspopup="menu"
        aria-label={label}
        className={className}
        onClick={(event) => setOpen(open ? false : event.detail === 0 ? "keyboard" : "pointer")}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown") return;
          event.preventDefault();
          setOpen("keyboard");
        }}
        ref={buttonRef}
        title={title}
        type="button"
      >
        {children}
      </button>
      {open && (
        <MenuList
          focusFirst={open === "keyboard"}
          items={items}
          label={label}
          onClose={() => {
            setOpen(false);
            buttonRef.current?.focus();
          }}
        />
      )}
    </div>
  );
}

type ContextMenuProps = { x: number; y: number; label: string; items: MenuItem[]; onClose: () => void };

export function ContextMenu({ x, y, label, items, onClose }: ContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const restoreRef = useRef(document.activeElement);
  useDismiss(true, ref, onClose);
  return (
    <div className="context-menu" ref={ref} style={{ left: x, top: y }} onContextMenu={(event) => event.preventDefault()}>
      <MenuList
        items={items}
        label={label}
        onClose={() => {
          if (restoreRef.current instanceof HTMLElement) restoreRef.current.focus({ preventScroll: true });
          onClose();
        }}
      />
    </div>
  );
}

export function useDismiss(active: boolean, ref: React.RefObject<HTMLElement | null>, onDismiss: () => void) {
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;
  useEffect(() => {
    if (!active) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!(event.target instanceof Node) || !ref.current?.contains(event.target)) dismissRef.current();
    };
    const onBlur = () => dismissRef.current();
    document.addEventListener("mousedown", onPointerDown, true);
    window.addEventListener("blur", onBlur);
    window.addEventListener("resize", onBlur);
    return () => {
      document.removeEventListener("mousedown", onPointerDown, true);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("resize", onBlur);
    };
  }, [active, ref]);
}
