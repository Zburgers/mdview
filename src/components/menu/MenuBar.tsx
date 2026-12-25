import { useEffect, useRef, useState } from "react";
import { MenuList, useDismiss, type MenuItem } from "./Menu";

export type MenuDefinition = { label: string; items: MenuItem[] };

type OpenMenu = { index: number; focusFirst: boolean };

export function MenuBar({ menus }: { menus: MenuDefinition[] }) {
  const [open, setOpen] = useState<OpenMenu | null>(null);
  const barRef = useRef<HTMLElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);
  useDismiss(open !== null, barRef, () => setOpen(null));

  function openAt(index: number, focusFirst: boolean) {
    if (!open && document.activeElement instanceof HTMLElement && !barRef.current?.contains(document.activeElement)) {
      restoreRef.current = document.activeElement;
    }
    setOpen({ index: (index + menus.length) % menus.length, focusFirst });
  }

  // Return focus before the command runs, so Undo and Copy act on the document.
  function close() {
    setOpen(null);
    if (restoreRef.current?.isConnected) restoreRef.current.focus({ preventScroll: true });
    else (document.activeElement as HTMLElement | null)?.blur?.();
    restoreRef.current = null;
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "F10" || event.ctrlKey || event.altKey || event.shiftKey || event.metaKey) return;
      event.preventDefault();
      if (open) close();
      else openAt(0, true);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  return (
    <nav aria-label="Application menu" className="menu-bar" ref={barRef} role="menubar">
      {menus.map((menu, index) => (
        <div className="menu-bar-entry" key={menu.label}>
          <button
            aria-expanded={open?.index === index}
            aria-haspopup="menu"
            className="menu-bar-button"
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") openAt(index, true);
              else if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
                const direction = event.key === "ArrowRight" ? 1 : -1;
                const buttons = barRef.current?.querySelectorAll<HTMLElement>(".menu-bar-button");
                buttons?.[(index + direction + menus.length) % menus.length]?.focus();
              } else return;
              event.preventDefault();
            }}
            onMouseDown={(event) => {
              // Keep the caret and selection in the document while a menu is used.
              event.preventDefault();
              if (event.button !== 0) return;
              if (open?.index === index) close();
              else openAt(index, false);
            }}
            onClick={(event) => { if (event.detail === 0) openAt(index, true); }}
            onMouseEnter={() => { if (open && open.index !== index) openAt(index, false); }}
            role="menuitem"
            type="button"
          >
            {menu.label}
          </button>
          {open?.index === index && (
            <MenuList
              focusFirst={open.focusFirst}
              items={menu.items}
              key={menu.label}
              label={menu.label}
              onClose={close}
              onMoveSideways={(direction) => openAt(index + direction, true)}
            />
          )}
        </div>
      ))}
    </nav>
  );
}
