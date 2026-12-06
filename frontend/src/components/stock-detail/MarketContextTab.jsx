import React from 'react';
import { LineChart, Line, CartesianGrid, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { useBenchmarkComparison, BENCHMARK_PERIODS } from '../../hooks/useBenchmarkComparison';
import styles from '../StockDetailPage.module.css';

export function MarketContextTab({
  stock,
  benchmarkSymbol,
  setBenchmarkSymbol,
  benchmarkPeriod,
  setBenchmarkPeriod,
  isActive
}) {
  const { data: benchmarkData, isLoading: benchmarkLoading, error: benchmarkError } = useBenchmarkComparison(
    stock.id,
    benchmarkSymbol,
    benchmarkPeriod,
    isActive
  );

  return (
    <div className="tab-panel">
      <div className={styles.benchmarkControls}>
        <div>
          <label className={styles.fieldLabel}>Benchmark</label>
          <br />
          <input
            value={benchmarkSymbol}
            onChange={(e) => setBenchmarkSymbol(e.target.value.trim())}
            className={styles.fieldInput}
            placeholder="^GSPC"
          />
        </div>
        <div>
          <label className={styles.fieldLabel}>Zeitraum</label>
          <br />
          <select
            value={benchmarkPeriod}
            onChange={(e) => setBenchmarkPeriod(e.target.value)}
            className={styles.fieldInput}
          >
            {BENCHMARK_PERIODS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </div>

      {benchmarkLoading && <div>Lade Benchmark Daten…</div>}
      {benchmarkError && <div className={styles.error}>Fehler: {String(benchmarkError.message || benchmarkError)}</div>}

      {benchmarkData && !benchmarkLoading && !benchmarkError && (
        <>
          <div className="data-section">
            <h3>Relative Performance</h3>
            <div className={styles.benchmarkChart}>
              <ResponsiveContainer>
                <LineChart data={benchmarkData.relative_performance_series} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="#eee" strokeDasharray="3 3" />
                  <XAxis dataKey="date" minTickGap={24} />
                  <YAxis domain={['auto', 'auto']} />
                  <Tooltip formatter={(val, name) => [val, name]} />
                  <Legend />
                  <Line type="monotone" dataKey="stock" stroke="#2563eb" dot={false} name={stock.ticker_symbol} />
                  <Line type="monotone" dataKey="benchmark" stroke="#9333ea" dot={false} name={benchmarkSymbol} />
                  <Line type="monotone" dataKey="relative" stroke="#16a34a" dot={false} name="Outperformance" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="data-section">
            <h3>Benchmark Kennzahlen</h3>
            <div className="detail-grid">
              <div className="detail-item">
                <strong>Beta</strong>
                {benchmarkData.beta != null ? benchmarkData.beta.toFixed(2) : '—'}
              </div>
              <div className="detail-item">
                <strong>Beta Klassifizierung</strong>
                {benchmarkData.beta_class || '—'}
              </div>
              <div className="detail-item">
                <strong>Korrelation</strong>
                {benchmarkData.correlation != null ? benchmarkData.correlation.toFixed(2) : '—'}
              </div>
              <div className="detail-item">
                <strong>Korrelation Stärke</strong>
                {benchmarkData.correlation_class || '—'}
              </div>
              <div className="detail-item">
                <strong>Outperformance</strong>
                {benchmarkData.outperformance != null ? `${benchmarkData.outperformance >= 0 ? '+' : ''}${benchmarkData.outperformance.toFixed(2)}` : '—'}
              </div>
              <div className="detail-item">
                <strong>Max Drawdown Aktie</strong>
                {benchmarkData.drawdown_comparison?.stock_max_drawdown != null
                  ? `${(benchmarkData.drawdown_comparison.stock_max_drawdown * 100).toFixed(2)}%`
                  : '—'}
              </div>
              <div className="detail-item">
                <strong>Max Drawdown Benchmark</strong>
                {benchmarkData.drawdown_comparison?.benchmark_max_drawdown != null
                  ? `${(benchmarkData.drawdown_comparison.benchmark_max_drawdown * 100).toFixed(2)}%`
                  : '—'}
              </div>
              <div className="detail-item">
                <strong>Datenpunkte</strong>
                {benchmarkData.data_points}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default MarketContextTab;
