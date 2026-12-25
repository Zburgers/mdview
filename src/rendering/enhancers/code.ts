import { copyText } from "../../lib/clipboard";

const COPIED_MS = 1800;

export function enhanceCodeBlocks(root: HTMLElement): () => void {
  const cleanups: Array<() => void> = [];

  root.querySelectorAll<HTMLElement>("pre > code:not(.language-mermaid):not([data-language=\"mermaid\"])").forEach((code) => {
    const pre = code.parentElement;
    if (!pre || pre.parentElement?.classList.contains("code-frame")) return;

    const detected = Array.from(code.classList)
      .find((name) => name.startsWith("language-"))
      ?.slice("language-".length);
    const language = code.dataset.language || (detected === "plaintext" ? "" : detected) || "text";
    const frame = document.createElement("div");
    const toolbar = document.createElement("div");
    const badge = document.createElement("span");
    const wrap = document.createElement("button");
    const copy = document.createElement("button");
    const status = document.createElement("span");
    frame.className = "code-frame";
    toolbar.className = "code-toolbar";
    badge.className = "code-language";
    badge.textContent = language;
    wrap.className = "code-wrap";
    wrap.type = "button";
    wrap.textContent = "Wrap";
    wrap.setAttribute("aria-label", `Toggle line wrapping for ${language} code`);
    copy.className = "code-copy";
    copy.type = "button";
    copy.textContent = "Copy";
    copy.setAttribute("aria-label", `Copy ${language} code`);
    status.className = "code-copy-status";
    status.setAttribute("aria-live", "polite");
    toolbar.append(badge, status, wrap, copy);
    pre.replaceWith(frame);
    frame.append(toolbar, pre);

    let resetTimer: ReturnType<typeof setTimeout> | undefined;
    const onWrap = () => {
      // The document setting is the default; a click overrides it for this block.
      const wrapped = getComputedStyle(pre).whiteSpace !== "pre";
      frame.dataset.wrap = wrapped ? "off" : "on";
    };
    const onCopy = () => {
      void copyText(code.textContent ?? "").then((copied) => {
        if (!root.contains(copy)) return;
        status.textContent = copied ? "Copied." : "Could not copy code.";
        clearTimeout(resetTimer);
        resetTimer = setTimeout(() => { status.textContent = ""; }, COPIED_MS);
      });
    };
    wrap.addEventListener("click", onWrap);
    copy.addEventListener("click", onCopy);
    cleanups.push(() => {
      wrap.removeEventListener("click", onWrap);
      copy.removeEventListener("click", onCopy);
      clearTimeout(resetTimer);
    });
  });

  return () => cleanups.forEach((cleanup) => cleanup());
}
