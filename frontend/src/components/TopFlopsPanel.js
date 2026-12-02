import React from 'react';
import { useIndexTopFlops } from '../hooks/useIndexTopFlops';
import { useApi } from '../hooks/useApi';
import { formatPriceWithCurrencyCode } from '../utils/formatting';
import { formatDisplayNumber } from '../utils/numberFormatting';
import styles from './TopFlopsPanel.module.css';

function ArrowPill({ dir }) {
  const up = dir === 'up';
  return (
    <span className={`${styles.pill} ${up ? styles.pillUp : styles.pillDown}`}>
      <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden>
        {up ? (
          <path d="M12 5l6 6h-4v8h-4v-8H6l6-6z" fill="currentColor" />
        ) : (
          <path d="M12 19l-6-6h4V5h4v8h4l-6 6z" fill="currentColor" />
        )}
      </svg>
      {up ? 'Top' : 'Flop'}
    </span>
  );
}

function ItemCard({ item, positive }) {
  return (
    <div className={styles.card}>
      <div className={styles.cardMain}>
        <div className={styles.stockTitle}>
          {item.name} <span className={styles.stockTicker}>({item.ticker})</span>
        </div>
        {(item.sector || item.industry) && (
          <span className={`${styles.sectorBadge} ${positive ? styles.sectorPositive : styles.sectorNegative}`}>
            {item.sector || item.industry}
          </span>
        )}
      </div>
      <div className={styles.cardMetrics}>
        <div className={`${styles.changePct} ${positive ? styles.tonePositive : styles.toneNegative}`}>
          {item.change_pct > 0 ? '+' : ''}{formatDisplayNumber(item.change_pct)} %
        </div>
        <div className={styles.lastPrice}>
          {formatPriceWithCurrencyCode(item.last_price, item.currency, item.ticker || item.ticker_symbol, { nullValue: '—' })}
        </div>
      </div>
    </div>
  );
}

function SkeletonCard() {
  return (
    <div className={styles.skeletonCard}>
      <div className={styles.cardMain}>
        <div className={`${styles.skeletonShimmer} ${styles.skeletonTitle}`} />
        <div className={`${styles.skeletonShimmer} ${styles.skeletonSubtitle}`} />
      </div>
      <div className={styles.cardMetrics}>
        <div className={`${styles.skeletonShimmer} ${styles.skeletonPct}`} />
        <div className={`${styles.skeletonShimmer} ${styles.skeletonPrice}`} />
      </div>
    </div>
  );
}

export default function TopFlopsPanel({ symbol, limit = 5, onOpenStock }) {
  const { data, isLoading, error } = useIndexTopFlops(symbol, limit, !!symbol);
  const { fetchApi } = useApi();
  const top = data?.top || [];
  const flops = data?.flops || [];

  const handleStockClick = async (ticker) => {
    if (!onOpenStock) return;
    try {
      const stocks = await fetchApi(`/stocks/search-db/?q=${encodeURIComponent(ticker)}&limit=1`);
      if (stocks && stocks.length > 0) {
        onOpenStock(stocks[0]);
      }
    } catch (err) {
      console.error('Failed to fetch stock:', err);
    }
  };

  const columns = [
    { key: 'top', dir: 'up', positive: true, items: top },
    { key: 'flops', dir: 'down', positive: false, items: flops },
  ];

  return (
    <div className={`panel ${styles.panelWrapper}`}>
      <div className="panel__title-group">
        <div className="panel__eyebrow">Tagesbewegungen</div>
        <div className="panel__title">Tops / Flops des Tages</div>
        <div className="panel__subtitle">{data?.date ? new Date(data.date).toLocaleDateString('de-DE') : ''}</div>
      </div>
      <div className="panel__body">
        {error && <div className={styles.errorText}>Fehler: {String(error.message || error)}</div>}
        {(isLoading || !error) && (
          <div className={styles.columnsGrid}>
            {columns.map((col) => (
              <div key={col.key}>
                <div className={styles.columnHeader}>
                  <ArrowPill dir={col.dir} />
                </div>
                <div className={styles.cardsList}>
                  {isLoading
                    ? Array.from({ length: limit }).map((_, i) => <SkeletonCard key={i} />)
                    : col.items.slice(0, limit).map((it) => (
                      <div
                        key={it.ticker}
                        onClick={onOpenStock ? () => handleStockClick(it.ticker) : undefined}
                        onKeyDown={onOpenStock ? (e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleStockClick(it.ticker);
                          }
                        } : undefined}
                        role={onOpenStock ? 'button' : undefined}
                        tabIndex={onOpenStock ? 0 : undefined}
                        className={onOpenStock ? styles.cardClickable : undefined}
                      >
                        <ItemCard item={it} positive={col.positive} />
                      </div>
                    ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
