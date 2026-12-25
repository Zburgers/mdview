export type ThemePreference = "system" | "light" | "dark" | "paper" | "midnight" | "sage" | "nordic" | "velvet" | "crimson";

export type ViewMode = "reader" | "split" | "source";

export type PageWidth = "narrow" | "standard" | "wide" | "full";

export type InterfaceSize = "compact" | "default" | "large";

export type LineEnding = "\n" | "\r\n";

export type MarkdownDocument = {
  isOpen: boolean;
  path: string | null;
  name: string;
  /** Always uses "\n"; the original line ending is restored on save. */
  markdown: string;
  /** Contents last read from or written to disk. */
  savedMarkdown: string;
  lineEnding: LineEnding;
  hasBom: boolean;
  /** Disk modification time that `savedMarkdown` corresponds to. */
  modifiedMs: number | null;
  warning: string | null;
  /** The file was not valid UTF-8, so `markdown` has replacement characters in it. */
  lossy: boolean;
  dirty: boolean;
  /** Changes whenever text is replaced by anything but typing, which resets the editor's undo history. */
  revision: number;
};

export type MarkdownTab = MarkdownDocument & {
  id: string;
};

export type AppSettings = {
  theme: ThemePreference;
  viewMode: ViewMode;
  recentFiles: string[];
  syncScroll: boolean;
  trustedHtml: boolean;
  allowRemoteImages: boolean;
  wordWrap: boolean;
  codeWrap: boolean;
  pageWidth: PageWidth;
  documentZoom: number;
  interfaceSize: InterfaceSize;
  outlineOpen: boolean;
};

export type ReadFileResponse = {
  path: string;
  contents: string;
  lossy: boolean;
  modifiedMs?: number | null;
};

export type UpdateCheckResult =
  | {
      status: "current";
      currentVersion?: string;
    }
  | {
      status: "available";
      version: string;
      /** Each step runs once; calling it again continues. Installing or restarting ends the app, so check for unsaved work first. */
      download: () => Promise<void>;
      install: () => Promise<void>;
      restart: () => Promise<void>;
    };
