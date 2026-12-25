export type Platform = "mac" | "windows" | "linux";

export function detectPlatform(userAgent = navigator.userAgent): Platform {
  if (/Mac OS X|Macintosh/i.test(userAgent)) return "mac";
  if (/Windows/i.test(userAgent)) return "windows";
  return "linux";
}

const macSymbols: Record<string, string> = { Mod: "⌘", Shift: "⇧", Alt: "⌥", Ctrl: "⌃" };

/** Turns "Mod+Shift+S" into "Ctrl+Shift+S", or "⇧⌘S" on macOS. */
export function formatShortcut(shortcut: string, platform: Platform = detectPlatform()): string {
  const parts = shortcut.split("+").map((part) => part === "Plus" ? "+" : part === "Minus" ? "−" : part);
  if (platform !== "mac") return parts.map((part) => part === "Mod" ? "Ctrl" : part).join("+");
  const order = ["Ctrl", "Alt", "Shift", "Mod"];
  const modifiers = order.filter((name) => parts.includes(name)).map((name) => macSymbols[name]);
  return modifiers.join("") + parts.filter((part) => !order.includes(part)).join("");
}
