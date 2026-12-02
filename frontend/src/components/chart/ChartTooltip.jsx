import React from 'react';
import { formatPrice } from '../../utils/currencyUtils';
import styles from './ChartTooltip.module.css';

/**
 * Custom tooltip component for the stock chart
 * Shows price, volume, and all active indicators
 */
export const ChartTooltip = ({ 
  active, 
  payload, 
  label, 
  stock,
  isPercentageView,
  chartType,
  showSMA50,
  showSMA200,
  showBollinger,
  showATR,
  showVWAP,
  showIchimoku,
  CHART_TYPES
}) => {
  if (!active || !payload || payload.length === 0) return null;
  
  const data = payload[0].payload;
  const isPct = isPercentageView && chartType === CHART_TYPES.LINE;
  
  const pctText = (() => {
    try {
      const idx = data && typeof data.displayClose === 'number' ? data.displayClose : null;
      if (idx != null && isFinite(idx)) {
        const pct = (idx - 1) * 100;
        const sign = pct > 0 ? '+' : '';
        return `${sign}${pct.toFixed(2)}%`;
      }
    } catch {}
    return null;
  })();

  return (
    <div className={styles.tooltip}>
      {/* Date and Price Information */}
      <p className={styles.tooltipHeader}>
        <span className={styles.label}>{label}</span>
      </p>
      {data.close != null && (
        <p>
          <span className={`${styles.label} ${styles.priceLabel}`}>Preis:</span>
          {' '}
          {isPct && pctText ? (
            <>
              <span className={styles.value}>{pctText}</span>
              <span> ({formatPrice(data.close, stock)})</span>
            </>
          ) : (
            <span className={styles.value}>{formatPrice(data.close, stock)}</span>
          )}
        </p>
      )}
      {data.high != null && data.low != null && (
        <p className={styles.detail}>
          H: {formatPrice(data.high, stock)} / L: {formatPrice(data.low, stock)}
        </p>
      )}
      {data.volume != null && (
        <p className={styles.volume}>
          Vol: {(data.volume / 1000000).toFixed(2)}M
        </p>
      )}
      
      {showSMA50 && data.sma50 != null && (
        <p>
          <span className={`${styles.label} ${styles.sma50Label}`}>SMA 50:</span>
          {' '}
          <span className={styles.value}>{formatPrice(data.sma50, stock)}</span>
        </p>
      )}
      {showSMA200 && data.sma200 != null && (
        <p>
          <span className={`${styles.label} ${styles.sma200Label}`}>SMA 200:</span>
          {' '}
          <span className={styles.value}>{formatPrice(data.sma200, stock)}</span>
        </p>
      )}
      {showBollinger && data.bollingerUpper != null && (
        <>
          <p>
            <span className={`${styles.label} ${styles.bollingerUpperLabel}`}>BB Upper:</span>
            {' '}
            <span className={styles.value}>{formatPrice(data.bollingerUpper, stock)}</span>
          </p>
          <p>
            <span className={`${styles.label} ${styles.bollingerMiddleLabel}`}>BB Middle:</span>
            {' '}
            <span className={styles.value}>{data.bollingerMiddle != null ? formatPrice(data.bollingerMiddle, stock) : 'N/A'}</span>
          </p>
          <p>
            <span className={`${styles.label} ${styles.bollingerLowerLabel}`}>BB Lower:</span>
            {' '}
            <span className={styles.value}>{data.bollingerLower != null ? formatPrice(data.bollingerLower, stock) : 'N/A'}</span>
          </p>
          {data.bollingerPercentB != null && (
            <p>
              <span className={`${styles.label} ${styles.percentBLabel}`}>%B:</span>
              {' '}
              <span className={styles.value}>{data.bollingerPercentB.toFixed(2)}</span>
            </p>
          )}
          {data.bollingerBandwidth != null && (
            <p>
              <span className={`${styles.label} ${styles.bandwidthLabel}`}>Bandwidth:</span>
              {' '}
              <span className={styles.value}>{data.bollingerBandwidth.toFixed(2)}%</span>
            </p>
          )}
        </>
      )}
      {showATR && data.atr != null && (
        <p>
          <span className={`${styles.label} ${styles.atrLabel}`}>ATR:</span>
          {' '}
          <span className={styles.value}>{formatPrice(data.atr, stock)}</span>
        </p>
      )}
      {showVWAP && data.vwap != null && (
        <p>
          <span className={`${styles.label} ${styles.vwapLabel}`}>VWAP (20):</span>
          {' '}
          <span className={styles.value}>{formatPrice(data.vwap, stock)}</span>
        </p>
      )}
      {showIchimoku && ((data.ichimoku_conversion != null) || (data.ichimoku_base != null)) && (
        <>
          {data.ichimoku_conversion != null && (
            <p>
              <span className={`${styles.label} ${styles.ichimokuConversionLabel}`}>Ichimoku Tenkan (Conv):</span>
              {' '}
              <span className={styles.value}>{formatPrice(data.ichimoku_conversion, stock)}</span>
            </p>
          )}
          {data.ichimoku_base != null && (
            <p>
              <span className={`${styles.label} ${styles.ichimokuBaseLabel}`}>Ichimoku Kijun (Base):</span>
              {' '}
              <span className={styles.value}>{formatPrice(data.ichimoku_base, stock)}</span>
            </p>
          )}
        </>
      )}
    </div>
  );
};

export default ChartTooltip;
