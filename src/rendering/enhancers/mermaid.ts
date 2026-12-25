import { createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { DiagramViewer } from "../../components/DiagramViewer";
import { containsRemoteResourceReference, sanitizeMermaidSvg } from "../../lib/markdown";
import { mermaidThemeVariables } from "./mermaidTheme";

let nextDiagramId = 0;
const MERMAID_LOAD_TIMEOUT_MS = 10_000;
const MAX_CACHED_DIAGRAMS = 100;
const DIAGRAMS = "pre > code.language-mermaid, .mermaid-host[data-mermaid-source]";

// Only sanitized SVG is stored. Without this, every pause while typing in split
// view would tear down and redraw each diagram in the document.
const renderedDiagrams = new Map<string, string>();

type MermaidModuleLoader = () => Promise<typeof import("mermaid")>;

export function clearDiagramCache(): void {
  renderedDiagrams.clear();
}

export function enhanceMermaid(
  root: HTMLElement,
  theme: string,
  allowRemoteImages = false,
  loadMermaid: MermaidModuleLoader = () => import("mermaid")
): () => void {
  let cancelled = false;
  const viewers: Array<{ root: Root; container: HTMLElement }> = [];
  const cacheKey = (source: string) => JSON.stringify([theme, allowRemoteImages, source]);

  showCachedDiagrams();
  void renderDiagrams();

  // Every mount gets its own container. React unmounts late, and reusing the
  // host let the old viewer's cleanup erase the diagram that replaced it.
  function mount(host: HTMLElement, props: Parameters<typeof DiagramViewer>[0], placeholder = "") {
    const container = document.createElement("div");
    container.innerHTML = placeholder;
    host.replaceChildren(container);
    const viewer = createRoot(container);
    viewers.push({ root: viewer, container });
    viewer.render(createElement(DiagramViewer, props));
    host.dataset.mermaidState = props.error ? "error" : "ready";
  }

  function showCachedDiagrams() {
    for (const block of root.querySelectorAll<HTMLElement>(DIAGRAMS)) {
      const source = sourceOf(block);
      const sanitizedSvg = renderedDiagrams.get(cacheKey(source));
      if (!sanitizedSvg) continue;
      const host = hostFor(block, source);
      // Shown until React commits, so a cached diagram never blinks out.
      mount(host, { sanitizedSvg, source }, `<div class="diagram-viewer"><div class="diagram-viewer-content">${sanitizedSvg}</div></div>`);
    }
  }

  function pendingDiagrams(): HTMLElement[] {
    return Array.from(root.querySelectorAll<HTMLElement>(DIAGRAMS))
      .filter((block) => block.dataset.mermaidState === undefined);
  }

  async function renderDiagrams() {
    if (pendingDiagrams().length === 0) return;
    let loadTimeout: ReturnType<typeof setTimeout> | undefined;
    let mermaid: (typeof import("mermaid"))["default"];
    try {
      const module = await Promise.race([
        loadMermaid(),
        new Promise<never>((_, reject) => {
          loadTimeout = setTimeout(() => reject(new Error("Mermaid renderer load timed out.")), MERMAID_LOAD_TIMEOUT_MS);
        })
      ]);
      mermaid = module.default;
    } catch {
      if (cancelled) return;
      for (const block of pendingDiagrams()) {
        const source = sourceOf(block);
        mount(hostFor(block, source), { sanitizedSvg: "", source, error: "Mermaid renderer could not be loaded." });
      }
      return;
    } finally {
      if (loadTimeout !== undefined) clearTimeout(loadTimeout);
    }
    if (cancelled) return;
    const secure = mermaid.mermaidAPI.getConfig().secure ?? [];
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      htmlLabels: false,
      suppressErrorRendering: true,
      secure: Array.from(new Set([...secure, "htmlLabels"])),
      sankey: { prefix: " " },
      xyChart: { xAxis: { labelPadding: 10 } },
      theme: "base",
      themeVariables: mermaidThemeVariables(root)
    });

    // Read the live subtree after the asynchronous module load. React may have
    // replaced the previous HTML while the chunk was resolving.
    for (const block of pendingDiagrams()) {
      if (cancelled || !root.contains(block)) continue;
      const source = sourceOf(block);
      const host = hostFor(block, source);

      if (!allowRemoteImages && containsRemoteResourceReference(source)) {
        mount(host, { sanitizedSvg: "", source, error: "Remote resources in this Mermaid diagram were blocked." });
        continue;
      }

      const id = `mdview-mermaid-${nextDiagramId++}`;
      try {
        const { svg } = await mermaid.render(id, source);
        if (cancelled || !root.contains(host)) continue;
        const sanitizedSvg = sanitizeMermaidSvg(svg, { allowRemoteImages });
        if (sanitizedSvg) remember(cacheKey(source), sanitizedSvg);
        mount(host, sanitizedSvg
          ? { sanitizedSvg, source }
          : { sanitizedSvg: "", source, error: "Mermaid produced invalid SVG." });
      } catch (cause: unknown) {
        if (!cancelled && root.contains(host)) {
          mount(host, {
            sanitizedSvg: "",
            source,
            error: cause instanceof Error ? cause.message : "Mermaid diagram failed."
          });
        }
      } finally {
        // Mermaid leaves its measuring element in <body> when a diagram fails.
        document.getElementById(`d${id}`)?.remove();
      }
    }
  }

  return () => {
    cancelled = true;
    viewers.forEach(({ root: viewer, container }) => {
      // Leave a still copy behind so the page keeps its height, and the reader
      // their place, until the diagram is drawn again.
      container.replaceWith(container.cloneNode(true));
      // The container is detached, so this can wait until React is idle.
      setTimeout(() => viewer.unmount());
    });
    root.querySelectorAll<HTMLElement>(".mermaid-host").forEach((host) => { delete host.dataset.mermaidState; });
  };
}

function sourceOf(block: HTMLElement): string {
  return block.dataset.mermaidSource ?? block.textContent ?? "";
}

function hostFor(block: HTMLElement, source: string): HTMLElement {
  if (block.tagName.toLowerCase() !== "code") return block;
  const host = document.createElement("div");
  host.className = "mermaid-host";
  host.dataset.mermaidSource = source;
  block.parentElement?.replaceWith(host);
  return host;
}

function remember(key: string, svg: string): void {
  if (renderedDiagrams.size >= MAX_CACHED_DIAGRAMS) {
    const oldest = renderedDiagrams.keys().next().value;
    if (oldest !== undefined) renderedDiagrams.delete(oldest);
  }
  renderedDiagrams.set(key, svg);
}
