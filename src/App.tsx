import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ConfirmDialog, OverwriteDialog, type OverwriteReason } from "./components/ConfirmDialog";
import { HomeScreen } from "./components/HomeScreen";
import { WindowTitleBar } from "./components/layout/WindowTitleBar";
import { ContextMenu, type MenuItem } from "./components/menu/Menu";
import type { MenuDefinition } from "./components/menu/MenuBar";
import { OutlinePanel } from "./components/OutlinePanel";
import { PreferencesDialog, type PreferencesSection, type UpdateState } from "./components/PreferencesDialog";
import { Preview, type PreviewMenuRequest } from "./components/Preview";
import { ShortcutsDialog } from "./components/ShortcutsDialog";
import { SourceEditor, type CaretPosition, type SourceEditorHandle } from "./components/SourceEditor";
import { StatusBar } from "./components/StatusBar";
import { TabStrip } from "./components/TabStrip";
import { Toast, type Notice } from "./components/Toast";
import { Toolbar } from "./components/Toolbar";
import { classifyAttachment, markdownForAttachment, relativePosix, sanitizeAttachmentName } from "./lib/attachments";
import { copyText } from "./lib/clipboard";
import { defaultSettings, normalizeSettings, stepZoom } from "./lib/defaults";
import { createEmptyTab, editTab, fileContents, isBlankStartTab, replaceDocument, replaceText, tabFromFile } from "./lib/documents";
import { errorMessage } from "./lib/errors";
import { findInText } from "./lib/highlight";
import { getMarkdownFileName, isMarkdownLikePath } from "./lib/markdown";
import { scrollToLine, topLine } from "./lib/paneLines";
import { folderLabel, normalizeFilePath } from "./lib/paths";
import { detectPlatform } from "./lib/platform";
import {
  checkForUpdates,
  copyAttachment,
  fileModifiedMs,
  getNativeAppVersion,
  loadSettings,
  openMarkdownDialog,
  openMarkdownWindow,
  pathsAlias,
  readMarkdownFile,
  resolveMarkdownLinkTarget,
  saveMarkdownDialog,
  saveSettings,
  startupOpenFiles,
  writeAttachmentBytes,
  writeMarkdownFile
} from "./lib/tauri";
import { keepHeadingsWithFigures } from "./lib/printLayout";
import { resolveTheme, themes } from "./lib/themes";
import { useScrollSync } from "./lib/useScrollSync";
import { hasOtherWindows, requestWindowClose, setWindowTitle, toggleFullscreenWindow, watchWindowFrame, type WindowFrame } from "./lib/windowControls";
import { forgetAuthorizedImages } from "./rendering/enhancers/resources";
import { useMarkdownRender } from "./rendering/useMarkdownRender";
import type { AppSettings, MarkdownTab, PageWidth, ReadFileResponse, UpdateCheckResult, ViewMode } from "./types";
import "./styles.css";

const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;
const MAX_RECENT_FILES = 10;
const DISK_CHECK_MS = 2000;
const SETTINGS_SAVE_DELAY_MS = 200;
const PRINT_READY_MS = 8000;
const PRINT_SETTLE_MS = 150;
const RELEASES_URL = "https://github.com/Zburgers/mdview/releases";
const ISSUES_URL = "https://github.com/Zburgers/mdview/issues";

type PendingAction = {
  description: string;
  discardLabel: string;
  tabIds: string[];
  run: () => Promise<void> | void;
};

type PendingHeadingNavigation = { tabId: string; heading: string };

type OpenContextMenu = { x: number; y: number; label: string; items: MenuItem[] };

const pageWidthLabels: Array<{ value: PageWidth; label: string }> = [
  { value: "narrow", label: "Narrow" },
  { value: "standard", label: "Standard" },
  { value: "wide", label: "Wide" },
  { value: "full", label: "Full" }
];

function isMissingPathError(cause: unknown): boolean {
  return /no such file|not found|does not exist|cannot find|could not find/i.test(errorMessage(cause, String(cause)));
}

export default function App() {
  const platform = useMemo(() => detectPlatform(), []);
  const nextTabIdRef = useRef(2);
  const [tabs, setTabs] = useState<MarkdownTab[]>(() => [createEmptyTab("tab-1")]);
  const [activeTabId, setActiveTabIdState] = useState("tab-1");
  // The refs hold the latest committed values, so work that finishes after an
  // await never acts on the tabs as they were when it started.
  const tabsRef = useRef(tabs);
  const activeTabIdRef = useRef(activeTabId);

  const [settings, setSettings] = useState<AppSettings>(defaultSettings);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [systemDark, setSystemDark] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const [frame, setFrame] = useState<WindowFrame>({ maximized: false, fullscreen: false });
  const [appVersion, setAppVersion] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [previewMatches, setPreviewMatches] = useState(0);
  const [activeMatch, setActiveMatch] = useState(0);
  const [activeHeadingId, setActiveHeadingId] = useState<string | null>(null);
  const [pendingHeadingNavigation, setPendingHeadingNavigation] = useState<PendingHeadingNavigation | null>(null);
  const [caret, setCaret] = useState<CaretPosition>({ line: 1, column: 1 });

  const [notice, setNotice] = useState<Notice | null>(null);
  const [savingTabId, setSavingTabId] = useState<string | null>(null);
  const [preferences, setPreferences] = useState<PreferencesSection | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [updateState, setUpdateState] = useState<UpdateState>({ status: "idle" });
  const updateRef = useRef<Extract<UpdateCheckResult, { status: "available" }> | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const pendingActionRef = useRef(pendingAction);
  pendingActionRef.current = pendingAction;
  const [isResolvingPendingAction, setIsResolvingPendingAction] = useState(false);
  const [overwrite, setOverwrite] = useState<{ name: string; reason: OverwriteReason; resolve: (replace: boolean) => void } | null>(null);
  const [contextMenu, setContextMenu] = useState<OpenContextMenu | null>(null);
  const [dropActive, setDropActive] = useState(false);
  // Counts requests, so printing twice in a row still triggers twice. 0 means idle.
  const [printRequest, setPrintRequest] = useState(0);
  const requestPrint = useCallback(() => setPrintRequest((count) => count + 1), []);

  const editorRef = useRef<SourceEditorHandle>(null);
  const sourceScrollRef = useRef<HTMLElement | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const printRef = useRef<HTMLDivElement>(null);
  const printedRef = useRef(0);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const openQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  const scrollMemoryRef = useRef(new Map<string, { source: number; preview: number }>());
  const restoredTabRef = useRef<string | null>(null);
  const pendingLineRef = useRef<number | null>(null);
  const warnedDiskChangeRef = useRef(new Map<string, number>());
  const saveQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  const tickedRef = useRef(new Map<string, string>());

  const activeTab = tabs.find((tab) => tab.id === activeTabId) ?? tabs[0];
  const hasDocument = activeTab.isOpen;
  const mode = settings.viewMode;
  const theme = resolveTheme(settings.theme, systemDark);
  const showSource = hasDocument && mode !== "reader";
  const showPreview = hasDocument && mode !== "source";
  const versionLabel = appVersion ? `v${appVersion}` : "Version unavailable";
  const renderState = useMarkdownRender(activeTab.markdown, settings.allowRemoteImages, activeTab.id);
  const headings = renderState.status === "success" ? renderState.result.headings : [];
  const { onSourceScroll, onPreviewScroll } = useScrollSync(
    sourceScrollRef,
    previewRef,
    settings.syncScroll && hasDocument && mode === "split",
    renderState.status === "success" ? renderState.result.html : null
  );
  const sourceMatches = useMemo(
    () => mode === "source" ? findInText(activeTab.markdown, searchQuery) : [],
    [activeTab.markdown, mode, searchQuery]
  );
  const matchCount = mode === "source" ? sourceMatches.length : previewMatches;
  const currentMatch = Math.min(activeMatch, Math.max(0, matchCount - 1));

  const notify = useCallback((text: string, tone: Notice["tone"] = "info") => {
    setNotice((current) => ({ id: (current?.id ?? 0) + 1, text, tone }));
  }, []);
  const notifyError = useCallback((cause: unknown, fallback: string) => {
    notify(errorMessage(cause, fallback), "error");
  }, [notify]);
  const dismissNotice = useCallback(() => setNotice(null), []);
  const showNotice = useCallback((text: string) => notify(text), [notify]);

  const updateTabs = useCallback((update: (current: MarkdownTab[]) => MarkdownTab[]) => {
    tabsRef.current = update(tabsRef.current);
    setTabs(tabsRef.current);
  }, []);
  const updateTab = useCallback((tabId: string, update: (tab: MarkdownTab) => MarkdownTab) => {
    updateTabs((current) => current.map((tab) => tab.id === tabId ? update(tab) : tab));
  }, [updateTabs]);
  const selectTab = useCallback((tabId: string) => {
    if (activeTabIdRef.current === tabId) return;
    activeTabIdRef.current = tabId;
    setActiveTabIdState(tabId);
    setSearchQuery("");
    setActiveMatch(0);
    setActiveHeadingId(null);
  }, []);
  const updateSettings = useCallback((update: Partial<AppSettings>) => {
    setSettings((current) => ({ ...current, ...update }));
  }, []);
  const rememberRecent = useCallback((path: string) => {
    setSettings((current) => ({
      ...current,
      recentFiles: [path, ...current.recentFiles.filter((file) => file !== path)].slice(0, MAX_RECENT_FILES)
    }));
  }, []);
  const forgetRecent = useCallback((path: string) => {
    setSettings((current) => ({ ...current, recentFiles: current.recentFiles.filter((file) => file !== path) }));
  }, []);

  function nextTabId() {
    const id = `tab-${nextTabIdRef.current}`;
    nextTabIdRef.current += 1;
    return id;
  }

  function currentTab(): MarkdownTab {
    return tabsRef.current.find((tab) => tab.id === activeTabIdRef.current) ?? tabsRef.current[0];
  }

  // ---- Settings, window, and theme ----------------------------------------

  useEffect(() => {
    getNativeAppVersion().then(setAppVersion).catch(() => setAppVersion(null));
    loadSettings()
      .then((loaded) => setSettings(normalizeSettings(loaded)))
      .catch(() => setSettings(defaultSettings))
      .finally(() => setSettingsLoaded(true));
    return watchWindowFrame(setFrame);
  }, []);

  const unsavedSettingsRef = useRef<AppSettings | null>(null);
  const flushSettings = useCallback(async () => {
    const pending = unsavedSettingsRef.current;
    unsavedSettingsRef.current = null;
    if (pending) await saveSettings(pending).catch(() => undefined);
  }, []);
  useEffect(() => {
    if (!settingsLoaded) return;
    unsavedSettingsRef.current = settings;
    const timer = setTimeout(() => void flushSettings(), SETTINGS_SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [flushSettings, settings, settingsLoaded]);

  useEffect(() => {
    const dark = window.matchMedia("(prefers-color-scheme: dark)");
    const small = window.matchMedia("(max-width: 760px)");
    const update = () => {
      setSystemDark(dark.matches);
      setNarrow(small.matches);
    };
    update();
    dark.addEventListener("change", update);
    small.addEventListener("change", update);
    return () => {
      dark.removeEventListener("change", update);
      small.removeEventListener("change", update);
    };
  }, []);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.dataset.interface = settings.interfaceSize;
    root.dataset.platform = platform;
    root.dataset.frame = frame.fullscreen ? "fullscreen" : frame.maximized ? "maximized" : "normal";
  }, [frame, platform, settings.interfaceSize, theme]);

  useEffect(() => {
    const title = hasDocument ? `${activeTab.dirty ? "* " : ""}${activeTab.name} - mdview` : "mdview";
    document.title = title;
    void setWindowTitle(title).catch(() => undefined);
  }, [activeTab.dirty, activeTab.name, hasDocument]);

  // ---- Opening documents ---------------------------------------------------

  async function findOpenTabForPath(path: string): Promise<MarkdownTab | undefined> {
    const open = tabsRef.current.filter((tab) => tab.path !== null);
    const direct = open.find((tab) => normalizeFilePath(tab.path as string) === normalizeFilePath(path));
    if (direct) return direct;
    for (const candidate of open) {
      const aliased = await pathsAlias(path, [candidate.path as string]).catch(() => false);
      if (aliased) return tabsRef.current.find((tab) => tab.id === candidate.id && tab.path !== null);
    }
    return undefined;
  }

  function showFileInTab(response: ReadFileResponse, existingId?: string): string {
    const active = currentTab();
    const id = existingId ?? (isBlankStartTab(active) ? active.id : nextTabId());
    const document = tabFromFile(response, id);
    updateTabs((current) => current.some((tab) => tab.id === id)
      ? current.map((tab) => tab.id === id ? replaceDocument(tab, document) : tab)
      : [...current, document]);
    selectTab(id);
    rememberRecent(response.path);
    return id;
  }

  /** Opens run one after another, so several files opened together all arrive. */
  function openPath(path: string, heading?: string): Promise<"opened" | "missing" | "failed"> {
    const result = openQueueRef.current.then(() => openPathNow(path, heading));
    openQueueRef.current = result.catch(() => undefined);
    return result;
  }

  async function openPathNow(path: string, heading?: string): Promise<"opened" | "missing" | "failed"> {
    if (!isMarkdownLikePath(path)) {
      notify("Only Markdown or text-like files can be opened.", "error");
      return "failed";
    }
    const focusExisting = (tab: MarkdownTab) => {
      selectTab(tab.id);
      rememberRecent(tab.path ?? path);
      setPendingHeadingNavigation(heading ? { tabId: tab.id, heading } : null);
      return "opened" as const;
    };

    try {
      const before = await findOpenTabForPath(path);
      if (before?.dirty) return focusExisting(before);
      const response = await readMarkdownFile(path);
      const after = await findOpenTabForPath(response.path);
      if (after?.dirty) return focusExisting(after);
      const tabId = showFileInTab(response, after?.id ?? before?.id);
      setPendingHeadingNavigation(heading ? { tabId, heading } : null);
      return "opened";
    } catch (cause) {
      if (isMissingPathError(cause)) return "missing";
      notifyError(cause, "Could not open file.");
      return "failed";
    }
  }

  async function openAndReport(path: string) {
    if (await openPath(path) !== "missing") return;
    forgetRecent(path);
    notify(`${getMarkdownFileName(path)} is no longer at that location.`, "error");
  }

  async function openAll(paths: string[]) {
    for (const path of paths) await openAndReport(path);
  }

  async function handleOpen() {
    try {
      const selected = await openMarkdownDialog();
      if (selected) await openAndReport(selected);
    } catch (cause) {
      notifyError(cause, "Could not show the file picker.");
    }
  }

  function handleNewFile() {
    const active = currentTab();
    const id = isBlankStartTab(active) ? active.id : nextTabId();
    updateTabs((current) => current.some((tab) => tab.id === id)
      ? current.map((tab) => tab.id === id ? createEmptyTab(id, true) : tab)
      : [...current, createEmptyTab(id, true)]);
    selectTab(id);
    // An empty document has nothing to read, so make sure there is somewhere to type.
    setSettings((current) => current.viewMode === "reader" ? { ...current, viewMode: "source" } : current);
    requestAnimationFrame(() => editorRef.current?.focus());
  }

  // ---- Saving --------------------------------------------------------------

  async function isPathOwnedByAnotherTab(path: string, tabId: string): Promise<boolean> {
    const target = isMarkdownLikePath(path) ? path : `${path}.md`;
    const otherPaths = tabsRef.current
      .filter((tab) => tab.id !== tabId && tab.path !== null)
      .map((tab) => tab.path as string);
    return pathsAlias(target, otherPaths);
  }

  async function diskTime(path: string): Promise<number | null> {
    return await Promise.resolve(fileModifiedMs(path)).catch(() => null) ?? null;
  }

  /** Saves run one after another, so each one sees what the last one wrote. */
  function inSaveOrder<T>(work: () => Promise<T>): Promise<T> {
    const result = saveQueueRef.current.then(work);
    saveQueueRef.current = result.catch(() => undefined);
    return result;
  }

  /** Writes a snapshot, then records it. Returns false when newer edits are still unsaved. */
  async function writeTab(tab: MarkdownTab, path: string, markdown: string): Promise<boolean> {
    const savedPath = await writeMarkdownFile(path, fileContents(tab, markdown));
    const modifiedMs = await diskTime(savedPath);
    updateTab(tab.id, (current) => ({
      ...current,
      path: savedPath,
      name: getMarkdownFileName(savedPath),
      savedMarkdown: markdown,
      modifiedMs,
      warning: null,
      lossy: false,
      dirty: current.markdown !== markdown
    }));
    return !tabsRef.current.find((candidate) => candidate.id === tab.id)?.dirty;
  }

  function askToOverwrite(name: string, reason: OverwriteReason): Promise<boolean> {
    return new Promise((resolve) => setOverwrite({ name, reason, resolve }));
  }

  async function confirmOverwrite(tab: MarkdownTab): Promise<boolean> {
    if (!tab.path) return true;
    const onDisk = tab.modifiedMs === null ? null : await diskTime(tab.path);
    if (onDisk !== null && onDisk !== tab.modifiedMs && !(await askToOverwrite(tab.name, "changed"))) return false;
    return !tab.lossy || askToOverwrite(tab.name, "encoding");
  }

  function saveTab(tabId: string, forceSaveAs = false): Promise<boolean> {
    return inSaveOrder(() => saveTabNow(tabId, forceSaveAs));
  }

  async function saveTabNow(tabId: string, forceSaveAs: boolean): Promise<boolean> {
    const opened = tabsRef.current.find((tab) => tab.id === tabId);
    if (!opened?.isOpen) return false;

    try {
      let path = opened.path;
      let namedByDialog = true;
      if (!path || forceSaveAs) {
        const chosen = await saveMarkdownDialog(opened.path);
        if (!chosen) return false;
        path = isMarkdownLikePath(chosen) ? chosen : `${chosen}.md`;
        namedByDialog = path === chosen;
      } else if (!(await confirmOverwrite(opened))) {
        return false;
      }
      if (await isPathOwnedByAnotherTab(path, tabId)) {
        notify("That file is already open in another tab.", "error");
        return false;
      }
      // The system dialog asked about the name as typed, not the one with ".md" added.
      if (!namedByDialog && await diskTime(path) !== null && !(await askToOverwrite(getMarkdownFileName(path), "exists"))) return false;

      const target = tabsRef.current.find((tab) => tab.id === tabId);
      if (!target) return false;
      setSavingTabId(tabId);
      const savedAll = await writeTab(target, path, target.markdown);
      if (!target.path || forceSaveAs) {
        const saved = tabsRef.current.find((tab) => tab.id === tabId)?.path;
        if (saved) rememberRecent(saved);
      }
      notify(savedAll ? "Saved." : "Saved, but newer edits remain unsaved.");
      return savedAll;
    } catch (cause) {
      notifyError(cause, "Could not save file.");
      return false;
    } finally {
      setSavingTabId(null);
    }
  }

  async function handleToggleTask(line: number) {
    const tab = currentTab();
    const lines = tab.markdown.split("\n");
    const original = lines[line];
    if (original === undefined) return;
    lines[line] = original.replace(
      /^((?:[ \t]*>)*\s*(?:[-*+]|\d+[.)])\s+)\[([ xX])\]/,
      (_match, prefix: string, mark: string) => `${prefix}[${mark === " " ? "x" : " "}]`
    );
    if (lines[line] === original) return;
    const markdown = lines.join("\n");
    // Ticking a box saves a clean file. With other edits pending, saving here
    // would write work the user has not chosen to save yet. An earlier tick that
    // is still being saved is not such an edit.
    const onlyTicks = !tab.dirty || tickedRef.current.get(tab.id) === tab.markdown;
    updateTab(tab.id, (current) => replaceText(current, markdown));
    if (!tab.path || tab.lossy || !onlyTicks) return;
    tickedRef.current.set(tab.id, markdown);
    try {
      await inSaveOrder(async () => {
        const current = tabsRef.current.find((candidate) => candidate.id === tab.id);
        if (current?.path && await confirmOverwrite(current)) await writeTab(current, current.path, markdown);
      });
    } catch (cause) {
      notifyError(cause, "Could not save checkbox state.");
    } finally {
      if (tickedRef.current.get(tab.id) === markdown) tickedRef.current.delete(tab.id);
    }
  }

  // ---- Changes made on disk by other programs --------------------------------

  /** Returns false when the text changed while the file was being read; that text stays. */
  async function reloadTab(tabId: string): Promise<boolean> {
    const tab = tabsRef.current.find((candidate) => candidate.id === tabId);
    if (!tab?.path) return false;
    const response = await readMarkdownFile(tab.path);
    const latest = tabsRef.current.find((candidate) => candidate.id === tabId);
    if (!latest || latest.path !== tab.path || latest.markdown !== tab.markdown) return false;
    forgetAuthorizedImages();
    updateTab(tabId, (current) => ({
      ...replaceDocument(current, tabFromFile(response, tabId)), path: current.path, name: current.name
    }));
    return true;
  }

  function handleReload() {
    const tab = currentTab();
    if (!tab.path) return;
    const run = async () => {
      try {
        if (await reloadTab(tab.id)) notify("Reloaded from disk.");
        else notify("Not reloaded, because the text changed in the meantime.", "error");
      } catch (cause) {
        notifyError(cause, "Could not reload file.");
      }
    };
    if (!tab.dirty) return void run();
    setPendingAction({
      description: `${tab.name} has unsaved changes. Reloading replaces them with the version on disk.`,
      discardLabel: "Discard and Reload",
      tabIds: [tab.id],
      run
    });
  }

  async function checkActiveFileOnDisk() {
    const tab = currentTab();
    if (!tab.path || tab.modifiedMs === null) return;
    const onDisk = await fileModifiedMs(tab.path);
    const latest = tabsRef.current.find((candidate) => candidate.id === tab.id);
    if (onDisk == null || !latest || latest.path !== tab.path || latest.modifiedMs !== tab.modifiedMs || onDisk === tab.modifiedMs) return;
    if (!latest.dirty) return void await reloadTab(tab.id);
    if (warnedDiskChangeRef.current.get(tab.id) === onDisk) return;
    warnedDiskChangeRef.current.set(tab.id, onDisk);
    updateTab(tab.id, (current) => ({
      ...current,
      warning: `Another program changed ${current.name}. Your unsaved edits are kept here; saving will ask before replacing that version.`
    }));
  }

  // ---- Closing, moving, and pending confirmations ----------------------------

  function closeTabs(tabIds: string[]) {
    const closing = new Set(tabIds);
    const before = tabsRef.current;
    const activeIndex = before.findIndex((tab) => tab.id === activeTabIdRef.current);
    updateTabs((current) => {
      const remaining = current.filter((tab) => !closing.has(tab.id));
      return remaining.length > 0 ? remaining : [createEmptyTab(nextTabId())];
    });
    tabIds.forEach((id) => {
      scrollMemoryRef.current.delete(id);
      warnedDiskChangeRef.current.delete(id);
    });
    if (!closing.has(activeTabIdRef.current)) return;
    const neighbour = before.slice(activeIndex + 1).find((tab) => !closing.has(tab.id))
      ?? before.slice(0, activeIndex).reverse().find((tab) => !closing.has(tab.id));
    selectTab(neighbour?.id ?? tabsRef.current[0].id);
  }

  function requestCloseTabs(closing: MarkdownTab[]) {
    const dirty = closing.filter((tab) => tab.dirty);
    const close = () => closeTabs(closing.map((tab) => tab.id));
    if (dirty.length === 0) return close();
    setPendingAction({
      description: dirty.length === 1
        ? `${dirty[0].name} has unsaved changes. Save them before you close it?`
        : `${dirty.length} files have unsaved changes. Save them before you close them?`,
      discardLabel: "Don't Save",
      tabIds: dirty.map((tab) => tab.id),
      run: close
    });
  }

  async function detachTabToWindow(tab: MarkdownTab) {
    if (!tab.path || tab.dirty) {
      notify("Save this tab before moving it to a new window.", "error");
      return;
    }
    try {
      await openMarkdownWindow(tab.path);
      if (tabsRef.current.find((candidate) => candidate.id === tab.id)?.dirty) {
        notify("Opened in a new window. This tab stays too, because it has newer edits.");
      } else closeTabs([tab.id]);
    } catch (cause) {
      notifyError(cause, "Could not open a new window.");
    }
  }

  function moveTab(tabId: string, toIndex: number) {
    updateTabs((current) => {
      const moving = current.find((tab) => tab.id === tabId);
      if (!moving) return current;
      const rest = current.filter((tab) => tab.id !== tabId);
      return [...rest.slice(0, toIndex), moving, ...rest.slice(toIndex)];
    });
  }

  function stepTab(direction: 1 | -1) {
    const current = tabsRef.current;
    const index = current.findIndex((tab) => tab.id === activeTabIdRef.current);
    selectTab(current[(index + direction + current.length) % current.length].id);
  }

  async function finishPendingAction(save: boolean) {
    const pending = pendingAction;
    if (!pending) return;
    if (save) {
      setIsResolvingPendingAction(true);
      try {
        for (const tabId of pending.tabIds) {
          const saved = await saveTab(tabId);
          // Cancel may have been pressed while the file was being written.
          if (pendingActionRef.current !== pending) return;
          if (!saved) return setPendingAction(null);
        }
      } finally {
        setIsResolvingPendingAction(false);
      }
    }
    setPendingAction(null);
    await pending.run();
  }

  async function destroyWindow() {
    await flushSettings();
    try {
      await getCurrentWindow().destroy();
    } catch (cause) {
      notifyError(cause, "Could not close the window.");
    }
  }

  // ---- Links ---------------------------------------------------------------

  async function handleOpenWikilink(target: string, heading?: string) {
    if (!target) return;
    const { path } = currentTab();
    // Wikilinks resolve beside the current note before using the recent-file list.
    if (path) {
      const baseDir = path.split(/[\\/]/).slice(0, -1).join("/");
      for (const guess of [`${baseDir}/${target}.md`, `${baseDir}/${target}`]) {
        const outcome = isMarkdownLikePath(guess) ? await openPath(guess, heading) : "missing";
        if (outcome !== "missing") return;
      }
    }

    const candidates = [...new Set(settings.recentFiles.filter((file) => {
      const base = file.split(/[\\/]/).pop()?.replace(/\.(md|markdown|mdown|mkd)$/i, "") ?? "";
      return base.toLowerCase() === target.toLowerCase() || file.toLowerCase().endsWith(`/${target.toLowerCase()}.md`);
    }))];
    if (candidates.length > 1) {
      notify(`Linked note is ambiguous: ${target}`, "error");
      return;
    }
    if (candidates.length === 1 && await openPath(candidates[0], heading) !== "missing") return;
    notify(`Linked note not found: ${target}${heading ? `#${heading}` : ""}`, "error");
  }

  async function handleOpenLocalLink(relativePath: string, heading?: string) {
    const { path } = currentTab();
    if (!path) {
      notify("Save the current document before opening a relative link.", "error");
      return;
    }
    try {
      const resolvedPath = await resolveMarkdownLinkTarget(path, relativePath);
      if (await openPath(resolvedPath, heading) === "missing") notify(`Linked document not found: ${relativePath}`, "error");
    } catch (cause) {
      if (isMissingPathError(cause)) notify(`Linked document not found: ${relativePath}`, "error");
      else notifyError(cause, "Could not resolve the linked document.");
    }
  }

  async function openWebPage(url: string) {
    try {
      await openUrl(url);
    } catch (cause) {
      notifyError(cause, "Could not open your browser.");
    }
  }

  // ---- Attachments ---------------------------------------------------------

  /** The tab may no longer be the one on screen by the time a large file is stored. */
  function insertIntoTab(tabId: string, text: string) {
    if (tabId === activeTabIdRef.current && editorRef.current) editorRef.current.insert(text);
    else updateTab(tabId, (tab) => replaceText(tab, tab.markdown ? `${tab.markdown}\n${text}` : text));
  }

  async function attachPaths(paths: string[]) {
    const tab = currentTab();
    if (!tab.path) {
      notify("Save the file first, then drop attachments.", "error");
      return;
    }
    const baseDir = tab.path.split(/[\\/]/).slice(0, -1).join("/");
    for (const dropped of paths) {
      const name = sanitizeAttachmentName(dropped.split(/[\\/]/).pop() ?? dropped);
      try {
        const inside = dropped.replaceAll("\\", "/").startsWith(`${baseDir}/`);
        const attached = inside ? dropped : await copyAttachment(dropped, tab.path, `${baseDir}/assets/${name}`);
        insertIntoTab(tab.id, markdownForAttachment(classifyAttachment(name), relativePosix(tab.path, attached), name));
      } catch (cause) {
        notifyError(cause, `Could not attach ${name}`);
      }
    }
  }

  async function handleDroppedPaths(paths: string[]) {
    const documents = paths.filter(isMarkdownLikePath);
    const attachments = paths.filter((path) => !isMarkdownLikePath(path));
    if (attachments.length > 0) {
      if (currentTab().isOpen) await attachPaths(attachments);
      else if (documents.length === 0) notify("Only Markdown or text-like files can be opened.", "error");
    }
    await openAll(documents);
  }

  async function writeFileAttachment({ id, path }: MarkdownTab, file: File, fallbackName: string) {
    if (!path) return;
    const name = sanitizeAttachmentName(file.name || fallbackName);
    if (file.size > MAX_ATTACHMENT_BYTES) {
      notify(`File too large (20 MB limit): ${name}`, "error");
      return;
    }
    const saved = await writeAttachmentBytes(path, name, new Uint8Array(await file.arrayBuffer()));
    insertIntoTab(id, markdownForAttachment(classifyAttachment(name), relativePosix(path, saved), name));
  }

  async function attachFiles(files: File[], action: "paste" | "drop") {
    const tab = currentTab();
    if (!tab.path) {
      notify(action === "paste" ? "Save the file first, then paste images." : "Save the file first, then drop files.", "error");
      return;
    }
    for (const file of files) {
      const fallbackName = action === "paste" ? `pasted-${Date.now()}.png` : `dropped-${Date.now()}`;
      try {
        await writeFileAttachment(tab, file, fallbackName);
      } catch (cause) {
        notifyError(cause, `Could not attach ${file.name || fallbackName}`);
      }
    }
  }

  // ---- View ----------------------------------------------------------------

  function changeMode(viewMode: ViewMode) {
    if (viewMode === mode) return;
    pendingLineRef.current = topLine(sourceScrollRef.current, previewRef.current);
    setActiveMatch(0);
    updateSettings({ viewMode });
  }

  function changeZoom(direction: 1 | -1 | 0) {
    setSettings((current) => ({ ...current, documentZoom: direction === 0 ? 100 : stepZoom(current.documentZoom, direction) }));
  }

  function stepMatch(direction: 1 | -1) {
    if (matchCount === 0) return;
    const next = (currentMatch + direction + matchCount) % matchCount;
    setActiveMatch(next);
    if (mode === "source") editorRef.current?.selectRange(sourceMatches[next].start, sourceMatches[next].end);
  }

  function changeQuery(query: string) {
    setSearchQuery(query);
    setActiveMatch(0);
    if (mode !== "source") return;
    const first = findInText(activeTab.markdown, query)[0];
    if (first) editorRef.current?.selectRange(first.start, first.end);
  }

  function focusSearch() {
    const selection = window.getSelection()?.toString().trim() ?? "";
    if (selection && !selection.includes("\n") && selection.length <= 80) changeQuery(selection);
    searchInputRef.current?.focus();
    searchInputRef.current?.select();
  }

  function rememberScroll(pane: "source" | "preview", top: number) {
    if (restoredTabRef.current !== activeTabIdRef.current) return;
    const previous = scrollMemoryRef.current.get(activeTabIdRef.current) ?? { source: 0, preview: 0 };
    scrollMemoryRef.current.set(activeTabIdRef.current, { ...previous, [pane]: top });
  }

  // Tabs share one scroll container, so put each document back where it was left.
  useLayoutEffect(() => {
    if (!hasDocument || (showPreview && renderState.status === "loading")) return;
    if (restoredTabRef.current !== activeTab.id) {
      const saved = scrollMemoryRef.current.get(activeTab.id);
      if (sourceScrollRef.current) sourceScrollRef.current.scrollTop = saved?.source ?? 0;
      if (previewRef.current) previewRef.current.scrollTop = saved?.preview ?? 0;
      restoredTabRef.current = activeTab.id;
      pendingLineRef.current = null;
      return;
    }
    if (pendingLineRef.current !== null) {
      scrollToLine(pendingLineRef.current, sourceScrollRef.current, previewRef.current);
      pendingLineRef.current = null;
    }
  }, [activeTab.id, hasDocument, mode, renderState.status, showPreview]);

  useEffect(() => {
    if (mode === "source" && hasDocument) editorRef.current?.focus();
  }, [activeTab.id, hasDocument, mode]);

  useEffect(() => {
    setPendingHeadingNavigation((current) => current && current.tabId !== activeTab.id ? null : current);
  }, [activeTab.id]);

  const headingNavigation = pendingHeadingNavigation?.tabId === activeTab.id ? pendingHeadingNavigation : null;
  const completeHeadingNavigation = useCallback(() => {
    setPendingHeadingNavigation((current) => current === headingNavigation ? null : current);
  }, [headingNavigation]);

  // Paper gets its own light copy of the page, whatever the view and theme are.
  useEffect(() => {
    if (!printRequest || printedRef.current === printRequest || renderState.status === "loading") return;
    let cancelled = false;
    const deadline = Date.now() + PRINT_READY_MS;
    const printWhenReady = () => {
      if (cancelled) return;
      const page = printRef.current;
      // Printing blocks this thread, so anything unfinished now stays missing on paper.
      const waiting = document.fonts?.status === "loading"
        || page?.querySelector("pre > code.language-mermaid")
        || Array.from(page?.querySelectorAll(".mermaid-host") ?? []).some((host) => !host.querySelector(".diagram-viewer-content svg, [role=alert]"))
        || Array.from(page?.querySelectorAll("img") ?? []).some((image) => !image.complete || image.dataset.mdviewResource === "resolving");
      if (waiting && Date.now() < deadline) setTimeout(printWhenReady, 60);
      else {
        if (page) keepHeadingsWithFigures(page);
        setTimeout(() => {
          if (cancelled) return;
          printedRef.current = printRequest;
          window.print();
          // macOS prints through a native sheet that never reports back. It blocks
          // the window, so the next click means it is gone.
          if (platform === "mac") window.addEventListener("pointerdown", () => setPrintRequest(0), { once: true });
        }, PRINT_SETTLE_MS);
      }
    };
    printWhenReady();
    return () => { cancelled = true; };
  }, [platform, printRequest, renderState.status]);
  useEffect(() => {
    // WebKitGTK reads the live page while its dialog is open, so the copy has
    // to stay until printing is over.
    const onAfterPrint = () => {
      printedRef.current = 0;
      setPrintRequest(0);
    };
    window.addEventListener("afterprint", onAfterPrint);
    return () => window.removeEventListener("afterprint", onAfterPrint);
  }, []);

  // ---- Native and window events ----------------------------------------------

  const latest = {
    openAll,
    handleDroppedPaths,
    checkActiveFileOnDisk,
    destroyWindow,
    flushSettings,
    changeZoom
  };
  const latestRef = useRef(latest);
  latestRef.current = latest;

  useEffect(() => {
    const target = getCurrentWindow().label;
    const subscriptions = [
      listen<{ paths: string[] }>("tauri://drag-drop", (event) => {
        setDropActive(false);
        void latestRef.current.handleDroppedPaths(event.payload.paths);
      }, { target }),
      listen("tauri://drag-enter", () => setDropActive(true), { target }),
      listen("tauri://drag-leave", () => setDropActive(false), { target })
    ];
    const openRequests = listen<string[]>("cli-open-files", (event) => void latestRef.current.openAll(event.payload), { target });

    void openRequests.then(async () => {
      const queryFile = new URLSearchParams(window.location.search).get("file");
      // Also tells the backend that this window can receive files from now on.
      const waiting = await startupOpenFiles();
      await latestRef.current.openAll(queryFile ? [queryFile, ...waiting] : waiting);
    }).catch(() => undefined);

    return () => {
      [...subscriptions, openRequests].forEach((subscription) => void subscription.then((unlisten) => unlisten()).catch(() => undefined));
    };
  }, []);

  useEffect(() => {
    const unlistenPromise = getCurrentWindow().onCloseRequested(async (event) => {
      const dirty = tabsRef.current.filter((tab) => tab.dirty);
      if (dirty.length === 0) {
        await latestRef.current.flushSettings();
        return;
      }
      event.preventDefault();
      setPendingAction({
        description: dirty.length === 1
          ? `${dirty[0].name} has unsaved changes. Save them before you close this window?`
          : `${dirty.length} files have unsaved changes. Save them before you close this window?`,
        discardLabel: "Don't Save",
        tabIds: dirty.map((tab) => tab.id),
        run: () => latestRef.current.destroyWindow()
      });
    });
    return () => void unlistenPromise.then((unlisten) => unlisten());
  }, []);

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!tabsRef.current.some((tab) => tab.dirty)) return;
      event.preventDefault();
      event.returnValue = "";
    };
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey || event.deltaY === 0) return;
      event.preventDefault();
      latestRef.current.changeZoom(event.deltaY < 0 ? 1 : -1);
    };
    const onContextMenu = (event: MouseEvent) => {
      // The WebView's own menu offers Reload and Back, which would drop every tab.
      if (!(event.target instanceof HTMLElement) || !event.target.closest("textarea, input")) event.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("contextmenu", onContextMenu);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("contextmenu", onContextMenu);
    };
  }, []);

  useEffect(() => {
    let checking = false;
    const check = () => {
      if (checking) return;
      checking = true;
      void latestRef.current.checkActiveFileOnDisk().catch(() => undefined).finally(() => { checking = false; });
    };
    const timer = setInterval(check, DISK_CHECK_MS);
    window.addEventListener("focus", check);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, []);
  // A file may have changed while its tab was in the background.
  useEffect(() => void latestRef.current.checkActiveFileOnDisk().catch(() => undefined), [activeTabId]);

  // ---- Updates -------------------------------------------------------------

  async function handleCheckForUpdates() {
    setUpdateState({ status: "checking" });
    try {
      const result = await checkForUpdates();
      if (result.status === "current") {
        setUpdateState({ status: "message", text: "Latest version already installed." });
        return;
      }
      updateRef.current = result;
      setUpdateState({ status: "available", version: result.version, installing: false });
    } catch (cause) {
      setUpdateState({ status: "message", text: errorMessage(cause, "Could not check for updates.") });
    }
  }

  async function reasonNotToRestart(): Promise<string | null> {
    if (tabsRef.current.some((tab) => tab.dirty)) return "Save or close your unsaved files first. Installing restarts mdview.";
    // Restarting ends every window, and this one cannot see their unsaved files.
    if (await hasOtherWindows().catch(() => false)) return "Close the other mdview windows first. Installing restarts mdview.";
    return null;
  }

  async function handleInstallUpdate() {
    const update = updateRef.current;
    if (updateState.status !== "available" || !update) return;
    const available = { status: "available" as const, version: update.version, installing: false };
    setUpdateState({ ...available, installing: true });
    try {
      // Every step can take a while and typing goes on, so ask again each time.
      for (const step of [update.download, update.install, update.restart]) {
        const note = await reasonNotToRestart();
        if (note) return setUpdateState({ ...available, note });
        await flushSettings();
        await step();
      }
    } catch (cause) {
      setUpdateState({ status: "message", text: errorMessage(cause, "Could not install the update.") });
    }
  }

  // ---- Commands ------------------------------------------------------------

  const separator: MenuItem = { type: "separator" };
  const command = (label: string, onSelect: () => void, options: Partial<Extract<MenuItem, { type: "item" }>> = {}): MenuItem => (
    { type: "item", label, onSelect, ...options }
  );
  const themeItems: MenuItem[] = themes.flatMap((option, index) => {
    const item = command(option.label, () => updateSettings({ theme: option.value }), {
      checked: settings.theme === option.value, radio: true, swatch: option.value
    });
    return index > 0 && themes[index - 1].tone !== option.tone ? [separator, item] : [item];
  });
  const openPreferences = (section: PreferencesSection = "appearance") => setPreferences(section);
  const edit = (name: "undo" | "redo" | "cut" | "copy" | "selectAll") => () => {
    if (name === "selectAll" && !(document.activeElement instanceof HTMLTextAreaElement)) {
      const article = previewRef.current?.querySelector("article");
      if (article) window.getSelection()?.selectAllChildren(article);
      return;
    }
    document.execCommand(name);
  };

  const menus: MenuDefinition[] = [
    {
      label: "File",
      items: [
        command("New File", handleNewFile, { shortcut: "Mod+N" }),
        command("Open...", () => void handleOpen(), { shortcut: "Mod+O" }),
        {
          type: "submenu",
          label: "Open Recent",
          disabled: settings.recentFiles.length === 0,
          items: [
            ...settings.recentFiles.map((path) => command(getMarkdownFileName(path), () => void openAndReport(path), { hint: path })),
            separator,
            command("Clear Recent Files", () => updateSettings({ recentFiles: [] }))
          ]
        },
        separator,
        command("Save", () => void saveTab(activeTab.id), { shortcut: "Mod+S", disabled: !hasDocument }),
        command("Save As...", () => void saveTab(activeTab.id, true), { shortcut: "Mod+Shift+S", disabled: !hasDocument }),
        command("Reload from Disk", handleReload, { shortcut: "F5", disabled: !activeTab.path }),
        separator,
        command("Move Tab to New Window", () => void detachTabToWindow(activeTab), { disabled: !activeTab.path }),
        command("Print or Export PDF...", requestPrint, { shortcut: "Mod+P", disabled: !hasDocument }),
        separator,
        command("Close Tab", () => requestCloseTabs([activeTab]), { shortcut: "Mod+W", disabled: !hasDocument && tabs.length === 1 }),
        command("Close Window", () => void requestWindowClose(), { shortcut: "Mod+Q" })
      ]
    },
    {
      label: "Edit",
      items: [
        command("Undo", edit("undo"), { shortcut: "Mod+Z", disabled: !showSource }),
        command("Redo", edit("redo"), { shortcut: "Mod+Shift+Z", disabled: !showSource }),
        separator,
        command("Cut", edit("cut"), { shortcut: "Mod+X", disabled: !showSource }),
        command("Copy", edit("copy"), { shortcut: "Mod+C", disabled: !hasDocument }),
        command("Select All", edit("selectAll"), { shortcut: "Mod+A", disabled: !hasDocument }),
        command("Copy Entire Document", () => void copyDocument(), { disabled: !hasDocument }),
        separator,
        command("Find...", focusSearch, { shortcut: "Mod+F", disabled: !hasDocument }),
        command("Find Next", () => stepMatch(1), { shortcut: "F3", disabled: matchCount === 0 }),
        command("Find Previous", () => stepMatch(-1), { shortcut: "Shift+F3", disabled: matchCount === 0 }),
        separator,
        command("Preferences...", () => openPreferences(), { shortcut: "Mod+," })
      ]
    },
    {
      label: "View",
      items: [
        command("Reader", () => changeMode("reader"), { shortcut: "Mod+1", checked: mode === "reader", radio: true, disabled: !hasDocument }),
        command("Split", () => changeMode("split"), { shortcut: "Mod+2", checked: mode === "split", radio: true, disabled: !hasDocument }),
        command("Source", () => changeMode("source"), { shortcut: "Mod+3", checked: mode === "source", radio: true, disabled: !hasDocument }),
        separator,
        command("Outline", () => updateSettings({ outlineOpen: !settings.outlineOpen }), { shortcut: "Mod+Shift+O", checked: settings.outlineOpen }),
        command("Wrap Source Lines", () => updateSettings({ wordWrap: !settings.wordWrap }), { shortcut: "Alt+Z", checked: settings.wordWrap }),
        command("Wrap Code Blocks", () => updateSettings({ codeWrap: !settings.codeWrap }), { checked: settings.codeWrap }),
        command("Sync Scrolling", () => updateSettings({ syncScroll: !settings.syncScroll }), { checked: settings.syncScroll }),
        separator,
        command("Zoom In", () => changeZoom(1), { shortcut: "Mod+Plus" }),
        command("Zoom Out", () => changeZoom(-1), { shortcut: "Mod+Minus" }),
        command("Actual Size", () => changeZoom(0), { shortcut: "Mod+0" }),
        separator,
        {
          type: "submenu",
          label: "Page Width",
          items: pageWidthLabels.map(({ value, label }) => command(label, () => updateSettings({ pageWidth: value }), {
            checked: settings.pageWidth === value, radio: true
          }))
        },
        { type: "submenu", label: "Theme", items: themeItems },
        separator,
        command("Full Screen", () => void toggleFullscreenWindow().catch(() => undefined), { shortcut: "F11", checked: frame.fullscreen })
      ]
    },
    {
      label: "Help",
      items: [
        command("Keyboard Shortcuts", () => setShortcutsOpen(true)),
        command("Check for Updates...", () => {
          openPreferences("about");
          void handleCheckForUpdates();
        }),
        separator,
        command("Release Notes", () => void openWebPage(RELEASES_URL)),
        command("Report an Issue", () => void openWebPage(ISSUES_URL)),
        separator,
        command("About mdview", () => openPreferences("about"))
      ]
    }
  ];

  async function copyDocument() {
    notify(await copyText(currentTab().markdown) ? "Document copied as Markdown." : "Could not copy the document.");
  }

  function openTabMenu(tab: MarkdownTab, x: number, y: number) {
    const index = tabs.findIndex((candidate) => candidate.id === tab.id);
    const others = tabs.filter((candidate) => candidate.id !== tab.id);
    const right = tabs.slice(index + 1);
    setContextMenu({
      x, y, label: `${tab.name} tab`, items: [
        command("Close", () => requestCloseTabs([tab]), { shortcut: "Mod+W" }),
        command("Close Others", () => requestCloseTabs(others), { disabled: others.length === 0 }),
        command("Close to the Right", () => requestCloseTabs(right), { disabled: right.length === 0 }),
        separator,
        command("Move to New Window", () => void detachTabToWindow(tab), { disabled: !tab.path }),
        command("Copy File Path", () => void copyText(tab.path ?? ""), { disabled: !tab.path })
      ]
    });
  }

  function openPreviewMenu({ x, y, href, selection }: PreviewMenuRequest) {
    setContextMenu({
      x, y, label: "Document", items: [
        command("Copy", () => void copyText(selection), { shortcut: "Mod+C", disabled: !selection }),
        ...(href ? [command("Copy Link Address", () => void copyText(href))] : []),
        command("Select All", edit("selectAll"), { shortcut: "Mod+A" }),
        separator,
        command("Find...", focusSearch, { shortcut: "Mod+F" }),
        command("Edit in Split View", () => changeMode("split"), { shortcut: "Mod+2", disabled: mode === "split" }),
        separator,
        command("Print or Export PDF...", requestPrint, { shortcut: "Mod+P" })
      ]
    });
  }

  const dialogOpen = preferences !== null || shortcutsOpen || pendingAction !== null || overwrite !== null;
  const onKeyDownRef = useRef<(event: KeyboardEvent) => void>(() => undefined);
  onKeyDownRef.current = (event) => {
    // The WebView's own reload would drop every tab, with or without a dialog open.
    if (event.key === "F5" || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "r")) event.preventDefault();
    else if (event.defaultPrevented) return;
    if (dialogOpen) return;
    const run = (action: () => void) => {
      event.preventDefault();
      action();
    };
    const key = event.key.toLowerCase();
    const mod = platform === "mac" ? event.metaKey : event.ctrlKey;

    if (event.ctrlKey && event.code === "Tab") return run(() => stepTab(event.shiftKey ? -1 : 1));
    if (event.altKey && !mod && event.code === "KeyZ") return run(() => updateSettings({ wordWrap: !settings.wordWrap }));
    if (key === "f3") return run(() => stepMatch(event.shiftKey ? -1 : 1));
    if (key === "f5") return run(handleReload);
    if (key === "f11") return run(() => void toggleFullscreenWindow().catch(() => undefined));
    if (!mod || event.altKey) return;

    // WebKitGTK leaves undo to the application; the other WebViews bind it themselves.
    if (platform === "linux" && document.activeElement instanceof HTMLTextAreaElement && (key === "z" || (key === "y" && !event.shiftKey))) {
      return run(edit(key === "y" || event.shiftKey ? "redo" : "undo"));
    }
    if (event.shiftKey) {
      if (key === "s") run(() => void saveTab(activeTab.id, true));
      else if (key === "o") run(() => updateSettings({ outlineOpen: !settings.outlineOpen }));
      else if (key === "+" || event.code === "Equal") run(() => changeZoom(1));
      else if (key === "r") run(handleReload);
      return;
    }
    switch (key) {
      case "n": case "t": return run(handleNewFile);
      case "o": return run(() => void handleOpen());
      case "s": return run(() => void saveTab(activeTab.id));
      case "p": return run(() => { if (hasDocument) requestPrint(); });
      case "w": return run(() => {
        if (hasDocument || tabs.length > 1) requestCloseTabs([activeTab]);
        else void requestWindowClose();
      });
      case "q": return run(() => void requestWindowClose());
      case "r": return run(handleReload);
      case "f": return run(() => { if (hasDocument) focusSearch(); });
      case "g": return run(() => stepMatch(1));
      case "1": return run(() => changeMode("reader"));
      case "2": return run(() => changeMode("split"));
      case "3": return run(() => changeMode("source"));
      case "=": case "+": return run(() => changeZoom(1));
      case "-": return run(() => changeZoom(-1));
      case "0": return run(() => changeZoom(0));
      case ",": return run(() => openPreferences());
      default:
    }
  };
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => onKeyDownRef.current(event);
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // ---- Interface -----------------------------------------------------------

  const previewProps = {
    renderState,
    filePath: activeTab.path,
    theme,
    searchQuery,
    allowRemoteImages: settings.allowRemoteImages
  };

  return (
    <main className={`app-shell${dropActive ? " is-drop-target" : ""}`}>
      <WindowTitleBar
        dirty={activeTab.dirty}
        fileName={hasDocument ? activeTab.name : "mdview"}
        folder={activeTab.path ? folderLabel(activeTab.path) : null}
        maximized={frame.maximized || frame.fullscreen}
        menus={menus}
        resizeHandles={platform === "mac"}
      />

      <Toolbar
        activeMatch={currentMatch}
        hasDocument={hasDocument}
        matchCount={matchCount}
        mode={mode}
        onModeChange={changeMode}
        onNewFile={handleNewFile}
        onOpen={() => void handleOpen()}
        onOpenSettings={() => openPreferences()}
        onPrint={requestPrint}
        onQueryChange={changeQuery}
        onSave={() => void saveTab(activeTab.id)}
        onSaveAs={() => void saveTab(activeTab.id, true)}
        onStepMatch={stepMatch}
        onToggleOutline={() => updateSettings({ outlineOpen: !settings.outlineOpen })}
        outlineOpen={settings.outlineOpen}
        query={searchQuery}
        searchInputRef={searchInputRef}
        theme={settings.theme}
        themeItems={themeItems}
      />

      <TabStrip
        activeTabId={activeTab.id}
        onClose={(tab) => requestCloseTabs([tab])}
        onDetach={(tab) => void detachTabToWindow(tab)}
        onMenu={openTabMenu}
        onMove={moveTab}
        onNew={handleNewFile}
        onSelect={selectTab}
        tabs={tabs}
      />

      <div className="status-stack">
        {activeTab.warning ? <div className="document-warning" role="alert">{activeTab.warning}</div> : null}
      </div>

      <section
        className={`workspace mode-${mode}`}
        data-code-wrap={settings.codeWrap ? "on" : "off"}
        data-empty={!hasDocument}
        data-page-width={settings.pageWidth}
        style={{ "--doc-zoom": settings.documentZoom / 100 } as React.CSSProperties}
      >
        {!hasDocument ? (
          <HomeScreen
            onClearRecent={() => updateSettings({ recentFiles: [] })}
            onNew={handleNewFile}
            onOpen={() => void handleOpen()}
            onOpenRecent={(path) => void openAndReport(path)}
            onRemoveRecent={(path, x, y) => setContextMenu({
              x, y, label: getMarkdownFileName(path), items: [
                command("Open", () => void openAndReport(path)),
                command("Copy File Path", () => void copyText(path)),
                separator,
                command("Remove from Recent Files", () => forgetRecent(path))
              ]
            })}
            recentFiles={settings.recentFiles}
            version={versionLabel}
          />
        ) : null}

        {hasDocument && settings.outlineOpen && (
          <OutlinePanel
            activeHeadingId={activeHeadingId}
            headings={headings}
            onClose={() => updateSettings({ outlineOpen: false })}
            onNavigate={(heading) => {
              if (mode === "source") changeMode("split");
              setPendingHeadingNavigation({ tabId: activeTab.id, heading });
            }}
            overlay={narrow}
          />
        )}

        {showSource && (
          <SourceEditor
            activeMatch={mode === "source" ? currentMatch : -1}
            key={activeTab.id}
            revision={activeTab.revision}
            onCaret={setCaret}
            onChange={(markdown) => updateTab(activeTab.id, (tab) => editTab(tab, markdown))}
            onDragOver={(event) => {
              if (!event.dataTransfer.types.includes("Files")) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = "copy";
            }}
            onDrop={(event) => {
              const files = Array.from(event.dataTransfer.files);
              if (files.length === 0) return;
              event.preventDefault();
              void attachFiles(files, "drop");
            }}
            onPaste={(event) => {
              const images = Array.from(event.clipboardData.files).filter((file) => file.type.startsWith("image/"));
              if (images.length === 0) return;
              event.preventDefault();
              void attachFiles(images, "paste");
            }}
            onScroll={() => {
              rememberScroll("source", sourceScrollRef.current?.scrollTop ?? 0);
              onSourceScroll();
            }}
            ref={editorRef}
            scrollerRef={sourceScrollRef}
            searchQuery={searchQuery}
            value={activeTab.markdown}
            wordWrap={settings.wordWrap}
          />
        )}

        {showPreview && (
          <div
            className="preview-scroll"
            onScroll={(event) => {
              rememberScroll("preview", event.currentTarget.scrollTop);
              onPreviewScroll();
            }}
            ref={previewRef}
          >
            <Preview
              {...previewProps}
              activeMatch={currentMatch}
              onHeadingActive={setActiveHeadingId}
              onHeadingNavigationComplete={completeHeadingNavigation}
              onMatchCount={setPreviewMatches}
              onMenu={openPreviewMenu}
              onNotice={showNotice}
              onOpenLocalLink={(path, heading) => void handleOpenLocalLink(path, heading)}
              onOpenWikilink={(target, heading) => void handleOpenWikilink(target, heading)}
              onToggleTask={(line) => void handleToggleTask(line)}
              scrollToHeading={headingNavigation?.heading}
            />
          </div>
        )}

        {hasDocument && printRequest > 0 && (
          <div aria-hidden="true" className="print-page" data-theme="light" ref={printRef}>
            <Preview {...previewProps} searchQuery="" theme="light" />
          </div>
        )}
      </section>

      {hasDocument ? (
        <StatusBar
          caret={caret}
          mode={mode}
          onToggleSync={() => updateSettings({ syncScroll: !settings.syncScroll })}
          onToggleWrap={() => updateSettings({ wordWrap: !settings.wordWrap })}
          onZoomIn={() => changeZoom(1)}
          onZoomOut={() => changeZoom(-1)}
          onZoomReset={() => changeZoom(0)}
          saving={savingTabId === activeTab.id}
          syncScroll={settings.syncScroll}
          tab={activeTab}
          wordWrap={settings.wordWrap}
          zoom={settings.documentZoom}
        />
      ) : null}

      <Toast notice={notice} onDismiss={dismissNotice} />
      {contextMenu ? <ContextMenu {...contextMenu} key={`${contextMenu.x}:${contextMenu.y}`} onClose={() => setContextMenu(null)} /> : null}

      {preferences ? (
        <PreferencesDialog
          onChange={updateSettings}
          onCheckForUpdates={() => void handleCheckForUpdates()}
          onClose={() => setPreferences(null)}
          onInstallUpdate={() => void handleInstallUpdate()}
          onOpenReleases={() => void openWebPage(RELEASES_URL)}
          onSectionChange={setPreferences}
          section={preferences}
          settings={settings}
          update={updateState}
          version={versionLabel}
        />
      ) : null}
      {shortcutsOpen ? <ShortcutsDialog onClose={() => setShortcutsOpen(false)} /> : null}
      {pendingAction ? (
        <ConfirmDialog
          description={pendingAction.description}
          discardLabel={pendingAction.discardLabel}
          onCancel={() => setPendingAction(null)}
          onDiscard={() => void finishPendingAction(false)}
          onSave={() => void finishPendingAction(true)}
          saving={isResolvingPendingAction}
        />
      ) : null}
      {overwrite ? (
        <OverwriteDialog
          key={overwrite.reason}
          name={overwrite.name}
          reason={overwrite.reason}
          onAnswer={(replace) => {
            setOverwrite(null);
            overwrite.resolve(replace);
          }}
        />
      ) : null}
    </main>
  );
}
