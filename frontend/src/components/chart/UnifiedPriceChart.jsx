import React from 'react';
import {
  Line,
  Bar,
  ComposedChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ReferenceLine
} from 'recharts';
import VolumeProfileOverlay from '../VolumeProfileOverlay';
import { ChartTooltip } from './ChartTooltip';
import { CandlestickBar } from './CandlestickBar';
import { EventMarkers } from './EventMarkers';
import { formatPrice } from '../../contracts/formatting';
import { CHART_TYPES } from '../../utils/chart/chartConfig';

/**
 * UnifiedPriceChart
 * Single Recharts ComposedChart implementation supporting both Line/Area and Candlestick modes,
 * linear/logarithmic/percentage Y-axes, nice rounded linear ticks, and all overlays.
 */
export function UnifiedPriceChart({
  stock,
  period,
  periodDays,
  chartData,
  displayData,
  chartType,
  isLogScale,
  isPercentageView,
  minPrice,
  maxPrice,
  priceRange,
  displayDomain,
  linearAxisScale,
  toggles,
  volumeProfileLevels,
  onProfileLoad,
  fibonacciLevels,
  supportResistanceLevels,
  crossoverMarkers,
  divergenceMarkers,
  chartCaptureRef,
  sectionClassName,
  titleClassName
}) {
  const isCandlestick = chartType === CHART_TYPES.CANDLESTICK;
  const effectivePercentage = Boolean(isPercentageView && !isCandlestick);

  const yDomain = isLogScale || !linearAxisScale
    ? (isCandlestick ? [minPrice, maxPrice] : displayDomain)
    : linearAxisScale.domain;

  return (
    <div className={sectionClassName} ref={chartCaptureRef}>
      <h3 className={`chart-title ${titleClassName || ''}`} data-chart-export-title="true">
        {stock.name} ({stock.ticker_symbol}) - {period ? period.toUpperCase() : 'N/A'}
      </h3>

      {toggles.showVolumeProfileOverlay && Number.isFinite(minPrice) && Number.isFinite(maxPrice) && minPrice > 0 && (
        <VolumeProfileOverlay
          stockId={stock.id}
          period={periodDays}
          numBins={50}
          chartHeight={400}
          chartMargin={{ top: 10, right: 30, left: 0, bottom: 0 }}
          heightAdjustment={90}
          priceRange={priceRange}
          onProfileLoad={onProfileLoad}
        />
      )}

      <ResponsiveContainer width="100%" height={400}>
        <ComposedChart data={isCandlestick ? chartData : displayData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
          {!isCandlestick && (
            <defs>
              <linearGradient id="colorPrice" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#007bff" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#007bff" stopOpacity={0} />
              </linearGradient>
            </defs>
          )}
          <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
          <XAxis
            dataKey="date"
            tick={{ angle: -45, textAnchor: 'end' }}
            height={80}
            interval="preserveStartEnd"
            minTickGap={50}
          />
          <YAxis
            domain={yDomain}
            scale={isLogScale ? 'log' : undefined}
            ticks={isLogScale ? undefined : linearAxisScale?.ticks}
            tickFormatter={(value) => {
              if (effectivePercentage) {
                const percentage = Math.round((value - 1) * 100);
                return `${percentage > 0 ? '+' : ''}${percentage}%`;
              }
              return formatPrice(value, stock, 0);
            }}
          />
          <Tooltip
            content={
              <ChartTooltip
                stock={stock}
                isPercentageView={isPercentageView}
                chartType={chartType}
                showSMA50={toggles.showSMA50}
                showSMA200={toggles.showSMA200}
                showBollinger={toggles.showBollinger}
                showATR={toggles.showATR}
                showVWAP={toggles.showVWAP}
                showIchimoku={toggles.showIchimoku}
                CHART_TYPES={CHART_TYPES}
              />
            }
            cursor={{
              stroke: isCandlestick ? '#26a69a' : '#007bff',
              strokeWidth: 1,
              strokeDasharray: '5 5'
            }}
            isAnimationActive={false}
          />
          <Legend />

          {effectivePercentage ? (
            <ReferenceLine
              y={1}
              stroke="#000000"
              strokeDasharray="5 5"
              strokeWidth={1.5}
              label={{ value: '0%', position: 'right', fill: '#000000', fontSize: 10, fontWeight: 'bold' }}
            />
          ) : (
            chartData?.length > 0 && chartData[0].close != null && (
              <ReferenceLine
                y={chartData[0].close}
                stroke="#000000"
                strokeDasharray="5 5"
                strokeWidth={1.5}
                label={{
                  value: isCandlestick
                    ? `Start: ${formatPrice(chartData[0]?.close, stock) || 'N/A'}`
                    : (formatPrice(chartData[0]?.close, stock) || 'N/A'),
                  position: 'right',
                  fill: '#000000',
                  fontSize: 10,
                  fontWeight: 'bold'
                }}
              />
            )
          )}

          {isCandlestick ? (
            <Bar
              dataKey="high"
              shape={<CandlestickBar chartData={chartData} />}
              isAnimationActive={false}
            />
          ) : (
            <Area
              type="monotone"
              dataKey={effectivePercentage ? 'displayClose' : 'close'}
              stroke="#007bff"
              strokeWidth={2}
              fill="url(#colorPrice)"
              name={effectivePercentage ? 'Price (%)' : 'Price'}
            />
          )}

          {toggles.showSMA50 && (
            <Line type="monotone" dataKey="sma50" stroke="#ff7f0e" strokeWidth={2} dot={false} name="SMA 50" />
          )}

          {toggles.showSMA200 && (
            <Line type="monotone" dataKey="sma200" stroke="#9467bd" strokeWidth={2} dot={false} name="SMA 200" />
          )}

          {toggles.showBollinger && (
            <>
              <Area
                type="monotone"
                dataKey="bollingerUpper"
                stroke="#e74c3c"
                strokeWidth={1.5}
                strokeDasharray="3 3"
                fill="#e74c3c"
                fillOpacity={0.1}
                dot={false}
                name="Bollinger Upper"
              />
              <Area
                type="monotone"
                dataKey="bollingerLower"
                stroke="#27ae60"
                strokeWidth={1.5}
                strokeDasharray="3 3"
                fill="#27ae60"
                fillOpacity={0.1}
                dot={false}
                name="Bollinger Lower"
              />
              <Line
                type="monotone"
                dataKey="bollingerMiddle"
                stroke="#95a5a6"
                strokeWidth={1}
                strokeDasharray="3 3"
                dot={false}
                name="Bollinger Middle"
              />
            </>
          )}

          {toggles.showVWAP && (
            <Line
              type="monotone"
              dataKey="vwap"
              stroke="#17a2b8"
              strokeWidth={2.5}
              dot={false}
              name="VWAP (20)"
              strokeDasharray="5 5"
            />
          )}

          {toggles.showIchimoku && (
            <>
              <Area
                type="monotone"
                dataKey="ichimoku_span_a"
                stroke="none"
                fill="#2ca02c"
                fillOpacity={0.1}
                dot={false}
                name="Ichimoku Span A"
              />
              <Area
                type="monotone"
                dataKey="ichimoku_span_b"
                stroke="none"
                fill="#d62728"
                fillOpacity={0.08}
                dot={false}
                name="Ichimoku Span B"
              />
              <Line
                type="monotone"
                dataKey="ichimoku_conversion"
                stroke="#1f77b4"
                strokeWidth={1.5}
                dot={false}
                name="Ichimoku Conversion"
              />
              <Line
                type="monotone"
                dataKey="ichimoku_base"
                stroke="#ff7f0e"
                strokeWidth={1.5}
                dot={false}
                name="Ichimoku Base"
              />
              <Line
                type="monotone"
                dataKey="ichimoku_span_a"
                stroke="#2ca02c"
                strokeWidth={1}
                dot={false}
                name="Ichimoku Span A (line)"
              />
              <Line
                type="monotone"
                dataKey="ichimoku_span_b"
                stroke="#d62728"
                strokeWidth={1}
                dot={false}
                name="Ichimoku Span B (line)"
              />
              <Line
                type="monotone"
                dataKey="ichimoku_chikou"
                stroke="#7f7f7f"
                strokeWidth={1}
                dot={false}
                strokeDasharray="4 4"
                name="Ichimoku Chikou"
              />
            </>
          )}

          {fibonacciLevels}
          {supportResistanceLevels}

          {toggles.showVolumeProfileOverlay &&
            volumeProfileLevels &&
            volumeProfileLevels.poc &&
            volumeProfileLevels.vah &&
            volumeProfileLevels.val && (
              <>
                <ReferenceLine
                  y={volumeProfileLevels.poc}
                  stroke="#22c55e"
                  strokeWidth={2}
                  strokeDasharray="5 5"
                  label={{
                    value: `POC: ${formatPrice(volumeProfileLevels.poc, stock) || 'N/A'}`,
                    position: 'left',
                    fill: '#22c55e',
                    fontSize: 11,
                    fontWeight: 'bold'
                  }}
                />
                <ReferenceLine
                  y={volumeProfileLevels.vah}
                  stroke="#3b82f6"
                  strokeWidth={1.5}
                  strokeDasharray="3 3"
                  label={{
                    value: `VAH: ${formatPrice(volumeProfileLevels.vah, stock) || 'N/A'}`,
                    position: 'left',
                    fill: '#3b82f6',
                    fontSize: 10
                  }}
                />
                <ReferenceLine
                  y={volumeProfileLevels.val}
                  stroke="#ef4444"
                  strokeWidth={1.5}
                  strokeDasharray="3 3"
                  label={{
                    value: `VAL: ${formatPrice(volumeProfileLevels.val, stock) || 'N/A'}`,
                    position: 'left',
                    fill: '#ef4444',
                    fontSize: 10
                  }}
                />
              </>
            )}

          {crossoverMarkers}
          {divergenceMarkers}

          <EventMarkers
            chartData={chartData}
            period={period}
            showDividends={toggles.showDividends}
            showSplits={toggles.showSplits}
            showEarnings={toggles.showEarnings}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

export default UnifiedPriceChart;
