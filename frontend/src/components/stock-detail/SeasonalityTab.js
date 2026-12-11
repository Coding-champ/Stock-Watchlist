import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import PropTypes from 'prop-types';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
  Legend,
} from 'recharts';
import { apiJson } from '../../hooks/useApiQuery';
import { queryKeys } from '../../utils/queryKeys';
import styles from './SeasonalityTab.module.css';
import '../../styles/skeletons.css';

const PERIODS = [
  { key: '5y', label: '5 Jahre' },
  { key: '10y', label: '10 Jahre' },
  { key: '15y', label: '15 Jahre' },
  { key: 'all', label: 'Gesamt' },
];

const formatPercent = (value) => {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '-';
  const num = Number(value);
  const sign = num > 0 ? '+' : '';
  return sign + new Intl.NumberFormat(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 2 }).format(num) + '%';
};

const colorForIndex = (i) => {
  const hue = (i * 40) % 360;
  return `hsl(${hue} 60% 40%)`;
};

function CustomTooltip({ active, payload, label, visibleSeriesKeys }) {
  if (!active || !payload || payload.length === 0) return null;

  const visibleItems = payload.filter((item) => {
    const key = item.dataKey;
    if (item.value === null || item.value === undefined) return false;
    if (!key) return true;
    if (key === 'avg_return') return true;
    if (key === 'avg_trend') return visibleSeriesKeys && visibleSeriesKeys.has('avg_trend');
    return visibleSeriesKeys && visibleSeriesKeys.has(key);
  });

  if (visibleItems.length === 0) return null;

  return (
    <div className={styles.customTooltip}>
      <div className={styles.tooltipLabel}>{label}</div>
      <div className={styles.tooltipItems}>
        {visibleItems.map((it) => (
          <div key={it.dataKey || it.name} className={styles.tooltipRow}>
            <div style={{ color: it.color || '#000' }}>{it.name || it.dataKey}</div>
            <div className={styles.tooltipValue}>{formatPercent(it.value)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function buildSeasonalityUrl(stockId, yearsBack, includeSeries) {
  const params = [];
  if (yearsBack !== null && yearsBack !== undefined) params.push(`years_back=${yearsBack}`);
  if (includeSeries) params.push('include_series=true');
  return `/stocks/${stockId}/seasonality${params.length ? '?' + params.join('&') : ''}`;
}

function SeasonalityTab({ stockId }) {
  const [hiddenSeriesKeys, setHiddenSeriesKeys] = useState(() => new Set());
  const [showLines, setShowLines] = useState(true);
  const [selectedPeriod, setSelectedPeriod] = useState('all');
  const hideFutureMonths = true;

  const baseYearsBack = selectedPeriod === 'all' ? null : selectedPeriod.replace('y', '');
  const baseIncludeSeries = baseYearsBack !== null && Number(baseYearsBack) <= 10;

  const baseQuery = useQuery({
    queryKey: queryKeys.stocks.seasonality(stockId, { yearsBack: baseYearsBack, includeSeries: baseIncludeSeries }),
    queryFn: ({ signal }) => apiJson(buildSeasonalityUrl(stockId, baseYearsBack, baseIncludeSeries), { signal }),
    enabled: Boolean(stockId),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false
  });

  const autoYearsBack = useMemo(() => {
    if (selectedPeriod !== 'all') return null;
    const avail = baseQuery.data?.available_years;
    if (!Array.isArray(avail)) return null;
    if (avail.length > 0 && avail.length <= 10) {
      return String(avail.length);
    }
    return null;
  }, [selectedPeriod, baseQuery.data]);

  const seriesQuery = useQuery({
    queryKey: queryKeys.stocks.seasonality(stockId, { yearsBack: autoYearsBack, includeSeries: true }),
    queryFn: ({ signal }) => apiJson(buildSeasonalityUrl(stockId, autoYearsBack, true), { signal }),
    enabled: Boolean(stockId && autoYearsBack),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false
  });

  const activeData = autoYearsBack && seriesQuery.data ? seriesQuery.data : baseQuery.data;
  const loading = baseQuery.isLoading || (Boolean(autoYearsBack) && seriesQuery.isLoading && !seriesQuery.data);
  const fetchError = baseQuery.error || seriesQuery.error;

  const { seasonality, series, availableRange, validationError } = useMemo(() => {
    if (!activeData) {
      return { seasonality: [], series: [], availableRange: null, validationError: null };
    }
    if (Array.isArray(activeData)) {
      return { seasonality: activeData, series: [], availableRange: null, validationError: null };
    }
    if (Array.isArray(activeData.seasonality)) {
      return {
        seasonality: activeData.seasonality,
        series: Array.isArray(activeData.series) ? activeData.series : [],
        availableRange: activeData.available_range || null,
        validationError: null,
      };
    }
    return {
      seasonality: [],
      series: [],
      availableRange: activeData.available_range || null,
      validationError: 'Ungültige Saisonalitätsdaten vom Server',
    };
  }, [activeData]);

  const error = fetchError ? 'Fehler beim Laden der Saisonalitätsdaten' : validationError;

  const visibleSeriesKeys = useMemo(() => {
    const keys = new Set();
    if (Array.isArray(series) && series.length > 0) {
      series.slice(0, 10).forEach((s) => {
        const key = `year_${s.year}`;
        if (!hiddenSeriesKeys.has(key)) keys.add(key);
      });
    }
    if (!hiddenSeriesKeys.has('avg_trend')) {
      keys.add('avg_trend');
    }
    return keys;
  }, [series, hiddenSeriesKeys]);

  const chartData = useMemo(() => {
    if (!Array.isArray(seasonality)) return [];

    const byMonth = seasonality.reduce((acc, row) => {
      acc[row.month] = row;
      return acc;
    }, {});

    const base = [];
    for (let m = 1; m <= 12; m++) {
      const row = byMonth[m] || {};
      base.push({
        month: m,
        month_name: row.month_name || new Date(0, m - 1).toLocaleString(undefined, { month: 'short' }),
        avg_return: row.avg_return === null || row.avg_return === undefined ? 0 : Number(row.avg_return),
        median_return: row.median_return === null || row.median_return === undefined ? null : Number(row.median_return),
        win_rate: row.win_rate === null || row.win_rate === undefined ? null : Number(row.win_rate),
        total_count: row.total_count === null || row.total_count === undefined ? null : row.total_count,
      });
    }

    if (Array.isArray(series) && series.length > 0) {
      const limited = series.slice(0, 10);
      const currentYear = new Date().getFullYear();
      const currentMonth = new Date().getMonth() + 1;
      limited.forEach((s) => {
        const yearKey = `year_${s.year}`;
        if (Array.isArray(s.monthly_closes) && s.monthly_closes.length >= 1) {
          const start = Number(s.monthly_closes[0]) || 0;
          for (let i = 0; i < 12; i++) {
            const monthIndex = i + 1;
            if (hideFutureMonths && Number(s.year) === currentYear && monthIndex > currentMonth) {
              base[i][yearKey] = null;
              continue;
            }
            const close = s.monthly_closes[i] === undefined || s.monthly_closes[i] === null ? null : Number(s.monthly_closes[i]);
            const norm = start === 0 || close === null ? null : ((close / start) - 1) * 100;
            base[i][yearKey] = Number.isFinite(norm) ? Number(norm.toFixed(2)) : null;
          }
        } else {
          for (let i = 0; i < 12; i++) base[i][yearKey] = null;
        }
      });

      const curr = series.find((s) => Number(s.year) === currentYear) || null;
      if (curr && Array.isArray(curr.monthly_ohlc) && curr.monthly_ohlc.length >= 1) {
        const startClose = curr.monthly_ohlc[0]?.close
          ? Number(curr.monthly_ohlc[0].close)
          : (curr.monthly_closes?.[0] ? Number(curr.monthly_closes[0]) : 0);
        for (let i = 0; i < 12; i++) {
          const mo = curr.monthly_ohlc[i] || { open: null, high: null, low: null, close: null };
          const norm = (v) => (startClose === 0 || v === null || v === undefined) ? null : ((Number(v) / startClose) - 1) * 100;
          const o = norm(mo.open);
          const h = norm(mo.high);
          const l = norm(mo.low);
          const c = norm(mo.close);
          base[i].current_open = Number.isFinite(o) ? Number(o.toFixed(2)) : null;
          base[i].current_high = Number.isFinite(h) ? Number(h.toFixed(2)) : null;
          base[i].current_low = Number.isFinite(l) ? Number(l.toFixed(2)) : null;
          base[i].current_close = Number.isFinite(c) ? Number(c.toFixed(2)) : null;
        }
      }
    }

    let cum = 0;
    base.forEach((b) => {
      cum += Number(b.avg_return) || 0;
      b.avg_trend = Number(cum.toFixed(2));
    });

    return base;
  }, [seasonality, series, hideFutureMonths]);

  const { leftDomain, rightDomain, leftTicks, rightTicks } = useMemo(() => {
    const leftVals = [];
    const rightVals = [];
    chartData.forEach((row) => {
      if (row.avg_return !== null && row.avg_return !== undefined && !Number.isNaN(Number(row.avg_return))) {
        leftVals.push(Number(row.avg_return));
      }
      Object.keys(row).forEach((k) => {
        if (['avg_return', 'median_return', 'month', 'month_name', 'win_rate', 'total_count'].includes(k)) return;
        const v = row[k];
        if (v !== null && v !== undefined && !Number.isNaN(Number(v))) {
          rightVals.push(Number(v));
        }
      });
    });

    const safeExtents = (arr) => {
      if (!arr || arr.length === 0) return [0, 1];
      let min = Math.min(...arr);
      let max = Math.max(...arr);
      if (min === max) {
        const pad = Math.abs(min) * 0.05 || 1;
        min -= pad;
        max += pad;
      }
      return [min, max];
    };

    let [lMin, lMax] = safeExtents(leftVals);
    let [rMin, rMax] = safeExtents(rightVals);
    lMin = Math.min(lMin, 0);
    lMax = Math.max(lMax, 0);
    rMin = Math.min(rMin, 0);
    rMax = Math.max(rMax, 0);

    const frac = (min, max) => (max === min ? 0.5 : (0 - min) / (max - min));
    const lFrac = frac(lMin, lMax);
    const rFrac = frac(rMin, rMax);

    let newLMin = lMin;
    let newLMax = lMax;
    let newRMin = rMin;
    let newRMax = rMax;

    if (lFrac > 0 && lFrac < 1) {
      const desiredRMax = rMin + (0 - rMin) / lFrac;
      if (desiredRMax >= rMax) {
        newRMax = desiredRMax;
      } else if (rFrac > 0 && rFrac < 1) {
        const desiredLMax = lMin + (0 - lMin) / rFrac;
        if (desiredLMax >= lMax) {
          newLMax = desiredLMax;
        } else {
          const maxAbs = Math.max(Math.abs(lMin), Math.abs(lMax), Math.abs(rMin), Math.abs(rMax)) || 1;
          newLMin = -maxAbs;
          newLMax = maxAbs;
          newRMin = -maxAbs;
          newRMax = maxAbs;
        }
      } else {
        const maxAbs = Math.max(Math.abs(lMin), Math.abs(lMax), Math.abs(rMin), Math.abs(rMax)) || 1;
        newLMin = -maxAbs;
        newLMax = maxAbs;
        newRMin = -maxAbs;
        newRMax = maxAbs;
      }
    } else {
      const maxAbs = Math.max(Math.abs(lMin), Math.abs(lMax), Math.abs(rMin), Math.abs(rMax)) || 1;
      newLMin = -maxAbs;
      newLMax = maxAbs;
      newRMin = -maxAbs;
      newRMax = maxAbs;
    }

    const padDomain = (min, max) => {
      const range = max - min || Math.abs(min) || 1;
      const pad = range * 0.06;
      return [min - pad, max + pad];
    };

    const [finalLMin, finalLMax] = padDomain(newLMin, newLMax);
    const [finalRMin, finalRMax] = padDomain(newRMin, newRMax);

    const computeTicks = (min, max, count = 9) => {
      if (min === max) return [min];
      const niceStep = (raw) => {
        if (!Number.isFinite(raw) || raw === 0) return 1;
        const p = Math.pow(10, Math.floor(Math.log10(raw)));
        const d = raw / p;
        let m = 10;
        if (d <= 1) m = 1;
        else if (d <= 2) m = 2;
        else if (d <= 2.5) m = 2.5;
        else if (d <= 5) m = 5;
        return m * p;
      };

      if (min >= 0 || max <= 0) {
        const step = niceStep((max - min) / Math.max(1, count - 1));
        const start = Math.floor(min / step) * step;
        const ticks = [];
        for (let t = start; t <= max + 1e-12 && ticks.length < count + 2; t += step) {
          ticks.push(Number(t.toFixed(2)));
        }
        if (ticks.length > count) ticks.length = count;
        while (ticks.length < count) ticks.push(Number((ticks[ticks.length - 1] + step).toFixed(2)));
        return ticks;
      }

      const half = Math.floor((count - 1) / 2);
      const maxAbs = Math.max(Math.abs(min), Math.abs(max));
      const step = niceStep(maxAbs / Math.max(1, half));
      const ticks = [];
      for (let i = -half; i <= half; i++) {
        ticks.push(Number((i * step).toFixed(2)));
      }
      if (ticks.length < count) ticks.push(Number(((half + 1) * step).toFixed(2)));
      return ticks;
    };

    const computedLeftTicks = computeTicks(finalLMin, finalLMax, 9).filter((t) => t >= finalLMin - 1e-8 && t <= finalLMax + 1e-8);
    const computedRightTicks = computeTicks(finalRMin, finalRMax, 9).filter((t) => t >= finalRMin - 1e-8 && t <= finalRMax + 1e-8);

    return {
      leftDomain: [finalLMin, finalLMax],
      rightDomain: [finalRMin, finalRMax],
      leftTicks: computedLeftTicks,
      rightTicks: computedRightTicks,
    };
  }, [chartData]);

  const bestMonth = Array.isArray(seasonality) && seasonality.length > 0
    ? seasonality.reduce((prev, curr) => (curr.avg_return > prev.avg_return ? curr : prev), seasonality[0])
    : null;
  const worstMonth = Array.isArray(seasonality) && seasonality.length > 0
    ? seasonality.reduce((prev, curr) => (curr.avg_return < prev.avg_return ? curr : prev), seasonality[0])
    : null;

  return (
    <div className={styles.seasonalityTab}>
      <div className={styles.periodsContainer}>
        {PERIODS.map((period) => (
          <button
            key={period.key}
            type="button"
            onClick={() => {
              setHiddenSeriesKeys(new Set());
              setSelectedPeriod(period.key);
            }}
            aria-pressed={selectedPeriod === period.key}
            aria-label={`Periode ${period.label} auswählen`}
            className={`${styles.btn} ${selectedPeriod === period.key ? styles.btnActive : ''}`}
          >
            {period.label}
          </button>
        ))}
      </div>

      {availableRange && (
        <div className={styles.availableRange}>
          Verfügbare Historie: {availableRange.start} — {availableRange.end}
        </div>
      )}
      {autoYearsBack && (
        <div className={styles.availableRangeNotice}>
          Hinweis: Darstellung auf die vorhandenen {autoYearsBack} Jahr(e) angepasst, damit Jahresreihen angezeigt werden.
        </div>
      )}

      {loading ? (
        <div className="loading" role="status" aria-live="polite">Lade Saisonalitätsdaten...</div>
      ) : error ? (
        <div className="error" role="alert" aria-live="assertive">{error}</div>
      ) : (
        <>
          <div className={styles.summaryContainer}>
            <div className={`${styles.card} ${styles.bestCard}`}>
              <div className={styles.smallLabel}><span className={styles.emoji}>↗️</span><div>Bester Monat</div></div>
              <div className={styles.month}>{bestMonth ? bestMonth.month_name : 'Keine Daten'}</div>
              <div className={styles.avg}>Durchschnitt: {bestMonth ? formatPercent(bestMonth.avg_return) : '-'}</div>
            </div>
            <div className={`${styles.card} ${styles.worstCard}`}>
              <div className={styles.smallLabel}><span className={styles.emoji}>↘️</span><div>Schlechtester Monat</div></div>
              <div className={styles.month}>{worstMonth ? worstMonth.month_name : 'Keine Daten'}</div>
              <div className={styles.avg}>Durchschnitt: {worstMonth ? formatPercent(worstMonth.avg_return) : '-'}</div>
            </div>
          </div>

          <div className={styles.seasonalityChart} aria-label="Saisonalität durchschnittliche Rendite pro Monat">
            <div className={styles.chartControls}>
              <button
                type="button"
                onClick={() => setShowLines((v) => !v)}
                className={`${styles.btn} ${showLines ? styles.btnActive : ''}`}
                aria-pressed={showLines}
              >
                {showLines ? 'Linien ausblenden' : 'Linien einblenden'}
              </button>
            </div>
            <ResponsiveContainer width="100%" height={480}>
              <ComposedChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 50 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month_name" angle={-40} textAnchor="end" interval={0} />
                <YAxis yAxisId="left" domain={leftDomain} ticks={leftTicks} tickFormatter={(val) => formatPercent(val)} />
                <YAxis yAxisId="right" domain={rightDomain} ticks={rightTicks} orientation="right" tickFormatter={(val) => formatPercent(val)} />
                <ReferenceLine y={0} stroke="#222" strokeWidth={3} strokeOpacity={0.95} />
                <Tooltip content={<CustomTooltip visibleSeriesKeys={visibleSeriesKeys} />} />
                <Legend
                  verticalAlign="top"
                  onClick={(evt) => {
                    if (!evt) return;
                    let key = null;
                    if (evt.dataKey) key = evt.dataKey;
                    else if (evt.value) {
                      if (evt.value === 'Durchschnitt' || evt.value === 'Average' || evt.value === 'avg_trend') {
                        key = 'avg_trend';
                      } else {
                        const rawYear = String(evt.value).replace(' (aktuell)', '');
                        key = `year_${rawYear}`;
                      }
                    }
                    if (!key) return;
                    setHiddenSeriesKeys((prev) => {
                      const next = new Set(prev);
                      if (next.has(key)) next.delete(key);
                      else next.add(key);
                      return next;
                    });
                  }}
                />

                <Bar dataKey="avg_return" barSize={18} yAxisId="left">
                  {chartData.map((entry, idx) => (
                    <Cell key={`cell-${idx}`} fill={Number(entry.avg_return) > 0 ? '#4caf50' : '#e53935'} />
                  ))}
                </Bar>

                {showLines && Array.isArray(series) && series.slice(0, 10).map((s, i) => {
                  const key = `year_${s.year}`;
                  const visible = visibleSeriesKeys.has(key);
                  const currentYear = new Date().getFullYear();
                  const isCurrent = Number(s.year) === currentYear;
                  const baseStroke = isCurrent ? '#1565c0' : colorForIndex(i);
                  return (
                    <Line
                      key={`line-${s.year}`}
                      type="monotone"
                      dataKey={key}
                      stroke={visible ? baseStroke : '#9e9e9e'}
                      strokeWidth={isCurrent ? (visible ? 3 : 1.5) : (visible ? 1.5 : 1.25)}
                      opacity={visible ? (isCurrent ? 0.95 : 0.45) : 0.28}
                      dot={false}
                      name={isCurrent ? `${s.year} (aktuell)` : String(s.year)}
                      yAxisId="right"
                      strokeDasharray={visible ? undefined : '4 4'}
                    />
                  );
                })}

                <Line
                  type="monotone"
                  dataKey="avg_trend"
                  stroke={visibleSeriesKeys.has('avg_trend') ? '#111' : '#9e9e9e'}
                  strokeWidth={visibleSeriesKeys.has('avg_trend') ? 3 : 1.5}
                  dot={false}
                  name="Durchschnitt"
                  yAxisId="right"
                  opacity={visibleSeriesKeys.has('avg_trend') ? 1 : 0.28}
                  strokeDasharray={visibleSeriesKeys.has('avg_trend') ? undefined : '4 4'}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className={`scroll-shadow ${styles.tableContainer}`}>
            <table className={`table ${styles.seasonalityTable}`}>
              <thead>
                <tr>
                  <th>Monat</th>
                  <th>Ø Return</th>
                  <th>Median</th>
                  <th>Win Rate</th>
                  <th>Anzahl</th>
                </tr>
              </thead>
              <tbody>
                {seasonality.map((row) => {
                  const avg = (row.avg_return === null || row.avg_return === undefined || Number.isNaN(Number(row.avg_return)))
                    ? null
                    : Number(row.avg_return);
                  const med = (row.median_return === null || row.median_return === undefined || Number.isNaN(Number(row.median_return)))
                    ? null
                    : Number(row.median_return);

                  const avgPolarity = avg === null ? styles.valueNeutral : (avg > 0 ? styles.valuePos : (avg < 0 ? styles.valueNeg : styles.valueNeutral));
                  const medPolarity = med === null ? styles.valueNeutral : (med > 0 ? styles.valuePos : (med < 0 ? styles.valueNeg : styles.valueNeutral));

                  const avgClass = `${styles.valueCell} ${avgPolarity} ${avg !== null && Math.abs(avg) >= 5 ? styles.valueEmph : ''}`;
                  const medClass = `${styles.valueCell} ${medPolarity} ${med !== null && Math.abs(med) >= 5 ? styles.valueEmph : ''}`;

                  const wr = row.win_rate === null || row.win_rate === undefined ? null : Number(row.win_rate);
                  const winCls = wr === null
                    ? ''
                    : `${styles.winPill} ${wr >= 70 ? styles.winPillHigh : wr >= 50 ? styles.winPillMid : styles.winPillLow}`;

                  return (
                    <tr key={row.month}>
                      <td className={styles.monthName}>{row.month_name}</td>
                      <td className={avgClass}>{avg === null ? '-' : formatPercent(avg)}</td>
                      <td className={medClass}>{med === null ? '-' : formatPercent(med)}</td>
                      <td>{wr === null ? '-' : <span className={winCls}>{`${wr}%`}</span>}</td>
                      <td className={styles.countCell}>{row.total_count ?? '-'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

SeasonalityTab.propTypes = {
  stockId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
};

export default SeasonalityTab;
