import React from 'react';
import { formatPrice } from '../../contracts/formatting';
import { StockAlertPopover } from './StockAlertPopover';
import styles from '../StockDetailPage.module.css';

function formatEarningsBadgeDate(calendarData) {
  const timestamp = calendarData?.next_earnings_date || calendarData?.earnings_date;
  if (!timestamp) return null;

  let date;
  if (typeof timestamp === 'number') {
    date = new Date(timestamp * 1000);
  } else if (typeof timestamp === 'string') {
    date = new Date(timestamp);
  } else {
    return 'N/A';
  }

  if (Number.isNaN(date.getTime())) {
    return 'N/A';
  }

  return date.toLocaleDateString('de-DE', { day: '2-digit', month: 'short' });
}

export function StockDetailHeader({
  stock,
  changeInfo,
  isBookmarked,
  alerts,
  calendarData,
  onBack,
  onOpenAddToWatchlist,
  onOpenInvestmentCheck,
  onCreateAlert,
  onEditAlert,
  onToggleAlert,
  onDeleteAlert
}) {
  const changeClass = changeInfo ? (changeInfo.absolute >= 0 ? 'positive' : 'negative') : '';
  const formattedEarningsDate = formatEarningsBadgeDate(calendarData);

  return (
    <div className="panel__header">
      <div className={styles.headerContainer}>
        <button type="button" className="btn btn--ghost" onClick={() => onBack && onBack()} aria-label="Zurück">
          ‹
        </button>
        <div className={`stock-header ${styles.stockHeader}`}>
          <div className={styles.stockHeaderRow}>
            <div className={styles.stockIdentity}>
              <h2>
                {stock.name} ({stock.ticker_symbol})
              </h2>

              <div className={`stock-change-badge ${changeClass} ${styles.tabularBadge}`} role="status" aria-live="polite">
                <div className="stock-change-values">
                  {changeInfo ? (
                    <>
                      {changeInfo.relative >= 0 ? '+' : ''}
                      {changeInfo.relative.toFixed(2)}% ({changeInfo.absolute >= 0 ? '+' : ''}
                      {formatPrice(changeInfo.absolute, stock, 2)})
                    </>
                  ) : (
                    <span className="stock-change-placeholder">—</span>
                  )}
                </div>
              </div>

              <button
                type="button"
                className="stock-bookmark-btn"
                onClick={onOpenAddToWatchlist}
                aria-label="Zur Watchlist hinzufügen"
                title="Zur Watchlist hinzufügen"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path
                    d="M6 3h12a1 1 0 0 1 1 1v18l-7-5-7 5V4a1 1 0 0 1 1-1z"
                    fill={isBookmarked ? 'currentColor' : 'none'}
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>

              <StockAlertPopover
                stock={stock}
                alerts={alerts}
                onCreateAlert={onCreateAlert}
                onEditAlert={onEditAlert}
                onToggleAlert={onToggleAlert}
                onDeleteAlert={onDeleteAlert}
              />

              <button
                type="button"
                className={`btn btn--ghost ${styles.noWrapButton}`}
                onClick={() => onOpenInvestmentCheck?.(stock.ticker_symbol)}
                title="Investitions-Check öffnen"
              >
                Investitions-Check
              </button>
            </div>

            {formattedEarningsDate && (
              <div className={styles.earningsBadge}>
                <div className={styles.earningsDetails}>
                  <span className={styles.earningsLabel}>Earnings</span>
                  <span className={styles.earningsDate}>{formattedEarningsDate}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default StockDetailHeader;
