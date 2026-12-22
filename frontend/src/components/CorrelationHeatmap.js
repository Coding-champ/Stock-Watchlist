import React, { useState, useMemo } from 'react';
import { useCorrelationMatrix } from '../hooks/useCorrelationMatrix';
import { formatDisplayNumber } from '../utils/numberFormatting';
import styles from './CorrelationHeatmap.module.css';

// Simple continuous color scale from -1 (red) -> 0 (white) -> +1 (green)
function getColor(value) {
  if (value === null || value === undefined || Number.isNaN(value)) return '#ccc';
  const v = Math.max(-1, Math.min(1, value));
  if (v === 0) return '#ffffff';
  if (v < 0) {
    // interpolate red (#dc2626) -> white
    const t = (v + 1); // v=-1 => 0, v=0 => 1
    const r = Math.round(0xdc * t + 0xff * (1 - t));
    const g = Math.round(0x26 * t + 0xff * (1 - t));
    const b = Math.round(0x26 * t + 0xff * (1 - t));
    return `rgb(${r},${g},${b})`;
  }
  // v>0 interpolate white -> green (#16a34a)
  const t = v; // 0->0, 1->1
  const r = Math.round(0xff * (1 - t) + 0x16 * t);
  const g = Math.round(0xff * (1 - t) + 0xa3 * t);
  const b = Math.round(0xff * (1 - t) + 0x4a * t);
  return `rgb(${r},${g},${b})`;
}

function CorrelationHeatmap({ defaultSymbols = ['^GSPC','^IXIC','^GDAXI','^FTSE','^N225'], defaultPeriod='1y' }) {
  const [symbolsInput, setSymbolsInput] = useState(defaultSymbols.join(','));
  const [period, setPeriod] = useState(defaultPeriod);
  const symbols = useMemo(() => symbolsInput.split(',').map(s => s.trim()).filter(Boolean), [symbolsInput]);
  const { data, isLoading, error } = useCorrelationMatrix(symbols, period, true);

  const matrix = data?.matrix || [];
  const labels = data?.symbols || symbols;

  return (
    <div className="panel panel--heatmap">
      <div className="panel__header">
        <div className="panel__title-group">
          <h2 className="panel__title">Korrelationsmatrix</h2>
          <p className="panel__subtitle">Tägliche Rendite-Korrelationen · Zeitraum: {period}</p>
        </div>
      </div>
      <div className="panel__body">
        <div className={styles.controls}>
          <div className={styles.symbolField}>
            <label className={styles.fieldLabel}>Indizes (Komma-getrennt)</label>
            <input
              value={symbolsInput}
              onChange={e => setSymbolsInput(e.target.value)}
              className={styles.fieldInput}
              placeholder="^GSPC,^IXIC,^GDAXI"
            />
          </div>
          <div className={styles.periodField}>
            <label className={styles.fieldLabel}>Zeitraum</label>
            <select
              value={period}
              onChange={e => setPeriod(e.target.value)}
              className={styles.fieldInput}
            >
              {['1mo','3mo','6mo','1y','2y','5y'].map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
        </div>

        {isLoading && <div>Lade Korrelationsdaten…</div>}
        {error && <div className={styles.error}>Fehler: {String(error.message || error)}</div>}
        {data?.error && <div className={styles.error}>{data.error}</div>}

        {!isLoading && !error && matrix.length > 0 && (
          <div className={styles.tableScroll}>
            <table
              className={`table ${styles.matrixTable}`}
              style={{ '--matrix-min-width': `${labels.length * 70}px` }}
            >
              <thead>
                <tr>
                  <th className={styles.cornerHeading}>Index</th>
                  {labels.map(l => (
                    <th key={l} className={styles.columnHeading}>{l}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {labels.map((rowLabel, i) => (
                  <tr key={rowLabel}>
                    <th className={styles.rowHeading}>{rowLabel}</th>
                    {labels.map((colLabel, j) => {
                      const val = matrix[i][j];
                      const color = getColor(val);
                      return (
                        <td
                          key={colLabel}
                          title={`${rowLabel} vs ${colLabel}: ${formatDisplayNumber(val)}`}
                          className={styles.cell}
                          style={{
                            '--cell-background': color,
                            '--cell-color': Math.abs(val) > 0.75 ? '#fff' : '#222',
                            '--cell-weight': Math.abs(val) > 0.85 ? 600 : 400
                          }}
                        >
                          {i===j ? formatDisplayNumber(1) : (val!=null ? formatDisplayNumber(val) : '—')}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className={styles.legend}>Grün = hohe positive Korrelation · Rot = hohe negative Korrelation · Weiß = neutral</div>
          </div>
        )}
      </div>
    </div>
  );
}

export default CorrelationHeatmap;
