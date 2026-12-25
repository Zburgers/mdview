import type { AppSettings } from "../types";
import { themes } from "./themes";

export const defaultSettings: AppSettings = {
  theme: "system",
  viewMode: "reader",
  recentFiles: [],
  syncScroll: true,
  trustedHtml: false,
  allowRemoteImages: false,
  wordWrap: true,
  codeWrap: true,
  pageWidth: "standard",
  documentZoom: 100,
  interfaceSize: "default",
  outlineOpen: false
};

export const zoomSteps = [50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300] as const;

export function stepZoom(current: number, direction: 1 | -1): number {
  const next = direction > 0
    ? zoomSteps.find((step) => step > current)
    : [...zoomSteps].reverse().find((step) => step < current);
  return next ?? current;
}

/** settings.json can be edited by hand, so unknown values fall back instead of breaking the interface. */
export function normalizeSettings(loaded: Partial<AppSettings>): AppSettings {
  const merged = { ...defaultSettings, ...loaded };
  const oneOf = <T extends string>(value: T, allowed: readonly T[], fallback: T) => allowed.includes(value) ? value : fallback;
  const zoom = Number(merged.documentZoom);
  return {
    ...merged,
    theme: oneOf(merged.theme, themes.map((theme) => theme.value), defaultSettings.theme),
    viewMode: oneOf(merged.viewMode, ["reader", "split", "source"], defaultSettings.viewMode),
    pageWidth: oneOf(merged.pageWidth, ["narrow", "standard", "wide", "full"], defaultSettings.pageWidth),
    interfaceSize: oneOf(merged.interfaceSize, ["compact", "default", "large"], defaultSettings.interfaceSize),
    documentZoom: Number.isFinite(zoom) ? Math.min(300, Math.max(50, Math.round(zoom))) : defaultSettings.documentZoom
  };
}
