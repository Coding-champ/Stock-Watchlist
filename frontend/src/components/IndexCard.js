import React from 'react';
import { formatPriceWithCurrencyCode } from '../utils/formatting';
import { formatDisplayNumber } from '../utils/numberFormatting';
import './IndexCard.css';

function IndexCard({ index, onClick, onRefresh, refreshing = false, refreshDisabled = false }) {
  const latestPrice = index.latest_price;
  
  // Calculate change (if we have enough data)
  const change = latestPrice ? calculateChange(latestPrice) : null;
  const changePercent = change ? change.percent : null;
  const isPositive = changePercent && changePercent > 0;
  const isNegative = changePercent && changePercent < 0;

  return (
    <div className="index-card" onClick={onClick}>
      <div className="index-card-header">
        <div className="index-card-heading">
          <div className="index-name">{index.name}</div>
          <div className="index-symbol">{index.ticker_symbol}</div>
        </div>
        <button
          type="button"
          className="btn btn--ghost index-refresh-button"
          onClick={(event) => {
            event.stopPropagation();
            onRefresh && onRefresh();
          }}
          disabled={refreshDisabled}
          aria-label={`Kursdaten für ${index.name} aktualisieren`}
          aria-busy={refreshing}
          title={`Kursdaten für ${index.name} aktualisieren`}
        >
          <span aria-hidden="true" className={refreshing ? 'icon-spinner' : ''}>
            {refreshing ? '⟳' : '↻'}
          </span>
        </button>
      </div>
      
      <div className="index-card-body">
        {latestPrice ? (
          <>
            <div className="index-price">
              {formatPriceWithCurrencyCode(latestPrice.close, latestPrice.currency, index.ticker_symbol)}
            </div>
            {changePercent !== null && (
              <div className={`index-change ${isPositive ? 'positive' : isNegative ? 'negative' : ''}`}>
                {isPositive ? '+' : ''}{formatDisplayNumber(changePercent)}%
              </div>
            )}
            <div className="index-date">
              {new Date(latestPrice.date).toLocaleDateString('de-DE')}
            </div>
          </>
        ) : (
          <div className="no-data">Keine Kursdaten</div>
        )}
      </div>

      <div className="index-card-footer">
        <div className="index-type">{index.index_type || 'Index'}</div>
      </div>
    </div>
  );
}

// Helper function to calculate change (simplified - assumes we have open/close)
function calculateChange(priceData) {
  // For daily change, compare close to open
  if (priceData.open && priceData.close) {
    const change = priceData.close - priceData.open;
    const percent = (change / priceData.open) * 100;
    return { absolute: change, percent };
  }
  return null;
}

export default IndexCard;
