import { FilePlus, FileText, FolderOpen } from "lucide-react";
import { AppMark } from "./AppMark";
import { formatShortcut } from "../lib/platform";
import { folderLabel } from "../lib/paths";

type HomeScreenProps = {
  recentFiles: string[];
  version: string;
  onOpen: () => void;
  onNew: () => void;
  onOpenRecent: (path: string) => void;
  onRemoveRecent: (path: string, x: number, y: number) => void;
  onClearRecent: () => void;
};

export function HomeScreen({ recentFiles, version, onOpen, onNew, onOpenRecent, onRemoveRecent, onClearRecent }: HomeScreenProps) {
  return (
    <div className="preview-scroll home-scroll">
      <div className="home">
        <section className="home-intro">
          <AppMark large />
          <h1>mdview</h1>
          <p>Open a Markdown file or drag one into the window.</p>
          <div className="home-actions">
            <button className="button is-accent" onClick={onOpen} type="button">
              <FolderOpen aria-hidden="true" size={16} />
              Open Markdown
              <kbd>{formatShortcut("Mod+O")}</kbd>
            </button>
            <button className="button" onClick={onNew} type="button">
              <FilePlus aria-hidden="true" size={16} />
              Create Draft
              <kbd>{formatShortcut("Mod+N")}</kbd>
            </button>
          </div>
          <p className="home-version">{version}</p>
        </section>

        <section aria-labelledby="recent-heading" className="recent-files">
          <div className="recent-header">
            <h2 id="recent-heading">Recent Files</h2>
            {recentFiles.length > 0 ? (
              <button className="button is-quiet" onClick={onClearRecent} title="Clear recent files" type="button">Clear</button>
            ) : null}
          </div>
          {recentFiles.length === 0 ? (
            <p className="recent-empty">Files you open will be listed here.</p>
          ) : (
            <ul className="recent-list">
              {recentFiles.map((file) => (
                <li key={file}>
                  <button
                    onClick={() => onOpenRecent(file)}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      onRemoveRecent(file, event.clientX, event.clientY);
                    }}
                    title={file}
                    type="button"
                  >
                    <FileText aria-hidden="true" size={17} />
                    <span className="recent-name">{file.split(/[\\/]/).pop()}</span>
                    <span className="recent-folder">{folderLabel(file)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
