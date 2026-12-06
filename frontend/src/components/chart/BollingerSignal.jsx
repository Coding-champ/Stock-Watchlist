import React from 'react';
import styles from './BollingerSignal.module.css';
import panelStyles from './IndicatorTogglesPanel.module.css';

/**
 * BollingerSignal
 * Displays Bollinger Bands signal information including squeeze alerts,
 * %B position, bandwidth, and band walking indicators.
 */
export function BollingerSignal({
  bollingerSignal,
  isExpanded,
  onToggle
}) {
  if (!bollingerSignal) return null;

  return (
    <div className={`${panelStyles.collapsiblePanel} ${bollingerSignal.squeeze ? styles.squeezePanel : ''}`}>
      <div className={panelStyles.collapsibleHeader} onClick={onToggle}>
        <span
          className={`${panelStyles.collapsibleToggleIcon} ${isExpanded ? panelStyles.collapsibleToggleIconExpanded : ''}`}
        />
        <div className={styles.header}>
          <span>Bollinger Bands ({bollingerSignal.period || 20})</span>
          {bollingerSignal.squeeze && (
            <span className={styles.squeezeBadge}>
              SQUEEZE!
            </span>
          )}
        </div>
      </div>

      <div className={`${panelStyles.collapsibleContent} ${isExpanded ? panelStyles.collapsibleContentExpanded : ''}`}>
        <div className={styles.details}>
          {bollingerSignal.current_percent_b !== null && (
            <div className={styles.detailRow}>
              <span className={styles.detailLabel}>%B:</span> {bollingerSignal.current_percent_b?.toFixed(2) || 'N/A'}
              {bollingerSignal.current_percent_b > 1 && <span className={styles.aboveBand}> (über oberem Band)</span>}
              {bollingerSignal.current_percent_b < 0 && <span className={styles.belowBand}> (unter unterem Band)</span>}
            </div>
          )}
          {bollingerSignal.current_bandwidth !== null && (
            <div className={styles.detailRow}>
              <span className={styles.detailLabel}>Bandwidth:</span> {bollingerSignal.current_bandwidth?.toFixed(2) || 'N/A'}%
            </div>
          )}
          {bollingerSignal.band_walking && (
            <div className={`${styles.bandWalking} ${bollingerSignal.band_walking === 'upper' ? styles.upperBand : styles.lowerBand}`}>
              {bollingerSignal.band_walking === 'upper' ? '📈 Walking Upper Band (Uptrend)' : '📉 Walking Lower Band (Downtrend)'}
            </div>
          )}
          {bollingerSignal.signal_reason && (
            <div className={styles.signalReason}>
              💡 {bollingerSignal.signal_reason}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
