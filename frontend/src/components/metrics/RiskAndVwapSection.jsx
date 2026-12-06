import React from 'react';
import MetricTooltip from '../MetricTooltip';
import DrawdownChartTooltip from '../DrawdownChartTooltip';
import styles from '../stock-detail/CalculatedMetricsTab.module.css';
import {
  formatMetricNumber,
  getScoreClass,
  getScoreLabel,
  clampPercent,
  getRiskRatingLabel
} from './metricFormatters';

export function RiskAndVwapSection({
  stockId,
  basicIndicators,
  advancedAnalysis,
  vwapData,
  vwapFallbackUsed,
  formatCurrency
}) {
  const vwapCurrent = (vwapData && vwapData.current) || basicIndicators.vwap || null;
  const currentPriceForVwap = (vwapData && vwapData.currentPrice) || basicIndicators.current_price || null;
  const hasVwapComparison = currentPriceForVwap !== null && vwapCurrent !== null && vwapCurrent !== 0;
  const vwapDiffPercent = hasVwapComparison ? ((currentPriceForVwap - vwapCurrent) / vwapCurrent) * 100 : null;
  const isAboveVwap = hasVwapComparison && currentPriceForVwap > vwapCurrent;

  return (
    <div className="metrics-phase-section">
      <div className="phase-section-header phase-3">
        <span>ADVANCED ANALYSIS</span>
      </div>
      <div className="phase-section-body">
        <div className="metrics-grid">
          <div className="metric-box">
            <div className="metric-box-title">📈 Technical Indicators</div>
            <div className="metric-box-content">
              <div className="metric-item">
                <span className="metric-item-label">
                  <MetricTooltip
                    title="MACD"
                    description="Moving Average Convergence Divergence - Momentum-Indikator. Kaufsignal wenn MACD > Signal."
                  >
                    <span>MACD</span>
                  </MetricTooltip>
                </span>
                <span className="metric-item-value">
                  {formatMetricNumber(advancedAnalysis.macd, 2)}
                  {advancedAnalysis.macd && advancedAnalysis.macd_signal && (
                    <span className={`metric-badge-small ${advancedAnalysis.macd > advancedAnalysis.macd_signal ? 'buy' : 'sell'}`}>
                      {advancedAnalysis.macd > advancedAnalysis.macd_signal ? 'BUY ↑' : 'SELL ↓'}
                    </span>
                  )}
                </span>
              </div>
              <div className="metric-item">
                <span className="metric-item-label">MACD Signal</span>
                <span className="metric-item-value">{formatMetricNumber(advancedAnalysis.macd_signal, 2)}</span>
              </div>
              <div className="metric-item">
                <span className="metric-item-label">
                  <MetricTooltip
                    title="Stochastic %K"
                    description="Momentum-Indikator. >80: Überkauft, <20: Überverkauft, 20-80: Neutral"
                  >
                    <span>Stochastic %K</span>
                  </MetricTooltip>
                </span>
                <span className="metric-item-value">
                  {formatMetricNumber(advancedAnalysis.stochastic_k, 1, '%')}
                  {advancedAnalysis.stochastic_k && (
                    <span
                      className={`metric-badge-small ${
                        advancedAnalysis.stochastic_k > 80
                          ? 'sell'
                          : advancedAnalysis.stochastic_k < 20
                            ? 'buy'
                            : 'neutral'
                      }`}
                    >
                      {advancedAnalysis.stochastic_k > 80
                        ? 'Überkauft'
                        : advancedAnalysis.stochastic_k < 20
                          ? 'Überverkauft'
                          : 'Neutral'}
                    </span>
                  )}
                </span>
              </div>
              <div className="metric-item">
                <span className="metric-item-label">RSI (14)</span>
                <span className="metric-item-value">{formatMetricNumber(advancedAnalysis.rsi, 1)}</span>
              </div>
            </div>
          </div>

          <div className="metric-box">
            <div className="metric-box-title">⚠️ Risk Metrics</div>
            <div className="metric-box-content">
              <div className="metric-item">
                <span className="metric-item-label">
                  <MetricTooltip
                    title="Volatility (30d)"
                    description="Annualisierte Volatilität der letzten 30 Tage. Höhere Werte = höheres Risiko."
                  >
                    <span>Volatility (30d)</span>
                  </MetricTooltip>
                </span>
                <span className="metric-item-value">
                  {formatMetricNumber(advancedAnalysis.volatility_30d, 2, '%')}
                  {advancedAnalysis.volatility_rating && (
                    <span className={`metric-badge-small ${advancedAnalysis.volatility_rating.replace('_', '-')}`}>
                      {getRiskRatingLabel(advancedAnalysis.volatility_rating)}
                    </span>
                  )}
                </span>
              </div>
              <div className="metric-item">
                <span className="metric-item-label">
                  <DrawdownChartTooltip stockId={stockId} maxDrawdown={advancedAnalysis.max_drawdown}>
                    <span>Max Drawdown</span>
                  </DrawdownChartTooltip>
                </span>
                <span className="metric-item-value">{formatMetricNumber(advancedAnalysis.max_drawdown, 2, '%')}</span>
              </div>
              <div className="metric-item">
                <span className="metric-item-label">
                  <MetricTooltip
                    title="Beta"
                    description="Volatilität im Vergleich zum Markt (S&P 500). >1: volatiler als Markt, <1: weniger volatil"
                  >
                    <span>Beta</span>
                  </MetricTooltip>
                </span>
                <span className="metric-item-value">
                  {formatMetricNumber(advancedAnalysis.beta, 2)}
                  {advancedAnalysis.beta && (
                    <span className={styles.inlineNoteSm}>
                      ({formatMetricNumber(Math.abs(advancedAnalysis.beta - 1) * 100, 0)}%{' '}
                      {advancedAnalysis.beta > 1 ? 'volatiler' : 'stabiler'})
                    </span>
                  )}
                </span>
              </div>
            </div>
          </div>

          {vwapCurrent !== null && (
            <div className="metric-box">
              <div className="metric-box-title">💧 VWAP - Volume Weighted Average Price</div>
              <div className="metric-box-content">
                <div className="metric-item">
                  <span className="metric-item-label">
                    <MetricTooltip
                      title="VWAP (20)"
                      description="Volume Weighted Average Price - durchschnittlicher Preis gewichtet nach Volumen über 20 Tage. Wichtiger Benchmark für institutionelle Trader."
                    >
                      <span>VWAP (20)</span>
                    </MetricTooltip>
                  </span>
                  <span className="metric-item-value">{formatCurrency(vwapCurrent)}</span>
                </div>

                <div className="metric-item">
                  <span className="metric-item-label">Current Price</span>
                  <span className="metric-item-value">
                    {currentPriceForVwap !== null ? formatCurrency(currentPriceForVwap) : 'n/a'}
                  </span>
                </div>

                {vwapFallbackUsed && vwapData && (
                  <div className={styles.vwapNote}>
                    ℹ️ VWAP wurde clientseitig berechnet (letzte 20 Tage)
                  </div>
                )}

                <div className="metric-item">
                  <span className="metric-item-label">Distance to VWAP</span>
                  <span
                    className={`metric-item-value ${isAboveVwap ? styles.vwapDistancePositive : styles.vwapDistanceNegative}`}
                  >
                    {hasVwapComparison
                      ? `${isAboveVwap ? '+' : ''}${formatMetricNumber(vwapDiffPercent, 2)}${isAboveVwap ? ' ↑' : ' ↓'}`
                      : 'n/a'}
                  </span>
                </div>

                <div className={`${styles.vwapSignalBox} ${isAboveVwap ? styles.vwapSignalBullish : styles.vwapSignalBearish}`}>
                  <div className={styles.vwapSignalTitle}>
                    <strong>{isAboveVwap ? '📈 Bullish Signal' : '📉 Bearish Signal'}</strong>
                  </div>
                  <div className={styles.vwapSignalBody}>
                    {isAboveVwap ? (
                      <>
                        ✅ Preis über VWAP → Käufer dominieren
                        <br />
                        ✅ Institutioneller Support vorhanden
                        <br />
                        ✅ VWAP kann als dynamischer Support dienen
                      </>
                    ) : (
                      <>
                        ⚠️ Preis unter VWAP → Verkäufer dominieren
                        <br />
                        ⚠️ Institutioneller Druck vorhanden
                        <br />
                        ⚠️ VWAP kann als Widerstand wirken
                      </>
                    )}
                  </div>
                </div>

                <div className={styles.vwapTipBox}>
                  💡 <strong>Trading Tip:</strong>{' '}
                  {isAboveVwap
                    ? 'Long-Positionen bevorzugen. Bei Rücksetzer auf VWAP als Entry nutzen.'
                    : 'Vorsicht bei Long-Positionen. Warten bis Preis über VWAP steigt.'}
                </div>
              </div>
            </div>
          )}

          {advancedAnalysis.atr_current && (
            <div className="metric-box">
              <div className="metric-box-title">🎯 ATR &amp; Stop-Loss Levels</div>
              <div className="metric-box-content">
                <div className="metric-item">
                  <span className="metric-item-label">
                    <MetricTooltip
                      title="ATR (14)"
                      description="Average True Range - misst die durchschnittliche Preisbewegung. Wichtig für Stop-Loss-Platzierung."
                    >
                      <span>ATR (14)</span>
                    </MetricTooltip>
                  </span>
                  <span className="metric-item-value">
                    {formatCurrency(advancedAnalysis.atr_current)}
                    <span className={styles.inlineNoteSm}>
                      ({formatMetricNumber(advancedAnalysis.atr_percentage, 2)}% des Preises)
                    </span>
                    {advancedAnalysis.volatility_rating && (
                      <span className={`metric-badge-small ${advancedAnalysis.volatility_rating.replace('_', '-')} ${styles.badgeOffset}`}>
                        {getRiskRatingLabel(advancedAnalysis.volatility_rating)}
                      </span>
                    )}
                  </span>
                </div>

                <div className={styles.atrGroup}>
                  <div className={styles.atrGroupTitle}>📊 Stop-Loss Empfehlungen (Long Position):</div>
                  <div className={`metric-item ${styles.atrRow}`}>
                    <span className={`metric-item-label ${styles.atrStopConservative}`}>🟡 Conservative (1.5x ATR)</span>
                    <span className={`metric-item-value ${styles.atrStopConservative} ${styles.atrValueBold}`}>
                      {formatCurrency(advancedAnalysis.stop_loss_conservative)}
                    </span>
                  </div>
                  <div className={`metric-item ${styles.atrRow}`}>
                    <span className={`metric-item-label ${styles.atrStopStandard}`}>🟠 Standard (2x ATR)</span>
                    <span className={`metric-item-value ${styles.atrStopStandard} ${styles.atrValueBold}`}>
                      {formatCurrency(advancedAnalysis.stop_loss_standard)}
                    </span>
                  </div>
                  <div className={`metric-item ${styles.atrRowLast}`}>
                    <span className={`metric-item-label ${styles.atrStopAggressive}`}>🔴 Aggressive (3x ATR)</span>
                    <span className={`metric-item-value ${styles.atrStopAggressive} ${styles.atrValueBold}`}>
                      {formatCurrency(advancedAnalysis.stop_loss_aggressive)}
                    </span>
                  </div>
                </div>

                <div className={`${styles.atrGroup} ${styles.atrGroupProfit}`}>
                  <div className={styles.atrGroupTitle}>🎯 Take-Profit Empfehlungen:</div>
                  <div className={`metric-item ${styles.atrRow} ${styles.atrRowProfit}`}>
                    <span className={`metric-item-label ${styles.atrProfitConservative}`}>Conservative (2x ATR)</span>
                    <span className={`metric-item-value ${styles.atrProfitConservative} ${styles.atrValueBold}`}>
                      {formatCurrency(advancedAnalysis.take_profit_conservative)}
                    </span>
                  </div>
                  <div className={`metric-item ${styles.atrRow} ${styles.atrRowProfit}`}>
                    <span className={`metric-item-label ${styles.atrProfitStandard}`}>Standard (3x ATR)</span>
                    <span className={`metric-item-value ${styles.atrProfitStandard} ${styles.atrValueBold}`}>
                      {formatCurrency(advancedAnalysis.take_profit_standard)}
                    </span>
                  </div>
                  <div className={`metric-item ${styles.atrRowLast}`}>
                    <span className={`metric-item-label ${styles.atrProfitAggressive}`}>Aggressive (4x ATR)</span>
                    <span className={`metric-item-value ${styles.atrProfitAggressive} ${styles.atrValueBold}`}>
                      {formatCurrency(advancedAnalysis.take_profit_aggressive)}
                    </span>
                  </div>
                </div>

                {advancedAnalysis.risk_reward_ratio && (
                  <div className={styles.riskRewardBanner}>
                    <span className={styles.riskRewardText}>
                      ⚖️ <strong>Risk/Reward Ratio (2x:3x ATR):</strong> 1:{formatMetricNumber(advancedAnalysis.risk_reward_ratio, 1)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="metric-box">
            <div className="metric-box-title">🎯 Risk-Adjusted Performance</div>
            <div className="metric-box-content">
              <div className="metric-item">
                <span className="metric-item-label">
                  <MetricTooltip
                    title="Sharpe Ratio"
                    description="Rendite pro Risikoeinheit. Höhere Werte sind besser."
                    interpretation={[
                      { range: '> 1.0', label: 'Exzellent', isCurrent: advancedAnalysis.sharpe_ratio > 1.0 },
                      {
                        range: '0.5-1.0',
                        label: 'Gut',
                        isCurrent: advancedAnalysis.sharpe_ratio >= 0.5 && advancedAnalysis.sharpe_ratio <= 1.0
                      },
                      {
                        range: '0-0.5',
                        label: 'Schwach',
                        isCurrent: advancedAnalysis.sharpe_ratio >= 0 && advancedAnalysis.sharpe_ratio < 0.5
                      },
                      { range: '< 0', label: 'Schlecht', isCurrent: advancedAnalysis.sharpe_ratio < 0 }
                    ]}
                  >
                    <span>Sharpe Ratio</span>
                  </MetricTooltip>
                </span>
                <span className="metric-item-value">
                  {formatMetricNumber(advancedAnalysis.sharpe_ratio, 2)}
                  {advancedAnalysis.sharpe_ratio && (
                    <span
                      className={`metric-badge-small ${
                        advancedAnalysis.sharpe_ratio > 1.0
                          ? 'buy'
                          : advancedAnalysis.sharpe_ratio > 0.5
                            ? 'neutral'
                            : 'sell'
                      }`}
                    >
                      {advancedAnalysis.sharpe_ratio > 1.0
                        ? 'Exzellent'
                        : advancedAnalysis.sharpe_ratio > 0.5
                          ? 'Gut'
                          : 'Schwach'}
                    </span>
                  )}
                </span>
              </div>
              <div className="metric-item">
                <span className="metric-item-label">
                  <MetricTooltip
                    title="Alpha"
                    description="Überrendite im Vergleich zum Markt. Positiv = Outperformance, Negativ = Underperformance"
                  >
                    <span>Alpha</span>
                  </MetricTooltip>
                </span>
                <span className="metric-item-value">
                  {formatMetricNumber(advancedAnalysis.alpha, 2, '%')}
                  {advancedAnalysis.alpha && (
                    <span className={styles.alphaIcon}>{advancedAnalysis.alpha > 0 ? '🚀' : '📉'}</span>
                  )}
                </span>
              </div>
              <div className="metric-item">
                <span className="metric-item-label">Treynor Ratio</span>
                <span className="metric-item-value">{formatMetricNumber(advancedAnalysis.treynor_ratio, 2)}</span>
              </div>
              <div className="metric-item">
                <span className="metric-item-label">Sortino Ratio</span>
                <span className="metric-item-value">{formatMetricNumber(advancedAnalysis.sortino_ratio, 2)}</span>
              </div>
              <div className="metric-item">
                <span className="metric-item-label">Information Ratio</span>
                <span className="metric-item-value">{formatMetricNumber(advancedAnalysis.information_ratio, 2)}</span>
              </div>
            </div>
          </div>

          <div className="metric-box">
            <div className="metric-box-title">⭐ Risk-Adjusted Score</div>
            <div className="metric-box-content">
              <div className={styles.riskScoreCard}>
                <div className={styles.riskScoreValue}>
                  {formatMetricNumber(advancedAnalysis.risk_adjusted_performance_score, 1)}
                  <span className={styles.riskScoreDenominator}>/100</span>
                </div>
                <div className={`score-bar ${styles.riskScoreBar}`}>
                  <div
                    className={`score-bar-fill ${getScoreClass(advancedAnalysis.risk_adjusted_performance_score)}`}
                    style={{ width: `${clampPercent(advancedAnalysis.risk_adjusted_performance_score)}%` }}
                  />
                </div>
                <div className={`score-badge ${getScoreClass(advancedAnalysis.risk_adjusted_performance_score)}`}>
                  {getScoreLabel(advancedAnalysis.risk_adjusted_performance_score)}
                </div>

                {advancedAnalysis.sharpe_contribution !== undefined && (
                  <div className={styles.contributionsBox}>
                    <div className={styles.contributionsTitle}>Beiträge zum Score:</div>
                    {[
                      ['Sharpe Ratio:', advancedAnalysis.sharpe_contribution],
                      ['Alpha:', advancedAnalysis.alpha_contribution],
                      ['Treynor Ratio:', advancedAnalysis.treynor_contribution],
                      ['Sortino Ratio:', advancedAnalysis.sortino_contribution],
                      ['Information Ratio:', advancedAnalysis.information_ratio_contribution]
                    ].map(([label, val]) => (
                      <div key={label} className={styles.contributionRow}>
                        <span>{label}</span>
                        <strong>{formatMetricNumber(val, 1)} Punkte</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default RiskAndVwapSection;
