import { CircleAlert, Info, X } from "lucide-react";
import { useEffect } from "react";

export type Notice = { id: number; text: string; tone: "info" | "error" };

export function Toast({ notice, onDismiss }: { notice: Notice | null; onDismiss: () => void }) {
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(onDismiss, notice.tone === "error" ? 9000 : 2600);
    return () => clearTimeout(timer);
  }, [notice, onDismiss]);

  return (
    <div aria-live="polite" className="toast-region" role="status">
      {notice ? (
        <div className={`toast is-${notice.tone}`} key={notice.id}>
          {notice.tone === "error" ? <CircleAlert aria-hidden="true" size={16} /> : <Info aria-hidden="true" size={16} />}
          <span>{notice.text}</span>
          <button aria-label="Dismiss message" onClick={onDismiss} type="button"><X size={14} /></button>
        </div>
      ) : null}
    </div>
  );
}
