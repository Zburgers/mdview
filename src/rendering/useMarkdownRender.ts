import { useEffect, useState } from "react";
import { renderMarkdownDocument } from "./render";
import type { RenderResult } from "./types";

export type MarkdownRenderState =
  | { status: "loading"; result: null; error: null }
  | { status: "success"; result: RenderResult; error: null }
  | { status: "error"; result: null; error: string };

type StoredRenderState = { documentId: string; allowRemoteImages: boolean; state: MarkdownRenderState };

const loading: MarkdownRenderState = { status: "loading", result: null, error: null };
const LARGE_DOCUMENT = 20_000;
const LARGE_DOCUMENT_DELAY_MS = 180;

/**
 * Keeps showing the previous result while the same document re-renders. Dropping
 * to "loading" on every keystroke unmounted the preview and lost its scroll position.
 */
export function useMarkdownRender(markdown: string, allowRemoteImages: boolean, documentId = ""): MarkdownRenderState {
  const [stored, setStored] = useState<StoredRenderState>({ documentId, allowRemoteImages, state: loading });
  const reusable = stored.documentId === documentId && stored.allowRemoteImages === allowRemoteImages;
  const hasPrevious = reusable && stored.state.status !== "loading";

  useEffect(() => {
    let current = true;
    const run = () => {
      renderMarkdownDocument(markdown, { allowRemoteImages })
        .then((result) => {
          if (current) setStored({ documentId, allowRemoteImages, state: { status: "success", result, error: null } });
        })
        .catch((cause: unknown) => {
          if (!current) return;
          const error = cause instanceof Error ? cause.message : "Markdown rendering failed.";
          setStored({ documentId, allowRemoteImages, state: { status: "error", result: null, error } });
        });
    };
    if (hasPrevious && markdown.length > LARGE_DOCUMENT) {
      const timer = setTimeout(run, LARGE_DOCUMENT_DELAY_MS);
      return () => { current = false; clearTimeout(timer); };
    }
    run();
    return () => { current = false; };
    // `hasPrevious` only chooses the delay; it must not trigger another render.
  }, [allowRemoteImages, documentId, markdown]);

  return reusable ? stored.state : loading;
}
