import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { ask, message } from "@tauri-apps/plugin-dialog";
import { activateMatch, highlightText } from "../lib/highlight";
import { classifyHref } from "../lib/links";
import { enhanceCodeBlocks } from "../rendering/enhancers/code";
import { enhanceMarkdownImages, prepareMarkdownImageSources } from "../rendering/enhancers/resources";
import { enhanceMermaid } from "../rendering/enhancers/mermaid";
import { enhanceTables } from "../rendering/enhancers/tables";
import type { HeadingEntry, RenderResult } from "../rendering/types";
import type { MarkdownRenderState } from "../rendering/useMarkdownRender";
import { ImageLightbox } from "./ImageLightbox";

export type PreviewMenuRequest = { x: number; y: number; href: string | null; selection: string };

type PreviewProps = {
  renderState: MarkdownRenderState;
  filePath: string | null;
  /** Resolved theme name. Diagrams are drawn again when it changes. */
  theme: string;
  searchQuery: string;
  activeMatch?: number;
  allowRemoteImages?: boolean;
  onMatchCount?: (count: number) => void;
  onToggleTask?: (line: number) => void;
  onOpenWikilink?: (target: string, heading?: string) => void;
  onOpenLocalLink?: (path: string, heading?: string) => void;
  onHeadingActive?: (headingId: string | null) => void;
  onNotice?: (text: string) => void;
  onMenu?: (request: PreviewMenuRequest) => void;
  scrollToHeading?: string;
  onHeadingNavigationComplete?: () => void;
};

function normalizeHeading(value: string): string {
  return value.normalize("NFKC").trim().toLocaleLowerCase().replace(/\s+/g, " ");
}

function decodeFragment(value: string): string {
  try { return decodeURIComponent(value); } catch { return value; }
}

function findHeading(headings: readonly HeadingEntry[], value: string): HeadingEntry | undefined {
  const decoded = decodeFragment(value);
  return headings.find((heading) => heading.id === value || heading.id === decoded)
    ?? headings.find((heading) => normalizeHeading(heading.text) === normalizeHeading(decoded));
}

/** Finds a heading, a footnote, or an author's own `<a name>` anchor, in that order. */
function findTarget(root: HTMLElement, headings: readonly HeadingEntry[], value: string): HTMLElement | null {
  const decoded = decodeFragment(value);
  if (decoded === "" || decoded === "top") return root;
  const heading = findHeading(headings, value);
  if (heading) return headingElements(root).find((candidate) => candidate.id === heading.id) ?? null;
  return Array.from(root.querySelectorAll<HTMLElement>("[data-anchor], [id]")).find((element) => (
    element.dataset.anchor === decoded || element.id === value || element.id === decoded
  )) ?? null;
}

function headingElements(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>("h1, h2, h3, h4, h5, h6"));
}

function scrollToTarget(root: HTMLElement, headings: readonly HeadingEntry[], value: string): boolean {
  const target = findTarget(root, headings, value);
  for (let details = target?.closest("details"); details; details = details.parentElement?.closest("details")) details.open = true;
  target?.scrollIntoView({ block: "start" });
  return target !== null;
}

export function Preview({
  renderState,
  filePath,
  theme,
  searchQuery,
  activeMatch = 0,
  allowRemoteImages = false,
  onMatchCount,
  onToggleTask,
  onOpenWikilink,
  onOpenLocalLink,
  onHeadingActive,
  onNotice,
  onMenu,
  scrollToHeading: pendingHeading,
  onHeadingNavigationComplete
}: PreviewProps) {
  const containerRef = useRef<HTMLElement>(null);
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null);
  const result: RenderResult | null = renderState.status === "success" ? renderState.result : null;
  const html = useMemo(() => result ? prepareMarkdownImageSources(result.html) : "", [result]);
  const htmlContent = useMemo(() => ({ __html: html }), [html]);
  const enhancementKey = result ? html : null;

  // Layout effects finish before the browser paints, so new HTML never shows
  // for a frame without its frames, images, and diagrams.
  useLayoutEffect(() => {
    const root = containerRef.current;
    if (!root || !result) return;
    return enhanceMarkdownImages(root, filePath, allowRemoteImages);
  }, [allowRemoteImages, filePath, html, result]);

  useLayoutEffect(() => {
    const root = containerRef.current;
    if (!root || enhancementKey === null) return;
    enhanceTables(root);
    return enhanceCodeBlocks(root);
  }, [enhancementKey]);

  useLayoutEffect(() => {
    const root = containerRef.current;
    if (!root || enhancementKey === null) return;
    return enhanceMermaid(root, theme, allowRemoteImages);
  }, [allowRemoteImages, enhancementKey, theme]);

  useLayoutEffect(() => {
    const root = containerRef.current;
    if (!root || !result) return;
    const taskCheckboxes = root.querySelectorAll<HTMLInputElement>("li.task-list-item input[type=\"checkbox\"]");
    taskCheckboxes.forEach((checkbox) => {
      checkbox.removeAttribute("disabled");
      if (!checkbox.hasAttribute("aria-label")) {
        checkbox.setAttribute("aria-label", checkbox.closest("li")?.textContent?.trim().slice(0, 120) || "Task");
      }
    });
    const onChange = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement) || !target.matches("li.task-list-item input[type=\"checkbox\"]")) return;
      const line = Number.parseInt(target.getAttribute("data-line") ?? "", 10);
      if (Number.isFinite(line)) onToggleTask?.(line);
    };
    root.addEventListener("change", onChange);
    return () => root.removeEventListener("change", onChange);
  }, [html, onToggleTask, result]);

  useEffect(() => {
    const root = containerRef.current;
    if (!root || !result) return;
    onMatchCount?.(highlightText(root, searchQuery));
  }, [html, onMatchCount, result, searchQuery]);

  useEffect(() => {
    const root = containerRef.current;
    if (root && result && searchQuery.trim()) activateMatch(root, activeMatch);
    // Typing re-renders the preview; only a new query or step should scroll it.
  }, [activeMatch, searchQuery]);

  useEffect(() => {
    const root = containerRef.current;
    if (!root || !result || !pendingHeading) return;
    if (!scrollToTarget(root, result.headings, pendingHeading)) {
      onNotice?.(`This document has no section named "${decodeFragment(pendingHeading)}".`);
    }
    onHeadingNavigationComplete?.();
  }, [html, onHeadingNavigationComplete, onNotice, pendingHeading, result]);

  useEffect(() => {
    const root = containerRef.current;
    const scroller = root?.parentElement;
    if (!root || !scroller || !result || !onHeadingActive) return;
    const elements = headingElements(root).filter((element) => element.id && element.id !== "footnote-label");
    let frame = 0;
    const update = () => {
      frame = 0;
      const line = scroller.getBoundingClientRect().top + 96;
      const atEnd = scroller.scrollTop > 0 && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2;
      let active: string | null = elements[0]?.id ?? null;
      for (const element of elements) {
        if (!atEnd && element.getBoundingClientRect().top > line) break;
        active = element.id;
      }
      onHeadingActive(active);
    };
    const onScroll = () => { frame ||= requestAnimationFrame(update); };
    update();
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      scroller.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [html, onHeadingActive, result]);

  async function handleLink(anchor: Element): Promise<void> {
    const href = anchor.getAttribute("href") ?? "";
    if (anchor.classList.contains("wikilink")) {
      const target = anchor.getAttribute("data-wikilink") ?? href.replace(/^#wikilink-/, "");
      const heading = anchor.getAttribute("data-heading") ?? undefined;
      if (onOpenWikilink) {
        onOpenWikilink(target, heading);
        return;
      }
    }

    const classified = classifyHref(href);
    if (classified.kind === "external") {
      try {
        if (await ask(`Open this link in your default browser?\n\n${classified.href}`, {
          title: "Open external link?", kind: "warning"
        })) await openUrl(classified.href);
      } catch (cause: unknown) {
        const detail = cause instanceof Error ? cause.message : String(cause);
        await message(`mdview could not open this link.\n\n${detail}`, { title: "Could not open link", kind: "error" });
      }
      return;
    }

    if (classified.kind === "anchor") {
      const fragment = classified.href.slice(1);
      if (containerRef.current && result && !scrollToTarget(containerRef.current, result.headings, fragment)) {
        onNotice?.(`This document has no section named "${decodeFragment(fragment)}".`);
      }
      return;
    }

    if (classified.kind === "local") {
      onOpenLocalLink?.(classified.path, classified.heading);
      return;
    }

    if (classified.kind === "file") {
      await message("Local file links are not opened automatically from rendered Markdown. Use mdview's Open command to choose the file explicitly.", {
        title: "Local link blocked", kind: "warning"
      });
      return;
    }

    const hasProtocol = /^[a-z][a-z\d+.-]*:/i.test(classified.href.trim());
    await message(hasProtocol
      ? "mdview blocked this link because its protocol is not permitted."
      : "mdview opens linked Markdown and text files that sit relative to this document. This link points to something else.", {
      title: "Link blocked", kind: "warning"
    });
  }

  function interceptLinkEvent(event: React.MouseEvent<HTMLElement>): Element | null {
    const anchor = (event.target as Element).closest("a[href]");
    if (!anchor) return null;
    event.preventDefault();
    event.stopPropagation();
    return anchor;
  }

  if (renderState.status === "error") return <pre className="render-error" role="alert">{renderState.error}</pre>;
  if (renderState.status === "loading") return <article className="preview markdown-body is-loading" aria-busy="true"><p>Rendering Markdown…</p></article>;

  return (
    <>
      <article
        className="preview markdown-body"
        ref={containerRef}
        onClick={(event) => {
          const anchor = interceptLinkEvent(event);
          if (anchor) {
            void handleLink(anchor);
            return;
          }
          const image = (event.target as Element).closest<HTMLImageElement>("img");
          if (image?.dataset.mdviewResource === "loaded" && image.src) {
            setLightbox({ src: image.src, alt: image.alt });
          }
        }}
        onAuxClick={(event) => {
          if (event.button !== 1) return;
          const anchor = interceptLinkEvent(event);
          if (anchor) void handleLink(anchor);
        }}
        onContextMenu={(event) => {
          event.preventDefault();
          onMenu?.({
            x: event.clientX,
            y: event.clientY,
            href: (event.target as Element).closest("a[href]")?.getAttribute("href") ?? null,
            selection: window.getSelection()?.toString() ?? ""
          });
        }}
        dangerouslySetInnerHTML={htmlContent}
      />
      <ImageLightbox
        open={lightbox !== null}
        src={lightbox?.src ?? ""}
        alt={lightbox?.alt ?? ""}
        onClose={() => setLightbox(null)}
      />
    </>
  );
}
