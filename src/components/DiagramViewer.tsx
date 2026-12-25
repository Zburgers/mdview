import { Copy, Expand, Maximize, X, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { copyText } from "../lib/clipboard";
import { useDialogFocus } from "./useDialogFocus";

type DiagramViewerProps = {
  sanitizedSvg: string;
  source: string;
  error?: string | null;
};

const MIN_SCALE = 0.25;
const MAX_SCALE = 6;

export function DiagramViewer({ sanitizedSvg, source, error }: DiagramViewerProps) {
  const [expanded, setExpanded] = useState(false);
  const [scale, setScale] = useState(1);
  const [copyStatus, setCopyStatus] = useState("");
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const width = naturalSize(sanitizedSvg).width;
  const onDialogKeyDown = useDialogFocus(expanded, dialogRef, closeButtonRef, () => setExpanded(false));

  const fit = useCallback(() => {
    const canvas = canvasRef.current;
    const size = naturalSize(sanitizedSvg);
    if (!canvas?.clientWidth || !size.width || !size.height) return setScale(1);
    setScale(clampScale(Math.min((canvas.clientWidth - 64) / size.width, (canvas.clientHeight - 64) / size.height, 2.5)));
  }, [sanitizedSvg]);

  useLayoutEffect(() => {
    if (expanded) fit();
  }, [expanded, fit]);

  useEffect(() => {
    if (!copyStatus) return;
    const timer = setTimeout(() => setCopyStatus(""), 2500);
    return () => clearTimeout(timer);
  }, [copyStatus]);

  async function copySource() {
    setCopyStatus(await copyText(source) ? "Diagram source copied." : "Could not copy diagram source.");
  }

  if (error) {
    return (
      <div className="mermaid-failure">
        <div className="mermaid-error" role="alert">{error}</div>
        <pre className="mermaid-failure-source">{source}</pre>
      </div>
    );
  }

  return (
    <div className="diagram-viewer">
      <div className="diagram-viewer-controls">
        <span aria-live="polite" className="diagram-copy-status">{copyStatus}</span>
        <button aria-label="Copy source" title="Copy diagram source" onClick={() => void copySource()} type="button">
          <Copy size={14} aria-hidden="true" />
        </button>
        <button aria-label="Expand diagram" title="Expand diagram" onClick={() => setExpanded(true)} type="button">
          <Expand size={14} aria-hidden="true" />
        </button>
      </div>
      {!expanded && (
        <div
          aria-label="Mermaid diagram"
          className="diagram-viewer-content"
          role="img"
          dangerouslySetInnerHTML={{ __html: sanitizedSvg }}
        />
      )}
      {expanded && (
        <div
          className="diagram-viewer-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) setExpanded(false);
          }}
        >
          <div
            aria-label="Expanded Mermaid diagram"
            aria-modal="true"
            className="diagram-viewer-dialog"
            onKeyDown={onDialogKeyDown}
            ref={dialogRef}
            role="dialog"
            tabIndex={-1}
          >
            <div className="viewer-bar">
              <span className="viewer-title">Diagram</span>
              <button aria-label="Zoom out" title="Zoom out" onClick={() => setScale((value) => clampScale(value / 1.25))} type="button"><ZoomOut size={16} /></button>
              <output className="viewer-scale">{Math.round(scale * 100)}%</output>
              <button aria-label="Zoom in" title="Zoom in" onClick={() => setScale((value) => clampScale(value * 1.25))} type="button"><ZoomIn size={16} /></button>
              <button aria-label="Fit diagram to window" title="Fit to window" onClick={fit} type="button"><Maximize size={16} /></button>
              <button aria-label="Copy source" title="Copy diagram source" onClick={() => void copySource()} type="button"><Copy size={16} /></button>
              <button aria-label="Close expanded diagram" title="Close" onClick={() => setExpanded(false)} ref={closeButtonRef} type="button"><X size={16} /></button>
            </div>
            <div
              aria-label="Mermaid diagram"
              className="diagram-viewer-content is-expanded"
              ref={canvasRef}
              role="img"
              style={{ "--diagram-width": width ? `${Math.round(width * scale)}px` : "auto" } as React.CSSProperties}
              dangerouslySetInnerHTML={{ __html: sanitizedSvg }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function clampScale(value: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, value));
}

function naturalSize(svg: string): { width: number; height: number } {
  const viewBox = /\bviewBox="\s*[-\d.e]+[\s,]+[-\d.e]+[\s,]+([\d.e]+)[\s,]+([\d.e]+)/i.exec(svg);
  return { width: Number(viewBox?.[1]) || 0, height: Number(viewBox?.[2]) || 0 };
}
