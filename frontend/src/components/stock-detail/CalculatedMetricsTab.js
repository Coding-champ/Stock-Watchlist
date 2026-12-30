import React, { useState, useEffect, useCallback } from 'react';
import '../CalculatedMetrics.css';
import '../../styles/skeletons.css';
import styles from './CalculatedMetricsTab.module.css';
import { formatPrice } from '../../contracts/formatting';
import { useCalculatedMetrics } from '../../hooks/useCalculatedMetrics';
import { formatTimeAgo } from '../metrics/metricFormatters';
import { BasicIndicatorsSection } from '../metrics/BasicIndicatorsSection';
import { ValuationScoresSection } from '../metrics/ValuationScoresSection';
import { RiskAndVwapSection } from '../metrics/RiskAndVwapSection';

/**
 * CalculatedMetricsTab Component
 * Displays comprehensive calculated metrics for a stock using declarative React Query data hooks.
 */
function CalculatedMetricsTab({ stockId, isActive = true, prefetch = false, chartLatestVwap = null }) {
  const [animateReady, setAnimateReady] = useState(false);

  const {
    metrics,
    vwapData,
    vwapFallbackUsed,
    loading,
    error,
    lastUpdated,
    loadMetrics
  } = useCalculatedMetrics(stockId, { isActive, prefetch, chartLatestVwap });

  useEffect(() => {
    let t;
    if (!loading) {
      t = setTimeout(() => setAnimateReady(true), 60);
    } else {
      setAnimateReady(false);
    }
    return () => clearTimeout(t);
  }, [loading]);

  const formatCurrency = useCallback((value) => formatPrice(value, { id: stockId }), [stockId]);

  if (loading) {
    return (
      <div className="calculated-metrics-container">
        <div className="calculated-metrics-header">
          <div className={styles.skeletonHeaderGroup}>
            <div className={`skeleton skeleton-title ${styles.skeletonTitle}`} />
            <div className={`skeleton skeleton-subtitle ${styles.skeletonSubtitle}`} />
          </div>
          <div className={styles.skeletonHeaderActions}>
            <div className={`skeleton skeleton-line ${styles.skeletonButton}`} />
            <div className={`skeleton skeleton-line ${styles.skeletonUpdated}`} />
          </div>
        </div>

        <div className="metrics-phase-section">
          <div className="phase-section-header phase-1">
            <div className={`skeleton ${styles.skeletonPhaseBadge}`} />
          </div>
          <div className="phase-section-body">
            <div className={`skeleton-line ${styles.skeletonW60}`} />
            <div className={`skeleton-line ${styles.skeletonW40}`} />
            <div className={styles.skeletonSpacer} />
            <div className="indicator-row">
              <div className="indicator-label"><div className={`skeleton-line ${styles.skeletonW140}`} /></div>
              <div className="indicator-value"><div className={`skeleton-line ${styles.skeletonW120}`} /></div>
            </div>
            <div className="indicator-row">
              <div className="indicator-label"><div className={`skeleton-line ${styles.skeletonW140}`} /></div>
              <div className="indicator-value"><div className={`skeleton-line ${styles.skeletonW120}`} /></div>
            </div>
          </div>
        </div>

        <div className="metrics-phase-section">
          <div className="phase-section-header phase-2">
            <div className={`skeleton ${styles.skeletonPhaseBadge}`} />
          </div>
          <div className="phase-section-body">
            <div className="skeleton-grid">
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="skeleton-card">
                  <div className={`skeleton-line ${styles.skeletonCardTitle}`} />
                  <div className={styles.skeletonSpacer} />
                  <div className={`skeleton-line ${styles.skeletonCardValue}`} />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="metrics-phase-section">
          <div className="phase-section-header phase-3">
            <div className={`skeleton ${styles.skeletonPhaseBadge}`} />
          </div>
          <div className="phase-section-body">
            <div className="metrics-grid">
              {[0, 1].map((idx) => (
                <div key={idx} className="metric-box skeleton-card">
                  <div className={`skeleton-line ${styles.skeletonBoxTitle}`} />
                  <div className={styles.skeletonSpacer} />
                  <div className={`skeleton-line ${styles.skeletonBoxLineLong}`} />
                  <div className={`skeleton-line ${styles.skeletonBoxLineShort}`} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="calculated-metrics-container">
        <div className="error-message">⚠️ {error}</div>
        <button type="button" onClick={loadMetrics} className="refresh-button">
          🔄 Erneut versuchen
        </button>
      </div>
    );
  }

  if (!metrics) {
    return (
      <div className="calculated-metrics-container">
        <div className="error-message">Keine Daten verfügbar</div>
      </div>
    );
  }

  const metricsData = metrics.metrics || {};
  const basicIndicators = metricsData.basic_indicators || {};
  const valuationScores = metricsData.valuation_scores || {};
  const advancedAnalysis = metricsData.advanced_analysis || {};

  return (
    <div className="calculated-metrics-container">
      <div className={`calculated-metrics-header ${animateReady ? 'fade-in' : ''}`}>
        <div className="calculated-metrics-title">
          <span className="icon">📊</span>
          <span>Calculated Metrics</span>
        </div>
        <div className="calculated-metrics-refresh">
          <button type="button" onClick={loadMetrics} className="refresh-button" disabled={loading}>
            🔄 Aktualisieren
          </button>
          <span className="last-updated">
            {lastUpdated && `Aktualisiert: ${formatTimeAgo(lastUpdated)}`}
          </span>
        </div>
      </div>

      <BasicIndicatorsSection basicIndicators={basicIndicators} formatCurrency={formatCurrency} />

      <ValuationScoresSection valuationScores={valuationScores} animateReady={animateReady} />

      <RiskAndVwapSection
        stockId={stockId}
        basicIndicators={basicIndicators}
        advancedAnalysis={advancedAnalysis}
        vwapData={vwapData}
        vwapFallbackUsed={vwapFallbackUsed}
        formatCurrency={formatCurrency}
      />
    </div>
  );
}

export default CalculatedMetricsTab;
