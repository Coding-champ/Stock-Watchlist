import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, CartesianGrid, LineChart, Line } from 'recharts';
import { apiJson } from '../../hooks/useApiQuery';
import { queryKeys } from '../../utils/queryKeys';
import { metricLabel } from '../../utils/metricLabels';
import styles from './SectorComparisonTab.module.css';
import '../../styles/skeletons.css';

const formatLargeNumber = (value) => {
  if (value === null || value === undefined) return '-';
  const n = Number(value);
  if (!Number.isFinite(n)) return '-';
  if (Math.abs(n) >= 1e9) {
    return `${(n / 1e9).toFixed(2)} Mrd.`;
  }
  if (Math.abs(n) >= 1e6) {
    return `${(n / 1e6).toFixed(2)} Mio.`;
  }
  return new Intl.NumberFormat('de-DE').format(n);
};

function computePeriodStartDate(perfPeriod) {
  const now = new Date();
  const start = new Date(now.getTime());
  switch (perfPeriod) {
    case '1m': start.setMonth(start.getMonth() - 1); break;
    case '3m': start.setMonth(start.getMonth() - 3); break;
    case '6m': start.setMonth(start.getMonth() - 6); break;
    case '1y': start.setFullYear(start.getFullYear() - 1); break;
    case '3y': start.setFullYear(start.getFullYear() - 3); break;
    default: start.setMonth(start.getMonth() - 1); break;
  }
  const yyyy = start.getFullYear();
  const mm = String(start.getMonth() + 1).padStart(2, '0');
  const dd = String(start.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function PeersTooltip({ active, payload, metric }) {
  if (!active || !payload || !payload.length) return null;
  const data = payload[0].payload || {};
  return (
    <div className={styles.tooltipCard}>
      <div className={styles.tooltipTitle}>{data.name}</div>
      <div>{metricLabel(metric)}: {metric === 'market_cap' ? formatLargeNumber(data.value) : (data.value == null ? '-' : data.value)}</div>
    </div>
  );
}

function SparklineTooltip({ active, start, end, perf }) {
  if (!active) return null;
  const startVal = start?.close != null ? Number(start.close).toFixed(2) : '-';
  const endVal = end?.close != null ? Number(end.close).toFixed(2) : '-';
  const perfVal = perf == null ? '-' : (perf > 0 ? `+${perf}%` : `${perf}%`);
  return (
    <div className={styles.tooltipCard}>
      <div>Start: {startVal}</div>
      <div>End: {endVal}</div>
      <div className={styles.tooltipPerf}>Perf: {perfVal}</div>
    </div>
  );
}

function PerformanceLine({ peers, mode = 'absolute', stockPerf = null }) {
  const [hoverId, setHoverId] = useState(null);
  const wrapperRef = useRef(null);
  const labelRefs = useRef({});
  const [labelSideMap, setLabelSideMap] = useState({});

  const measured = useMemo(() => {
    const items = (peers || []).map((p, i) => {
      const basePerf = p.performance != null ? Number(p.performance) : null;
      let perf = basePerf;
      if (mode === 'relative') {
        perf = basePerf != null && stockPerf != null ? Number((basePerf - stockPerf).toFixed(2)) : null;
      }
      const firstDate = p.price_series?.length ? p.price_series[0].date : null;
      const lastDate = p.price_series?.length ? p.price_series[p.price_series.length - 1].date : null;
      return { id: `${p.ticker}-${i}`, ticker: p.ticker, name: p.name, perf, firstDate, lastDate };
    });
    return items.filter((i) => i.perf != null);
  }, [peers, mode, stockPerf]);

  const { clusters, maxAbs } = useMemo(() => {
    const vals = measured.map((i) => i.perf);
    if (!vals.length) return { clusters: [], maxAbs: 0 };
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const _maxAbs = Math.max(Math.abs(min), Math.abs(max));
    const withPos = measured.map((i) => ({
      ...i,
      left: _maxAbs === 0 ? 50 : 50 + (i.perf / _maxAbs) * 50,
    }));
    const sorted = withPos.slice().sort((a, b) => a.left - b.left);
    const _clusters = [];
    let current = null;
    for (const itm of sorted) {
      if (!current) {
        current = { lefts: [itm.left], items: [itm] };
        continue;
      }
      const lastLeft = current.lefts[current.lefts.length - 1];
      if (Math.abs(itm.left - lastLeft) <= 3) {
        current.lefts.push(itm.left);
        current.items.push(itm);
      } else {
        _clusters.push(current);
        current = { lefts: [itm.left], items: [itm] };
      }
    }
    if (current) _clusters.push(current);
    return { clusters: _clusters, maxAbs: _maxAbs };
  }, [measured]);

  useEffect(() => {
    try {
      const container = wrapperRef.current;
      if (!container) return;
      const cw = container.clientWidth || 1;
      const displays = clusters
        .map((c, ci) => {
          const clusterLeft = c.lefts.reduce((s, v) => s + v, 0) / c.lefts.length;
          const id = c.items.length === 1 ? c.items[0].id : `cluster-${ci}`;
          const el = labelRefs.current[id];
          let lw = 0;
          if (el && el.offsetWidth) {
            lw = el.offsetWidth;
          } else {
            const labelText = c.items.length === 1 ? `${c.items[0].name}` : `${c.items.length}×`;
            lw = Math.min(200, Math.max(40, labelText.length * 7 + 16));
          }
          return { id, leftPx: (clusterLeft / 100) * cw, lw };
        })
        .sort((a, b) => a.leftPx - b.leftPx);

      const occupiedTop = [];
      const occupiedBottom = [];
      const sides = {};

      const intersects = (intervals, a, b) => intervals.some((iv) => !(b < iv[0] || a > iv[1]));

      for (const d of displays) {
        const clampedA = Math.max(0, d.leftPx - d.lw / 2);
        const clampedB = Math.min(cw, d.leftPx + d.lw / 2);
        const topConflict = intersects(occupiedTop, clampedA, clampedB);
        const bottomConflict = intersects(occupiedBottom, clampedA, clampedB);
        if (!topConflict) {
          sides[d.id] = 'top';
          occupiedTop.push([clampedA, clampedB]);
        } else if (!bottomConflict) {
          sides[d.id] = 'bottom';
          occupiedBottom.push([clampedA, clampedB]);
        } else {
          const topOverlap = occupiedTop.reduce((s, iv) => s + Math.max(0, Math.min(iv[1], clampedB) - Math.max(iv[0], clampedA)), 0);
          const bottomOverlap = occupiedBottom.reduce((s, iv) => s + Math.max(0, Math.min(iv[1], clampedB) - Math.max(iv[0], clampedA)), 0);
          if (topOverlap <= bottomOverlap) {
            sides[d.id] = 'top';
            occupiedTop.push([clampedA, clampedB]);
          } else {
            sides[d.id] = 'bottom';
            occupiedBottom.push([clampedA, clampedB]);
          }
        }
      }
      setLabelSideMap(sides);
    } catch (_) {
      // ignore layout measurement errors
    }
  }, [clusters]);

  if (!measured.length) {
    return <div className={styles.performanceLineWrapper}>Keine Performance-Daten für den ausgewählten Zeitraum.</div>;
  }

  return (
    <div ref={wrapperRef} className={styles.performanceLineWrapper}>
      <div className={styles.performanceAxis} />
      <div className={styles.performanceMarkers}>
        {clusters.map((c, ci) => {
          const clusterLeft = c.lefts.reduce((s, v) => s + v, 0) / c.lefts.length;
          const id = c.items.length === 1 ? c.items[0].id : `cluster-${ci}`;
          const labelTop = (labelSideMap[id] || 'bottom') === 'top';
          if (c.items.length === 1) {
            const it = c.items[0];
            const color = it.perf > 0 ? '#16a34a' : (it.perf < 0 ? '#dc2626' : '#374151');
            return (
              <div
                key={it.id}
                className={`${styles.perfMarker} ${labelTop ? styles.labelTop : ''}`}
                style={{ left: `${clusterLeft}%` }}
                onMouseEnter={() => setHoverId(it.id)}
                onMouseLeave={() => setHoverId(null)}
                title={`${it.name} (${it.ticker})`}
              >
                <div className={styles.perfDot} style={{ background: color }} />
                <div ref={(el) => { labelRefs.current[it.id] = el; }} className={styles.perfLabel} style={{ color }}>
                  {it.name} {it.perf > 0 ? `+${it.perf}%` : `${it.perf}%`}
                </div>
                {hoverId === it.id && (
                  <div className={styles.perfTooltip}>
                    <div className={styles.tooltipTitle}>{it.name} ({it.ticker})</div>
                    <div>Performance: {it.perf > 0 ? `+${it.perf}%` : `${it.perf}%`}</div>
                    {(it.firstDate || it.lastDate) && (
                      <div className={styles.tooltipDates}>{it.firstDate || '-'} → {it.lastDate || '-'}</div>
                    )}
                  </div>
                )}
              </div>
            );
          }

          const key = `cluster-${ci}`;
          const count = c.items.length;
          const averagePerf = (c.items.reduce((s, x) => s + x.perf, 0) / count).toFixed(2);
          return (
            <div
              key={key}
              className={`${styles.perfCluster} ${labelTop ? styles.labelTop : ''}`}
              style={{ left: `${clusterLeft}%` }}
              onMouseEnter={() => setHoverId(key)}
              onMouseLeave={() => setHoverId(null)}
            >
              <div className={styles.perfClusterDot} />
              <div ref={(el) => { labelRefs.current[key] = el; }} className={styles.perfLabel}>{count}×</div>
              {hoverId === key && (
                <div className={styles.perfTooltip}>
                  <div className={styles.tooltipTitle}>Cluster ({count}) — Ø {averagePerf}%</div>
                  <div className={styles.clusterTooltipList}>
                    {c.items.map((it) => (
                      <div key={it.id} className={styles.clusterTooltipItem}>
                        <strong>{it.name}</strong> ({it.ticker}) — {it.perf > 0 ? `+${it.perf}%` : `${it.perf}%`}
                        {(it.firstDate || it.lastDate) && (
                          <div className={styles.clusterTooltipDates}>{it.firstDate || '-'} → {it.lastDate || '-'}</div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className={styles.scaleHint}>Skala: -{maxAbs}% — +{maxAbs}%</div>
    </div>
  );
}

function SectorComparisonTab({ stockId }) {
  const [metric, setMetric] = useState('market_cap');
  const [by, setBy] = useState('sector');
  const [limit, setLimit] = useState(8);
  const [perfPeriod, setPerfPeriod] = useState('1m');
  const [compareMode, setCompareMode] = useState('absolute');

  const peersQuery = useQuery({
    queryKey: queryKeys.stocks.peers(stockId, { perfPeriod, limit, by, metric }),

    queryFn: ({ signal }) =>
      apiJson(
        `/stocks/${stockId}/peers?perf_period=${encodeURIComponent(perfPeriod)}&limit=${encodeURIComponent(limit)}&by=${encodeURIComponent(by)}&metric=${encodeURIComponent(metric)}`,
        { signal }
      ),

    enabled: Boolean(stockId),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false
  });

  const startDate = useMemo(() => computePeriodStartDate(perfPeriod), [perfPeriod]);

  const perfQuery = useQuery({
    queryKey: queryKeys.stocks.priceHistory(stockId, { startDate }),

    queryFn: ({ signal }) =>
      apiJson(`/stocks/${stockId}/price-history?start_date=${encodeURIComponent(startDate)}`, { signal }),

    enabled: Boolean(stockId),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false
  });

  const peers = useMemo(() => peersQuery.data?.peers || [], [peersQuery.data]);

  const stockPerf = useMemo(() => {
    const raw = perfQuery.data;
    if (!raw) return null;
    const series = raw.price_series || raw || [];
    if (!Array.isArray(series) || series.length < 2) return null;
    const first = Number(series[0].close);
    const last = Number(series[series.length - 1].close);
    if (!Number.isFinite(first) || !Number.isFinite(last) || first === 0) return null;
    return Number((((last / first) - 1) * 100).toFixed(2));
  }, [perfQuery.data]);

  const effectiveCompareMode = compareMode === 'relative' && stockPerf == null ? 'absolute' : compareMode;
  const loading = peersQuery.isLoading;
  const error = peersQuery.error ? 'Fehler beim Laden der Vergleichsdaten' : null;

  return (
    <div className={styles.sectorComparisonTab}>
      <div className={styles.controlsBar}>
        <div className={styles.controlsGroup}>
          <label>Vergleichsmetrik:</label>
          <select value={metric} onChange={(e) => setMetric(e.target.value)}>
            <option value="market_cap">Marktkapitalisierung</option>
            <option value="pe_ratio">KGV (P/E)</option>
            <option value="price_to_sales">P/S</option>
          </select>
          <label className={styles.controlLabelSpaced}>Gruppieren nach:</label>
          <select value={by} onChange={(e) => setBy(e.target.value)}>
            <option value="sector">Sektor (Standard)</option>
            <option value="industry">Branche</option>
          </select>
          <label className={styles.controlLabelSpaced}>Anzahl:</label>
          <select value={limit} onChange={(e) => setLimit(Number(e.target.value))}>
            <option value={5}>5</option>
            <option value={8}>8</option>
            <option value={10}>10</option>
          </select>
        </div>

        <div className={styles.controlsGroup}>
          <label>Zeitraum:</label>
          <select value={perfPeriod} onChange={(e) => setPerfPeriod(e.target.value)}>
            <option value="1m">1 Monat</option>
            <option value="3m">3 Monate</option>
            <option value="6m">6 Monate</option>
            <option value="1y">1 Jahr</option>
            <option value="3y">3 Jahre</option>
          </select>
          <label className={styles.controlLabelSpaced}>Vergleichsmodus:</label>
          <select value={effectiveCompareMode} onChange={(e) => setCompareMode(e.target.value)}>
            <option value="absolute">Absolute Performance</option>
            <option value="relative" disabled={stockPerf == null}>Relativ zur Aktie</option>
          </select>
        </div>
      </div>

      {loading && <div className={styles.statusText}>Lade Vergleichsdaten...</div>}
      {error && <div className={styles.statusText}>{error}</div>}

      {!loading && !error && peers.length === 0 && (
        <div className={styles.statusText}>Keine Vergleichsdaten verfügbar.</div>
      )}

      {!loading && !error && peers.length > 0 && (
        <div className={styles.perfSection}>
          <div className={styles.perfHeader}>
            <div className={styles.perfTitle}>Peer Performance ({perfPeriod})</div>
            {compareMode === 'relative' && stockPerf == null && (
              <div className={styles.perfHint}>Relativer Vergleich: Referenz-Performance nicht verfügbar</div>
            )}
          </div>
          <PerformanceLine peers={peers} mode={effectiveCompareMode} stockPerf={stockPerf} />
        </div>
      )}

      {!loading && !error && peers.length > 0 && (
        <div className={styles.comparisonGrid}>
          <div className={styles.barChartPane}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={peers} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" tickFormatter={(v) => (metric === 'market_cap' ? formatLargeNumber(v) : v)} />
                <YAxis type="category" dataKey="name" width={170} />
                <Tooltip content={<PeersTooltip metric={metric} />} />
                <Legend formatter={(v) => (metric === 'market_cap' ? 'Marktkapitalisierung' : v)} />
                <Bar dataKey="value" name={metricLabel(metric)} fill="#8884d8" />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className={styles.peerList}>
            {peers.map((p, idx) => {
              const perf = p.performance;
              const perfClass = perf == null ? styles.perfNeutral : (perf > 0 ? styles.perfPositive : (perf < 0 ? styles.perfNegative : styles.perfNeutral));
              const stroke = perf > 0 ? '#2ecc71' : (perf < 0 ? '#e74c3c' : '#8884d8');
              return (
                <div key={`${p.ticker}-${idx}`} className={styles.peerRow}>
                  <div className={styles.peerIdentity}>
                    <div className={styles.peerName}>{p.name}</div>
                    <div className={styles.peerTicker}>{p.ticker}</div>
                  </div>
                  <div className={styles.peerMetrics}>
                    <div className={styles.peerPerfRow}>
                      <div className={`${styles.peerPerf} ${perfClass}`}>
                        {perf == null ? '-' : (perf > 0 ? `+${perf}%` : `${perf}%`)}
                      </div>
                    </div>
                    <div className={styles.sparklineContainer}>
                      {p.price_series && p.price_series.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={p.price_series} margin={{ left: 0, right: 0, top: 0, bottom: 0 }}>
                            <Line type="monotone" dataKey="close" stroke={stroke} dot={false} strokeWidth={2} />
                            <Tooltip
                              content={
                                <SparklineTooltip
                                  start={p.price_series[0]}
                                  end={p.price_series[p.price_series.length - 1]}
                                  perf={p.performance}
                                />
                              }
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className={styles.sparklineEmpty} />
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default SectorComparisonTab;
