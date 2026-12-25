import type { ThemePreference } from "../types";

export type ResolvedTheme = Exclude<ThemePreference, "system">;

export const themes: ReadonlyArray<{ value: ThemePreference; label: string; tone: "auto" | "light" | "dark" }> = [
  { value: "system", label: "System", tone: "auto" },
  { value: "light", label: "Quartz", tone: "light" },
  { value: "paper", label: "Paper", tone: "light" },
  { value: "dark", label: "Graphite", tone: "dark" },
  { value: "midnight", label: "Midnight", tone: "dark" },
  { value: "nordic", label: "Nordic", tone: "dark" },
  { value: "sage", label: "Sage", tone: "dark" },
  { value: "velvet", label: "Velvet", tone: "dark" },
  { value: "crimson", label: "Crimson", tone: "dark" }
];

export function resolveTheme(preference: ThemePreference, systemDark: boolean): ResolvedTheme {
  return preference === "system" ? (systemDark ? "dark" : "light") : preference;
}

export function themeLabel(preference: ThemePreference): string {
  return themes.find((theme) => theme.value === preference)?.label ?? "System";
}
