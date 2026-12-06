import { createPortal } from 'react-dom';
import styles from './StockTable.module.css';

function ActionMenu({
  openMenuId,
  menuCoords,
  enrichedStocks,
  stocks,
  sparklineSeries,
  watchlists,
  currentWatchlistId,
  setOpenMenuId,
  setMenuCoords,
  setAlertModalStock,
  setEditObservationsStock,
  onUpdateMarketData,
  onShowChart,
  onStockClick,
  openTransferPanel,
  transferContext,
  handleTransferSelectionChange,
  handleCancelTransfer,
  handleConfirmTransfer,
  setSelectionMode,
  setSelectedStockIds,
}) {
  if (typeof document === 'undefined' || openMenuId === null) {
    return null;
  }

  return createPortal(
    <div
      className={`action-menu__list action-menu__list--portal ${styles.menuPortal} ${menuCoords ? styles.menuPositioned : ''} ${menuCoords && menuCoords.absolute ? styles.menuAbsolute : ''}`}
      role="menu"
      style={menuCoords ? {
        '--menu-top': menuCoords.top ? `${menuCoords.top}px` : '50%',
        '--menu-left': menuCoords.left ? `${menuCoords.left}px` : '50%',
        '--menu-width': menuCoords.width ? `${menuCoords.width}px` : 'min(320px, 92vw)',
      } : undefined}
      onClick={(e) => e.stopPropagation()}
    >
      {(() => {
        let entry = enrichedStocks.find((en) => en.stock.id === openMenuId) || null;
        if (!entry) {
          const raw = stocks.find((s) => s.id === openMenuId);
          if (raw) {
            entry = {
              stock: raw,
              latestData: raw.latest_data || raw.latestData || {},
              sparkData: sparklineSeries[raw.id]?.values || [],
              displayPrice: (raw.latest_data?.current_price || raw.latestData?.current_price) || null,
              priceTimestamp: raw.latest_data?.timestamp || raw.latestData?.timestamp || null,
            };
          }
        }

        const stock = entry?.stock;
        const availableTargets = stock ? watchlists.filter((wl) => wl.id !== currentWatchlistId) : [];

        if (!stock) {
          return <div className="action-menu__item">Nicht verfügbar</div>;
        }

        const closeMenu = () => {
          setOpenMenuId(null);
          if (setMenuCoords) setMenuCoords(null);
        };

        return (
          <>
            {(typeof onShowChart === 'function' || typeof onStockClick === 'function') && (
              <button
                type="button"
                className="action-menu__item"
                role="menuitem"
                onClick={(event) => {
                  event.stopPropagation();
                  closeMenu();
                  if (typeof onShowChart === 'function') {
                    onShowChart(stock);
                  } else if (typeof onStockClick === 'function') {
                    onStockClick(stock);
                  }
                }}
              >
                <span>Chart anzeigen</span>
              </button>
            )}
            <button
              type="button"
              className="action-menu__item"
              role="menuitem"
              onClick={(event) => {
                event.stopPropagation();
                closeMenu();
                setAlertModalStock(stock);
              }}
            >
              <span>Alarm hinzufügen</span>
            </button>
            <button
              type="button"
              className="action-menu__item"
              role="menuitem"
              onClick={(event) => {
                event.stopPropagation();
                closeMenu();
                setEditObservationsStock(stock);
              }}
            >
              <span>Notizen bearbeiten</span>
            </button>
            <button
              type="button"
              className="action-menu__item"
              role="menuitem"
              onClick={(event) => {
                event.stopPropagation();
                closeMenu();
                if (onUpdateMarketData) {
                  onUpdateMarketData(stock.id);
                }
              }}
            >
              <span>Marktdaten aktualisieren</span>
            </button>
            <button
              type="button"
              className="action-menu__item"
              role="menuitem"
              disabled={availableTargets.length === 0}
              aria-disabled={availableTargets.length === 0}
              onClick={(event) => {
                openTransferPanel(event, stock.id, availableTargets, 'move');
              }}
            >
              <span>Verschieben</span>
            </button>
            <button
              type="button"
              className="action-menu__item"
              role="menuitem"
              disabled={availableTargets.length === 0}
              aria-disabled={availableTargets.length === 0}
              onClick={(event) => {
                openTransferPanel(event, stock.id, availableTargets, 'copy');
              }}
            >
              <span>Kopieren</span>
            </button>
            {transferContext?.stockId === stock.id && availableTargets.length > 0 && (
              <div
                className="action-menu__move-panel"
                role="group"
                onClick={(event) => event.stopPropagation()}
              >
                <span className="action-menu__move-label">
                  {transferContext?.action === 'copy' ? 'In Watchlist kopieren' : 'Ziel-Watchlist'}
                </span>
                <select
                  value={transferContext.selectedWatchlistId ?? ''}
                  onChange={handleTransferSelectionChange}
                >
                  {availableTargets.map((watchlist) => (
                    <option key={watchlist.id} value={String(watchlist.id)}>
                      {watchlist.name || `Watchlist ${watchlist.id}`}
                    </option>
                  ))}
                </select>
                <div className="action-menu__move-actions">
                  <button
                    type="button"
                    className="action-menu__move-button action-menu__move-button--cancel"
                    onClick={handleCancelTransfer}
                  >
                    Abbrechen
                  </button>
                  <button
                    type="button"
                    className="action-menu__move-button action-menu__move-button--confirm"
                    onClick={(event) => handleConfirmTransfer(event, stock.id, availableTargets)}
                  >
                    {transferContext?.action === 'copy' ? 'Kopieren' : 'Verschieben'}
                  </button>
                </div>
              </div>
            )}
            {availableTargets.length === 0 && (
              <div className="action-menu__hint">Keine weiteren Watchlists verfügbar</div>
            )}
            <button
              type="button"
              className="action-menu__item action-menu__item--danger"
              role="menuitem"
              onClick={(event) => {
                event.stopPropagation();
                closeMenu();
                setSelectionMode(true);
                setSelectedStockIds(new Set([stock.id]));
              }}
            >
              <span>Löschen</span>
            </button>
          </>
        );
      })()}
    </div>,
    document.body
  );
}

export default ActionMenu;
