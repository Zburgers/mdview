import { useRef, type ReactNode } from "react";
import { startWindowDrag, toggleMaximizeWindow } from "../../lib/windowControls";

const DRAG_THRESHOLD = 4;

/**
 * Hands the pointer to the window manager only after it actually moves. Starting
 * on press would swallow the release, so a double click could never maximize.
 */
export function WindowDragRegion({ children }: { children?: ReactNode }) {
  const pressRef = useRef<{ x: number; y: number } | null>(null);

  return (
    <div
      className="window-drag-region"
      data-testid="window-drag-region"
      onPointerDown={(event) => {
        pressRef.current = event.button === 0 ? { x: event.clientX, y: event.clientY } : null;
      }}
      onPointerMove={(event) => {
        const press = pressRef.current;
        if (!press) return;
        if ((event.buttons & 1) === 0) {
          pressRef.current = null;
          return;
        }
        if (Math.hypot(event.clientX - press.x, event.clientY - press.y) < DRAG_THRESHOLD) return;
        pressRef.current = null;
        void startWindowDrag().catch(() => undefined);
      }}
      onPointerUp={() => { pressRef.current = null; }}
      onDoubleClick={(event) => {
        event.preventDefault();
        void toggleMaximizeWindow().catch(() => undefined);
      }}
    >
      {children}
    </div>
  );
}
