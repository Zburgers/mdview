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

/** Asks before replacing changes another program made. Cancel is the safe default. */
export function OverwriteDialog({ name, onAnswer }: { name: string; onAnswer: (replace: boolean) => void }) {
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
        <h2 id="overwrite-title">File changed on disk</h2>
        <p id="overwrite-description">
          Another program changed {name} after you opened it. Replacing it discards those changes. To keep both, cancel and use Save As.
        </p>
        <div className="confirm-actions">
          <span className="spacer" />
          <button className="button" onClick={() => onAnswer(true)} type="button">Replace</button>
          <button className="button is-accent" onClick={() => onAnswer(false)} ref={cancelRef} type="button">Cancel</button>
        </div>
      </div>
    </div>
  );
}
