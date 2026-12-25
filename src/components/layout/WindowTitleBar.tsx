import { AppMark } from "../AppMark";
import { MenuBar, type MenuDefinition } from "../menu/MenuBar";
import { WindowControls } from "../window/WindowControls";
import { WindowDragRegion } from "../window/WindowDragRegion";
import { WindowResizeHandles } from "../window/WindowResizeHandles";

type WindowTitleBarProps = {
  fileName: string;
  folder: string | null;
  dirty: boolean;
  maximized: boolean;
  /** The Linux frame has native resize borders outside the content. */
  resizeHandles: boolean;
  menus: MenuDefinition[];
};

export function WindowTitleBar({ fileName, folder, dirty, maximized, resizeHandles, menus }: WindowTitleBarProps) {
  const displayName = `${fileName}${dirty ? " *" : ""}`;

  return (
    <header className="window-titlebar">
      {resizeHandles && !maximized ? <WindowResizeHandles /> : null}
      <AppMark />
      <MenuBar menus={menus} />
      <WindowDragRegion>
        <div className="window-file-title" data-testid="window-file-title">
          <span className="window-file-name">{displayName}</span>
          {folder ? <span className="window-file-folder">{folder}</span> : null}
        </div>
      </WindowDragRegion>
      <WindowControls maximized={maximized} />
    </header>
  );
}
