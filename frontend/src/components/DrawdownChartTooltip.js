import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine, Area } from 'recharts';
import { apiJson } from '../hooks/useApiQuery';
import { queryKeys } from '../utils/queryKeys';
import { formatDisplayNumber } from '../utils/numberFormatting';
import styles from './DrawdownChartTooltip.module.css';

/**
 * DrawdownChartTooltip Component
 * Displays a small drawdown chart in a tooltip when hovering over Max Drawdown
 */
function DrawdownChartTooltip({ stockId, maxDrawdown, children }) {
  const [showTooltip, setShowTooltip] = useState(false);

  const chartQuery = useQuery(
    queryKeys.stocks.chart(stockId, { period: '1y', interval: '1d' }),
    ({ signal }) => apiJson(`/stock-data/${stockId}/chart?period=1y&interval=1d`, { signal }),
    {
      enabled: showTooltip && Boolean(stockId),
      staleTime: 5 * 60 * 1000,
      refetchOnWindowFocus: false,
      retry: false,
    }
  );

  const drawdownData = useMemo(() => {
    const chartData = chartQuery.data;
    if (!chartData || !Array.isArray(chartData.close) || chartData.close.length === 0) {
      return null;
    }

    const closes = chartData.close;
    const dates = chartData.dates || [];
    let cumMax = -Infinity;
    const drawdownSeries = [];

    for (let idx = 0; idx < closes.length; idx++) {
      const close = closes[idx];
      if (close == null || Number.isNaN(close)) continue;

      cumMax = Math.max(cumMax, close);
      const drawdown = cumMax > 0 ? ((close - cumMax) / cumMax) * 100 : 0;

      let displayDate = '';
      if (dates[idx]) {
        try {
          const d = new Date(dates[idx]);
          displayDate = d.toLocaleDateString('de-DE', { year: 'numeric', month: 'short', day: 'numeric' });
        } catch {
          displayDate = String(dates[idx]);
        }
      } else {
        displayDate = `Day ${idx}`;
      }

      drawdownSeries.push({
        date: displayDate,
        drawdown,
        price: close,
      });
    }

    return drawdownSeries;
  }, [chartQuery.data]);

  const loading = chartQuery.isLoading;

  const CustomTooltipContent = ({ active, payload }) => {
    if (!active || !payload || payload.length === 0) return null;
    const data = payload[0].payload;

    return (
      <div className={styles.chartTooltip}>
        <div className={styles.tooltipDate}>{data.date}</div>
        <div className={data.drawdown < 0 ? styles.negative : styles.neutral}>
          Drawdown: {formatDisplayNumber(data.drawdown)}%
        </div>
      </div>
    );
  };

  return (
    <div className={`metric-tooltip-container has-chart-tooltip ${styles.root}`}>
      <span
        className="metric-tooltip-trigger"
        onMouseEnter={() => setShowTooltip(true)}
        onMouseLeave={() => setShowTooltip(false)}
      >
        {children}
      </span>

      {showTooltip && (
        <div
          className="drawdown-chart-tooltip-popup"
          onMouseEnter={() => setShowTooltip(true)}
          onMouseLeave={() => setShowTooltip(false)}
        >
          <div className="metric-tooltip-header">
            <span className="metric-tooltip-icon">📉</span>
            <span>Drawdown Chart (1 Jahr)</span>
          </div>

          {loading ? (
            <div className={styles.loading}>
              Lädt...
            </div>
          ) : drawdownData && drawdownData.length > 0 ? (
            <>
              <div className={styles.summary}>
                Maximum Drawdown: <strong className={styles.maxDrawdown}>{maxDrawdown != null ? formatDisplayNumber(maxDrawdown) : '-'}</strong>%
              </div>

              <ResponsiveContainer className={styles.chartContainer} width="100%" height={200}>
                <LineChart data={drawdownData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                  <defs>
                    <linearGradient id="drawdownGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#ef4444" stopOpacity={0.1} />
                      <stop offset="100%" stopColor="#ef4444" stopOpacity={0.3} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
                  <XAxis
                    dataKey="date"
                    interval="preserveStartEnd"
                    minTickGap={50}
                  />
                  <YAxis
                    tickFormatter={(value) => `${formatDisplayNumber(value, 0)}%`}
                  />
                  <Tooltip content={<CustomTooltipContent />} />
                  <ReferenceLine y={0} stroke="#666" strokeDasharray="3 3" strokeWidth={1.5} label={{ value: '0%', position: 'right' }} />
                  <Line
                    type="monotone"
                    dataKey="drawdown"
                    stroke="#ef4444"
                    strokeWidth={2.5}
                    dot={false}
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="drawdown"
                    stroke="none"
                    fill="url(#drawdownGradient)"
                    fillOpacity={1}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>

              <div className={styles.explanation}>
                Der Chart zeigt den prozentualen Rückgang vom jeweiligen Höchststand.
                Negative Werte bedeuten, dass der Kurs unter dem bisherigen Maximum liegt.
              </div>
            </>
          ) : (
            <div className={styles.empty}>
              Keine Daten verfügbar
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default DrawdownChartTooltip;
