import { minimizeWindow, requestWindowClose, toggleMaximizeWindow } from "../../lib/windowControls";

function runWindowCommand(command: () => Promise<void>) {
  void command().catch(() => undefined);
}

export function WindowControls({ maximized }: { maximized: boolean }) {
  const resizeLabel = maximized ? "Restore Window" : "Maximize Window";
  return (
    <div className="window-controls" role="group" aria-label="Window controls">
      <button className="window-control-button" type="button" title="Minimize" aria-label="Minimize Window" onClick={() => runWindowCommand(minimizeWindow)}>
        <svg aria-hidden="true" viewBox="0 0 10 10"><path d="M0 5.5h10" /></svg>
      </button>
      <button className="window-control-button" type="button" title={maximized ? "Restore" : "Maximize"} aria-label={resizeLabel} onClick={() => runWindowCommand(toggleMaximizeWindow)}>
        {maximized
          ? <svg aria-hidden="true" viewBox="0 0 10 10"><path d="M.5 2.5h7v7h-7zM2.5 2.5v-2h7v7h-2" /></svg>
          : <svg aria-hidden="true" viewBox="0 0 10 10"><path d="M.5.5h9v9h-9z" /></svg>}
      </button>
      <button className="window-control-button close" type="button" title="Close" aria-label="Close Window" onClick={() => runWindowCommand(requestWindowClose)}>
        <svg aria-hidden="true" viewBox="0 0 10 10"><path d="m.5.5 9 9m0-9-9 9" /></svg>
      </button>
    </div>
  );
}
