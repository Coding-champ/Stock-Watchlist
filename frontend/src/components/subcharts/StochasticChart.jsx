import React from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ReferenceLine,
  ReferenceArea
} from 'recharts';
import { formatDisplayNumber } from '../../utils/numberFormatting';
import {
  SUBCHART_HEIGHT,
  SUBCHART_LEGEND_HEIGHT,
  SUBCHART_X_AXIS_HEIGHT
} from './chartLayout';
import styles from '../IndicatorCharts.module.css';

export const StochasticChart = ({ data, kPercent, ticks = null }) => {
  if (!data || data.length === 0) {
    return <div className={styles.emptyState}>Keine Daten verfügbar</div>;
  }

  const chartData = data.map((point) => ({
    date: point.date,
    k: point.k_percent !== undefined ? point.k_percent : null,
    d: point.d_percent !== undefined ? point.d_percent : null
  }));

  const latestK = kPercent || 0;
  const zone = latestK > 80 ? 'Overbought' : latestK < 20 ? 'Oversold' : 'Neutral';

  return (
    <div className={`${styles.chart} ${styles.stochasticChart}`}>
      <div className={styles.chartHeader}>
        <div className={styles.chartTitle}>Stochastic Oscillator</div>
        <div className={styles.chartSummary}>
          <span className={styles.summaryText}>
            %K: <strong>{formatDisplayNumber(latestK)}%</strong>
          </span>
          <span className={`${styles.statusBadge} ${styles[`zoneBadge${zone}`]}`}>
            {zone}
          </span>
        </div>
      </div>

      <ResponsiveContainer width="100%" height={SUBCHART_HEIGHT}>
        <LineChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="stochOverboughtGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#e74c3c" stopOpacity={0.12} />
              <stop offset="100%" stopColor="#e74c3c" stopOpacity={0.03} />
            </linearGradient>
            <linearGradient id="stochOversoldGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#27ae60" stopOpacity={0.08} />
              <stop offset="100%" stopColor="#27ae60" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
          <XAxis
            dataKey="date"
            height={SUBCHART_X_AXIS_HEIGHT}
            interval="preserveStartEnd"
            minTickGap={40}
            angle={-45}
            textAnchor="end"
            ticks={ticks}
          />
          <YAxis domain={[0, 100]} />
          <Tooltip />
          <Legend
            iconType="line"
            verticalAlign="bottom"
            height={SUBCHART_LEGEND_HEIGHT}
          />
          <ReferenceLine y={100} strokeOpacity={0} />
          <ReferenceLine y={0} strokeOpacity={0} />
          <ReferenceLine
            y={80}
            stroke="#ef4444"
            strokeDasharray="3 3"
            label={{ value: 'Overbought', position: 'right', fontSize: 10, fill: '#ef4444' }}
          />
          <ReferenceLine
            y={20}
            stroke="#27ae60"
            strokeDasharray="3 3"
            label={{ value: 'Oversold', position: 'right', fontSize: 10, fill: '#27ae60' }}
          />
          <ReferenceArea y1={80} y2={100} fill="url(#stochOverboughtGradient)" strokeOpacity={0} />
          <ReferenceArea y1={0} y2={20} fill="url(#stochOversoldGradient)" strokeOpacity={0} />
          <Line
            type="monotone"
            dataKey="k"
            stroke="#007bff"
            strokeWidth={2}
            name="%K"
            dot={false}
          />
          <Line
            type="monotone"
            dataKey="d"
            stroke="#6610f2"
            strokeWidth={2}
            name="%D"
            dot={false}
            strokeDasharray="3 3"
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};
