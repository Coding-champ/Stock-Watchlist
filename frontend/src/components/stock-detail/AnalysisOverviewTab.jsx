import React from 'react';
import CalculatedMetricsTab from './CalculatedMetricsTab';
import { formatNumber, formatCompactNumber } from '../../contracts/formatting';
import styles from '../StockDetailPage.module.css';

export function AnalysisOverviewTab({ stock, extendedData, isActive, chartLatestVwap }) {
  const formatPercentFromDecimal = (value) => formatNumber(value * 100, 2, '%');
  const riskMetrics =
    extendedData?.risk_metrics ??
    extendedData?.riskMetrics ??
    extendedData?.riskMetricsSummary ??
    extendedData?.statistics?.risk_metrics ??
    extendedData?.statistics ??
    {};

  return (
    <div className="tab-panel">
      <div className="data-section">
        <h3>Handelsvolumen</h3>
        <div className="detail-grid">
          <div className="detail-item">
            <strong>Tagesvolumen</strong>
                      {formatCompactNumber(extendedData?.volume_data?.volume)}
          </div>
          <div className="detail-item">
            <strong>Durchschnittsvolumen</strong>
                      {formatCompactNumber(extendedData?.volume_data?.average_volume)}
          </div>
          <div className="detail-item">
            <strong>10-Tage Durchschnitt</strong>
                      {formatCompactNumber(extendedData?.volume_data?.average_volume_10days)}
          </div>
        </div>
      </div>

      <div className="data-section">
        <h3>⚠️ Volatilität &amp; Risiko</h3>
        <div className="detail-grid">
          <div className="detail-item">
            <strong>Beta</strong>
            {formatNumber(riskMetrics?.beta)}
          </div>
          <div className="detail-item">
            <strong>30-Tage Volatilität</strong>
            {formatPercentFromDecimal(riskMetrics?.volatility_30d)}
          </div>
          <div className="detail-item">
            <strong>Aktien im Umlauf</strong>
                      {formatCompactNumber(riskMetrics?.shares_outstanding)}
          </div>
          <div className="detail-item">
            <strong>Free Float</strong>
                      {formatCompactNumber(riskMetrics?.float_shares)}
          </div>
          <div className="detail-item">
            <strong>Insider-Anteil</strong>
            {formatPercentFromDecimal(riskMetrics?.held_percent_insiders)}
          </div>
          <div className="detail-item">
            <strong>Institutionsanteil</strong>
            {formatPercentFromDecimal(riskMetrics?.held_percent_institutions)}
          </div>
          <div className="detail-item" title="Anzahl der leerverkauften Aktien (ungefähr)">
            <strong>Short Interest</strong>
                      {formatCompactNumber(riskMetrics?.short_interest)}
          </div>
          <div className="detail-item" title="Short Ratio: durchschnittliche Anzahl Tage, um Short-Positionen bei aktuellem Volumen zu decken">
            <strong>Short Ratio</strong>
            {(() => {
              const sr = riskMetrics?.short_ratio;
              if (sr === null || sr === undefined) return '-';
              const num = Number(sr);
              if (Number.isNaN(num)) return '-';
              const isHigh = num > 5;
              return (
                <span className={isHigh ? styles.shortRatioHigh : undefined}>
                  {formatNumber(num, 2)}
                  {isHigh ? ' ⚠️' : ''}
                </span>
              );
            })()}
          </div>
          <div className="detail-item" title="Prozentualer Anteil der leerverkauften Aktien (als Prozent)">
            <strong>Short %</strong>
            {(() => {
              const sp = riskMetrics?.short_percent;
              if (sp === null || sp === undefined) return '-';
              const num = Number(sp);
              if (Number.isNaN(num)) return '-';
              const decimal = Math.abs(num) > 1 ? num / 100.0 : num;
              return formatPercentFromDecimal(decimal);
            })()}
          </div>
        </div>
      </div>

      <CalculatedMetricsTab
        stockId={stock.id}
        isActive={isActive}
        prefetch={true}
        chartLatestVwap={chartLatestVwap}
      />
    </div>
  );
}

export default AnalysisOverviewTab;
