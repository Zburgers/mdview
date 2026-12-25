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
  dirty: boolean;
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
      /** Downloads, installs, and restarts. Call only after unsaved work is safe. */
      install: () => Promise<void>;
    };
