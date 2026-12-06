import React from 'react';
import MetricTooltip from '../MetricTooltip';
import styles from '../stock-detail/CalculatedMetricsTab.module.css';
import { formatMetricNumber, getTrendIcon, clampPercent } from './metricFormatters';

export function BasicIndicatorsSection({ basicIndicators, formatCurrency }) {
  const has52WeekRange =
    basicIndicators.week_52_high != null &&
    basicIndicators.week_52_low != null &&
    basicIndicators.current_price != null;

  const rangeSpan = has52WeekRange
    ? basicIndicators.week_52_high - basicIndicators.week_52_low
    : 0;
  const markerLeftPct = rangeSpan > 0
    ? clampPercent(((basicIndicators.current_price - basicIndicators.week_52_low) / rangeSpan) * 100)
    : 50;

  const crossover = basicIndicators.sma_crossovers;
  const hasCrossover = Boolean(crossover && crossover.last_crossover_type);
  const isGolden = crossover?.last_crossover_type === 'golden_cross';

  return (
    <div className="metrics-phase-section">
      <div className="phase-section-header phase-1">
        <span> BASIC INDICATORS</span>
      </div>
      <div className="phase-section-body">
        {has52WeekRange && (
          <div className="week52-range-container">
            <div className="week52-range-label">52-Wochen Range</div>
            <div className="week52-range-bar">
              <div className="week52-range-marker" style={{ left: `${markerLeftPct}%` }} />
            </div>
            <div className="week52-range-values">
              <span>Tief: {formatCurrency(basicIndicators.week_52_low)}</span>
              <span>Hoch: {formatCurrency(basicIndicators.week_52_high)}</span>
            </div>
            <div className="week52-current-value">
              Aktuell: {formatCurrency(basicIndicators.current_price)} ({formatMetricNumber(basicIndicators.percent_from_low, 1)}% vom Tief)
            </div>
          </div>
        )}

        <div className="indicator-row">
          <div className="indicator-label">SMA 50</div>
          <div className="indicator-value">
            {formatCurrency(basicIndicators.sma_50)}
            {basicIndicators.current_price && basicIndicators.sma_50 && (
              <span className={`indicator-trend ${basicIndicators.current_price > basicIndicators.sma_50 ? 'up' : 'down'}`}>
                {getTrendIcon(basicIndicators.current_price - basicIndicators.sma_50)}
              </span>
            )}
          </div>
        </div>

        <div className="indicator-row">
          <div className="indicator-label">SMA 200</div>
          <div className="indicator-value">
            {formatCurrency(basicIndicators.sma_200)}
            {basicIndicators.current_price && basicIndicators.sma_200 && (
              <span className={`indicator-trend ${basicIndicators.current_price > basicIndicators.sma_200 ? 'up' : 'down'}`}>
                {getTrendIcon(basicIndicators.current_price - basicIndicators.sma_200)}
              </span>
            )}
          </div>
        </div>

        {hasCrossover && (
          <div className={`${styles.crossoverBox} ${isGolden ? styles.crossoverGolden : styles.crossoverDeath}`}>
            <div className={styles.crossoverHeader}>
              <span className={styles.crossoverIcon}>{isGolden ? '🌟' : '💀'}</span>
              <div>
                <div className={styles.crossoverTitle}>{isGolden ? 'Golden Cross' : 'Death Cross'}</div>
                <div className={styles.crossoverDate}>
                  {new Date(crossover.last_crossover_date).toLocaleDateString('de-DE')}
                  {crossover.days_since_crossover !== null && ` (vor ${crossover.days_since_crossover} Tagen)`}
                </div>
              </div>
            </div>
            <div className={styles.crossoverDetails}>
              <div className={styles.crossoverRow}>
                <span>Preis beim Crossover:</span>
                <strong>{formatCurrency(crossover.price_at_crossover)}</strong>
              </div>
              {crossover.price_change_since_crossover !== null && (
                <div className={styles.crossoverRowCompact}>
                  <span>Performance seit Crossover:</span>
                  <strong className={crossover.price_change_since_crossover >= 0 ? styles.crossoverPerfPositive : styles.crossoverPerfNegative}>
                    {crossover.price_change_since_crossover >= 0 ? '+' : ''}
                    {formatMetricNumber(crossover.price_change_since_crossover, 2)}%
                  </strong>
                </div>
              )}
            </div>
            <div className={styles.crossoverInfo}>
              💡 <strong>Info:</strong>{' '}
              {isGolden
                ? 'SMA50 hat SMA200 von unten nach oben gekreuzt - typisches bullishes Signal'
                : 'SMA50 hat SMA200 von oben nach unten gekreuzt - typisches bearishes Signal'}
            </div>
          </div>
        )}

        <div className="indicator-row">
          <div className="indicator-label">
            <MetricTooltip
              title="Volume Ratio"
              description="Verhältnis des aktuellen Volumens zum Durchschnittsvolumen. Werte > 1.5 deuten auf erhöhtes Interesse hin."
            >
              <span>Volume Ratio</span>
            </MetricTooltip>
          </div>
          <div className="indicator-value">
            {formatMetricNumber(basicIndicators.volume_ratio, 2)}x
            {basicIndicators.volume_ratio && (
              <span className={styles.inlineNoteMd}>
                ({formatMetricNumber((basicIndicators.volume_ratio - 1) * 100, 0)}% {basicIndicators.volume_ratio > 1 ? 'über' : 'unter'} Durchschnitt)
              </span>
            )}
          </div>
        </div>

        <div className="indicator-row">
          <div className="indicator-label">
            <MetricTooltip
              title="FCF Yield"
              description="Free Cashflow Yield - zeigt, wie viel Cashflow im Verhältnis zur Marktkapitalisierung generiert wird. Höhere Werte sind besser."
            >
              <span>FCF Yield</span>
            </MetricTooltip>
          </div>
          <div className="indicator-value">{formatMetricNumber(basicIndicators.fcf_yield, 2, '%')}</div>
        </div>
      </div>
    </div>
  );
}

export default BasicIndicatorsSection;
