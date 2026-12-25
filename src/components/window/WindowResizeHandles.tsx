import { startWindowResize, type ResizeDirection } from "../../lib/windowControls";

const handles: Array<{ direction: ResizeDirection; className: string }> = [
  { direction: "North", className: "resize-handle north" },
  { direction: "South", className: "resize-handle south" },
  { direction: "East", className: "resize-handle east" },
  { direction: "West", className: "resize-handle west" },
  { direction: "NorthEast", className: "resize-handle north-east" },
  { direction: "NorthWest", className: "resize-handle north-west" },
  { direction: "SouthEast", className: "resize-handle south-east" },
  { direction: "SouthWest", className: "resize-handle south-west" }
];

export function WindowResizeHandles() {
  return (
    <div className="window-resize-handles" aria-hidden="true">
      {handles.map(({ direction, className }) => (
        <div
          className={className}
          data-resize-direction={direction}
          key={direction}
          role="presentation"
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            event.preventDefault();
            event.stopPropagation();
            void startWindowResize(direction).catch(() => undefined);
          }}
        />
      ))}
    </div>
  );
}
