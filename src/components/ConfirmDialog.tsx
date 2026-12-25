import { useRef } from "react";
import { useDialogFocus } from "./useDialogFocus";

type ConfirmDialogProps = {
  description: string;
  discardLabel: string;
  saving: boolean;
  onCancel: () => void;
  onDiscard: () => void;
  onSave: () => void;
};

export function ConfirmDialog({ description, discardLabel, saving, onCancel, onDiscard, onSave }: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const saveRef = useRef<HTMLButtonElement>(null);
  const onKeyDown = useDialogFocus(true, dialogRef, saveRef, onCancel);

  return (
    <div className="modal-backdrop" role="presentation">
      <div
        aria-describedby="unsaved-changes-description"
        aria-labelledby="unsaved-changes-title"
        aria-modal="true"
        className="dialog confirm-dialog"
        onKeyDown={onKeyDown}
        ref={dialogRef}
        role="dialog"
        tabIndex={-1}
      >
        <h2 id="unsaved-changes-title">Save changes?</h2>
        <p id="unsaved-changes-description">{description}</p>
        <div className="confirm-actions">
          <button className="button is-quiet" onClick={onDiscard} type="button">{discardLabel}</button>
          <span className="spacer" />
          <button className="button" onClick={onCancel} type="button">Cancel</button>
          <button className="button is-accent" disabled={saving} onClick={onSave} ref={saveRef} type="button">
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}

export type OverwriteReason = "changed" | "exists" | "encoding";

const overwriteText: Record<OverwriteReason, { title: string; body: (name: string) => string; action: string }> = {
  changed: {
    title: "File changed on disk",
    body: (name) => `Another program changed ${name} after you opened it. Replacing it discards those changes. To keep both, cancel and use Save As.`,
    action: "Replace"
  },
  exists: {
    title: "Replace this file?",
    body: (name) => `${name} already exists. Replacing it discards what is in it now.`,
    action: "Replace"
  },
  encoding: {
    title: "Some characters will be lost",
    body: (name) => `${name} is not stored as UTF-8, and mdview could not read every character. Saving writes \uFFFD in their place for good. To keep the original, cancel and use Save As.`,
    action: "Save Anyway"
  }
};

/** Asks before a save destroys something. Cancel is the safe default. */
export function OverwriteDialog({ name, reason, onAnswer }: { name: string; reason: OverwriteReason; onAnswer: (replace: boolean) => void }) {
  const text = overwriteText[reason];
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const onKeyDown = useDialogFocus(true, dialogRef, cancelRef, () => onAnswer(false));

  return (
    <div className="modal-backdrop is-top" role="presentation">
      <div
        aria-describedby="overwrite-description"
        aria-labelledby="overwrite-title"
        aria-modal="true"
        className="dialog confirm-dialog"
        onKeyDown={onKeyDown}
        ref={dialogRef}
        role="alertdialog"
        tabIndex={-1}
      >
        <h2 id="overwrite-title">{text.title}</h2>
        <p id="overwrite-description">{text.body(name)}</p>
        <div className="confirm-actions">
          <span className="spacer" />
          <button className="button" onClick={() => onAnswer(true)} type="button">{text.action}</button>
          <button className="button is-accent" onClick={() => onAnswer(false)} ref={cancelRef} type="button">Cancel</button>
        </div>
      </div>
    </div>
  );
}
