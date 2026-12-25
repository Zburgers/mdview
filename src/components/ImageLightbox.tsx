import { Maximize, Scan, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useDialogFocus } from "./useDialogFocus";

type ImageLightboxProps = {
  open: boolean;
  src: string;
  alt: string;
  onClose: () => void;
};

export function ImageLightbox({ open, src, alt, onClose }: ImageLightboxProps) {
  const visible = open && Boolean(src);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const [fullSize, setFullSize] = useState(false);
  const onKeyDown = useDialogFocus(visible, dialogRef, closeButtonRef, onClose);

  useEffect(() => setFullSize(false), [src]);

  if (!visible) return null;

  return (
    <div
      className="image-lightbox-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        aria-label={alt ? `Image preview: ${alt}` : "Image preview"}
        aria-modal="true"
        className="image-lightbox"
        onKeyDown={onKeyDown}
        ref={dialogRef}
        role="dialog"
        tabIndex={-1}
      >
        <div className="viewer-bar">
          <span className="viewer-title">{alt || "Image"}</span>
          <button
            aria-label={fullSize ? "Fit image to window" : "Show image full size"}
            title={fullSize ? "Fit to window" : "Full size"}
            onClick={() => setFullSize((value) => !value)}
            type="button"
          >
            {fullSize ? <Maximize size={16} /> : <Scan size={16} />}
          </button>
          <button aria-label="Close image preview" title="Close" onClick={onClose} ref={closeButtonRef} type="button">
            <X size={16} />
          </button>
        </div>
        <div className="image-lightbox-canvas">
          <img alt={alt} className={fullSize ? "image-lightbox-image is-full-size" : "image-lightbox-image"} src={src} />
        </div>
      </div>
    </div>
  );
}
