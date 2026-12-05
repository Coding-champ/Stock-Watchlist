import React from 'react';
import ModalPortal from './ModalPortal';
import styles from './StockTable.module.css';

function TransferModal({
  selectedStockIds,
  transferAction,
  watchlists,
  currentWatchlistId,
  selectedTargetWatchlist,
  setSelectedTargetWatchlist,
  onClose,
  onConfirm,
  isTransferring,
}) {
  return (
    <ModalPortal>
      <div className="modal modal--overlay" onClick={onClose}>
        <div className="modal-content modal-content--small" onClick={(e) => e.stopPropagation()}>
          <span className="close" onClick={onClose}>&times;</span>
          <h2>
            {transferAction === 'move' ? 'Aktien verschieben' : 'Aktien kopieren'}
          </h2>
          <p className="modal-subtitle">
            {selectedStockIds.size === 1
              ? `Diese Aktie in eine andere Watchlist ${transferAction === 'move' ? 'verschieben' : 'kopieren'}:`
              : `${selectedStockIds.size} Aktien in eine andere Watchlist ${transferAction === 'move' ? 'verschieben' : 'kopieren'}:`}
          </p>

          <div className={`form-group ${styles.transferFormGroup}`}>
            <label htmlFor="target-watchlist">Ziel-Watchlist</label>
            <select
              id="target-watchlist"
              value={selectedTargetWatchlist || ''}
              onChange={(e) => setSelectedTargetWatchlist(Number(e.target.value))}
              disabled={isTransferring}
            >
              {watchlists
                .filter((wl) => wl.id !== currentWatchlistId)
                .map((wl) => (
                  <option key={wl.id} value={wl.id}>
                    {wl.name}
                  </option>
                ))}
            </select>
          </div>

          {transferAction === 'move' && (
            <p className={styles.modalNote}>
              Die Aktien werden aus der aktuellen Watchlist entfernt.
            </p>
          )}

          <div className={`modal-actions modal-actions--right ${styles.modalActionsSpaced}`}>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={onClose}
              disabled={isTransferring}
            >
              Abbrechen
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={onConfirm}
              disabled={isTransferring || !selectedTargetWatchlist}
            >
              {isTransferring
                ? `Wird ${transferAction === 'move' ? 'verschoben' : 'kopiert'}...`
                : transferAction === 'move' ? 'Verschieben' : 'Kopieren'}
            </button>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}

export default TransferModal;
