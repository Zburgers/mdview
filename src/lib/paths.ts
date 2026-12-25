/** The containing folder, with the home directory shortened and network mounts named by host. */
export function folderLabel(path: string): string {
  const normalized = path.replaceAll("\\", "/");
  const folder = normalized.slice(0, Math.max(0, normalized.lastIndexOf("/"))) || "/";
  const mount = /^\/run\/user\/\d+\/gvfs\/([a-z]+):(?:host=)?([^,/]+)[^/]*(.*)$/.exec(folder);
  if (mount) return `${mount[2]}: ${mount[3] || "/"}`;
  return folder
    .replace(/^\/(?:home|Users)\/[^/]+/, "~")
    .replace(/^([A-Za-z]:)?\/Users\/[^/]+/, "~");
}

export function normalizeFilePath(path: string): string {
  const normalized = path.replaceAll("\\", "/");
  const prefix = normalized.startsWith("//") ? "//" : normalized.startsWith("/") ? "/" : "";
  const resolved: string[] = [];

  for (const part of normalized.slice(prefix.length).split("/")) {
    if (!part || part === ".") continue;
    if (part === ".." && resolved.length > 0 && resolved.at(-1) !== "..") {
      resolved.pop();
    } else if (part !== ".." || !prefix) {
      resolved.push(part);
    }
  }

  const result = `${prefix}${resolved.join("/")}`;
  return /^[a-z]:\//i.test(result) || result.startsWith("//") ? result.toLowerCase() : result;
}
