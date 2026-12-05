import { useEffect } from 'react';
import ModalPortal from './ModalPortal';
import styles from './StockTable.module.css';

function ConfirmDialogModal({
  isOpen = true,
  title,
  message,
  note = null,
  confirmLabel = 'Bestätigen',
  cancelLabel = 'Abbrechen',
  confirmBusyLabel = 'Wird ausgeführt...',
  isBusy = false,
  confirmVariant = 'danger',
  onClose,
  onConfirm,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !isBusy) {
        onClose?.();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isBusy, onClose]);

  if (!isOpen) return null;

  const confirmClass = confirmVariant === 'danger' ? 'btn btn--danger' : 'btn btn--primary';

  return (
    <ModalPortal>
      <div
        className="modal modal--overlay"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        onClick={() => {
          if (!isBusy) onClose?.();
        }}
      >
        <div className="modal-content modal-content--small" onClick={(e) => e.stopPropagation()}>
          <span
            className="close"
            role="button"
            tabIndex={0}
            aria-label="Dialog schließen"
            onClick={() => {
              if (!isBusy) onClose?.();
            }}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !isBusy) {
                e.preventDefault();
                onClose?.();
              }
            }}
          >
            &times;
          </span>
          <h2 id="confirm-dialog-title">{title}</h2>
          <p className="modal-subtitle">{message}</p>
          {note && <p className={styles.modalNote}>{note}</p>}

          <div className={`modal-actions modal-actions--right ${styles.modalActionsSpaced}`}>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={onClose}
              disabled={isBusy}
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              className={confirmClass}
              onClick={onConfirm}
              disabled={isBusy}
            >
              {isBusy ? confirmBusyLabel : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}

export default ConfirmDialogModal;
