import React from 'react';
import ModalPortal from './ModalPortal';
import styles from './StockTable.module.css';

function DeleteConfirmationModal({
  selectedStockIds,
  onClose,
  onConfirm,
  isDeleting,
}) {
  return (
    <ModalPortal>
      <div className="modal modal--overlay" onClick={onClose}>
        <div className="modal-content modal-content--small" onClick={(e) => e.stopPropagation()}>
          <span className="close" onClick={onClose}>&times;</span>
          <h2>Aktien löschen?</h2>
          <p className="modal-subtitle">
            {selectedStockIds.size === 1
              ? 'Möchten Sie diese Aktie wirklich aus der Watchlist entfernen?'
              : `Möchten Sie wirklich ${selectedStockIds.size} Aktien aus der Watchlist entfernen?`}
          </p>
          <p className={styles.modalNote}>
            Diese Aktion kann nicht rückgängig gemacht werden.
          </p>

          <div className={`modal-actions modal-actions--right ${styles.modalActionsSpaced}`}>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={onClose}
              disabled={isDeleting}
            >
              Abbrechen
            </button>
            <button
              type="button"
              className="btn btn--danger"
              onClick={onConfirm}
              disabled={isDeleting}
            >
              {isDeleting ? 'Wird gelöscht...' : 'Löschen'}
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}

export default DeleteConfirmationModal;
