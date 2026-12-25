import { getAllWindows, getCurrentWindow } from "@tauri-apps/api/window";

export type ResizeDirection =
  | "East" | "North" | "NorthEast" | "NorthWest"
  | "South" | "SouthEast" | "SouthWest" | "West";

export type WindowFrame = { maximized: boolean; fullscreen: boolean };

export async function minimizeWindow() {
  await getCurrentWindow().minimize();
}

export async function toggleMaximizeWindow() {
  await getCurrentWindow().toggleMaximize();
}

export async function toggleFullscreenWindow() {
  const appWindow = getCurrentWindow();
  await appWindow.setFullscreen(!(await appWindow.isFullscreen()));
}

export async function startWindowDrag() {
  await getCurrentWindow().startDragging();
}

export async function startWindowResize(direction: ResizeDirection) {
  await getCurrentWindow().startResizeDragging(direction);
}

export async function requestWindowClose() {
  await getCurrentWindow().close();
}

export async function hasOtherWindows(): Promise<boolean> {
  return (await getAllWindows()).length > 1;
}

export async function setWindowTitle(title: string) {
  await getCurrentWindow().setTitle(title);
}

/** Reports the frame state now and after every resize, which is when it can change. */
export function watchWindowFrame(onChange: (frame: WindowFrame) => void): () => void {
  const appWindow = getCurrentWindow();
  let stopped = false;
  let unlisten: (() => void) | undefined;

  const read = async () => {
    try {
      const [maximized, fullscreen] = await Promise.all([appWindow.isMaximized(), appWindow.isFullscreen()]);
      if (!stopped) onChange({ maximized, fullscreen });
    } catch {
      // The window is closing; there is no frame left to describe.
    }
  };

  void read();
  void appWindow.onResized(() => void read()).then((stop) => {
    if (stopped) stop();
    else unlisten = stop;
  }).catch(() => undefined);
  return () => {
    stopped = true;
    unlisten?.();
  };
}
