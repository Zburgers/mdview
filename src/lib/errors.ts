/** Tauri commands reject with plain strings, so `instanceof Error` alone hides the real reason. */
export function errorMessage(cause: unknown, fallback: string): string {
  if (typeof cause === "string" && cause.trim()) return cause;
  if (cause instanceof Error && cause.message) return cause.message;
  if (typeof cause === "object" && cause !== null && "message" in cause && typeof cause.message === "string") {
    return cause.message || fallback;
  }
  return fallback;
}
