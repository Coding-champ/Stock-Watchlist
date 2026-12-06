import React from 'react';
import { formatDisplayNumber } from '../utils/numberFormatting';
import '../styles/skeletons.css';
import styles from './AdvancedCharts.module.css';
import { SUBCHART_HEIGHT, SUBCHART_LEGEND_HEIGHT, SUBCHART_X_AXIS_HEIGHT } from './subcharts/chartLayout';
import {
  LineChart,
  Line,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ReferenceLine,
  ReferenceArea,
  ComposedChart
} from 'recharts';

/**
 * MACD Chart Component
 * Zeigt MACD Line, Signal Line und Histogram
 */
export const MACDChart = ({ data, macd, signal }) => {
  if (!data || data.length === 0) {
    return <div className={styles.emptyState}>Keine Daten verfügbar</div>;
  }

  // Prepare chart data
  const chartData = data.map((point, index) => ({
    date: new Date(point.date).toLocaleDateString('de-DE', { month: 'short', day: 'numeric' }),
    macd: point.macd || null,
    signal: point.signal || null,
    histogram: point.histogram || null
  }));

  // Determine signal
  const latestMacd = macd || 0;
  const latestSignal = signal || 0;
  const signalType = latestMacd > latestSignal ? 'BUY' : latestMacd < latestSignal ? 'SELL' : 'NEUTRAL';
  const signalIcon = signalType === 'BUY' ? '↑' : signalType === 'SELL' ? '↓' : '→';

  return (
    <div className={styles.chart}>
      <div className={styles.chartHeader}>
        <div className={styles.chartTitle}>
          MACD Indicator
        </div>
        <div className={styles.chartSummary}>
          <span className={styles.summaryText}>
            MACD: <strong>{formatDisplayNumber(latestMacd)}</strong> | Signal: <strong>{formatDisplayNumber(latestSignal)}</strong>
          </span>
          <span className={`${styles.statusBadge} ${styles[`statusBadge${signalType.charAt(0)}${signalType.slice(1).toLowerCase()}`]}`}>
            {signalType} {signalIcon}
          </span>
        </div>
      </div>
      
      <ResponsiveContainer width="100%" height={200}>
        <ComposedChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
          <XAxis 
            dataKey="date"
          />
          <YAxis />
          <Tooltip />
          <Legend 
            iconType="line"
          />
          <ReferenceLine y={0} stroke="#999" strokeDasharray="3 3" />
          
          {/* Histogram */}
          <Bar 
            dataKey="histogram" 
            fill="#82ca9d" 
            name="Histogram"
            opacity={0.6}
          />
          
          {/* MACD Line */}
          <Line 
            type="monotone" 
            dataKey="macd" 
            stroke="#007bff" 
            strokeWidth={2}
            name="MACD"
            dot={false}
          />
          
          {/* Signal Line */}
          <Line 
            type="monotone" 
            dataKey="signal" 
            stroke="#ff7f0e" 
            strokeWidth={2}
            name="Signal"
            dot={false}
            strokeDasharray="5 5"
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
};


/**
 * Stochastic Oscillator Chart
 * Zeigt %K und %D Linien mit Overbought/Oversold Zonen
 */
export const StochasticChart = ({ data, kPercent, dPercent, ticks = null }) => {
  if (!data || data.length === 0) {
    return <div className={styles.emptyState}>Keine Daten verfügbar</div>;
  }

  // Prepare chart data
  // Use the already-formatted `date` field from `StockChart` so labels match RSI/MACD exactly.
  // StockChart formats `date` (and includes a 2-digit year for '1y'/'max'), so reuse it verbatim.
  const chartData = data.map((point) => ({
    date: point.date,
    k: point.k_percent !== undefined ? point.k_percent : null,
    d: point.d_percent !== undefined ? point.d_percent : null
  }));

  // Determine zone
  const latestK = kPercent || 0;
  const zone = latestK > 80 ? 'Overbought' : latestK < 20 ? 'Oversold' : 'Neutral';
  const zoneClass = latestK > 80 ? 'Overbought' : latestK < 20 ? 'Oversold' : 'Neutral';

  return (
    <div className={`${styles.chart} ${styles.stochasticChart}`}>
      <div className={styles.chartHeader}>
        <div className={styles.chartTitle}>
          Stochastic Oscillator
        </div>
        <div className={styles.chartSummary}>
          <span className={styles.summaryText}>
            %K: <strong>{formatDisplayNumber(latestK)}%</strong>
          </span>
          <span className={`${styles.statusBadge} ${styles[`zoneBadge${zoneClass}`]}`}>
            {zone}
          </span>
        </div>
      </div>
      
      <ResponsiveContainer width="100%" height={SUBCHART_HEIGHT}>
        <LineChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
          <defs>
            {/* Gradient for overbought area (red) */}
            <linearGradient id="stochOverboughtGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#e74c3c" stopOpacity={0.12} />
              <stop offset="100%" stopColor="#e74c3c" stopOpacity={0.03} />
            </linearGradient>
            {/* Gradient for oversold area (green) */}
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
          <YAxis 
            domain={[0, 100]}
          />
          <Tooltip />
          <Legend
            iconType="line"
            verticalAlign="bottom"
            height={SUBCHART_LEGEND_HEIGHT}
          />
          
          {/* Overbought Line */}
          {/* Shaded Overbought Area */}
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
          {/* Shaded Overbought / Oversold areas using ReferenceArea with SVG gradients */}
          <ReferenceArea y1={80} y2={100} fill="url(#stochOverboughtGradient)" strokeOpacity={0} />
          <ReferenceArea y1={0} y2={20} fill="url(#stochOversoldGradient)" strokeOpacity={0} />
          
          {/* %K Line */}
          <Line 
            type="monotone" 
            dataKey="k" 
            stroke="#007bff" 
            strokeWidth={2}
            name="%K"
            dot={false}
          />
          
          {/* %D Line */}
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


/**
 * Price Chart with SMA50 and SMA200
 * Erweiterte Version mit Moving Averages
 */
export const PriceChartWithSMA = ({ data, showSMA50 = true, showSMA200 = true }) => {
  if (!data || data.length === 0) {
    return <div className={styles.emptyState}>Keine Daten verfügbar</div>;
  }

  // Prepare chart data
  const chartData = data.map((point) => ({
    date: new Date(point.date).toLocaleDateString('de-DE', { month: 'short', day: 'numeric' }),
    price: point.close || point.price,
    sma50: point.sma50 || null,
    sma200: point.sma200 || null
  }));

  return (
    <div className={styles.chart}>
      <div className={styles.chartHeader}>
        <div className={styles.chartTitle}>
          📈 Preis mit Moving Averages
        </div>
      </div>
      
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
          <XAxis 
            dataKey="date"
          />
          <YAxis 
            domain={['auto', 'auto']}
          />
          <Tooltip />
          <Legend 
            iconType="line"
          />
          
          {/* Price Line */}
          <Line 
            type="monotone" 
            dataKey="price" 
            stroke="#007bff" 
            strokeWidth={2.5}
            name="Preis"
            dot={false}
          />
          
          {/* SMA50 */}
          {showSMA50 && (
            <Line 
              type="monotone" 
              dataKey="sma50" 
              stroke="#ff7f0e" 
              strokeWidth={2}
              name="SMA 50"
              dot={false}
              connectNulls
            />
          )}
          
          {/* SMA200 */}
          {showSMA200 && (
            <Line 
              type="monotone" 
              dataKey="sma200" 
              stroke="#6610f2" 
              strokeWidth={2}
              name="SMA 200"
              dot={false}
              connectNulls
            />
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};
