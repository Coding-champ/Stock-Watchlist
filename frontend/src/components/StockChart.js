import React, { useCallback, useMemo, useState } from 'react';
import '../styles/skeletons.css';
import {
  Line,
  Bar,
  ComposedChart,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer
} from 'recharts';
import VolumeProfile from './VolumeProfile';
import { StochasticChart } from './subcharts/StochasticChart';
import { RsiChart } from './subcharts/RsiChart';
import { MacdChart } from './subcharts/MacdChart';
import { AtrChart } from './subcharts/AtrChart';
import {
  SUBCHART_HEIGHT,
  SUBCHART_LEGEND_HEIGHT,
  SUBCHART_X_AXIS_HEIGHT
} from './subcharts/chartLayout';

import { useChartReducer } from '../hooks/chart/useChartReducer';
import { useChartData } from '../hooks/chart/useChartData';
import { useChartEvents } from '../hooks/chart/useChartEvents';
import { useChartIndicators } from '../hooks/chart/useChartIndicators';
import { useChartExport } from '../hooks/chart/useChartExport';
import { useDivergenceMarkers } from '../hooks/chart/useDivergenceMarkers';
import { useCrossoverMarkers } from '../hooks/chart/useCrossoverMarkers';
import { useFibonacciLevels } from '../hooks/chart/useFibonacciLevels';
import { useSupportResistanceLevels } from '../hooks/chart/useSupportResistanceLevels';

import { ChartControls } from './chart/ChartControls';
import { IndicatorTogglesPanel } from './chart/IndicatorTogglesPanel';
import { UnifiedPriceChart } from './chart/UnifiedPriceChart';
import { TIME_PERIODS, CHART_TYPES, getPeriodDays } from '../utils/chart/chartConfig';
import {
  mergeIndicatorMaps,
  mergeEventMarkers,
  computePriceChartProjection
} from '../utils/chart/dataTransforms';
import { useUI } from '../context/UIContext';
import styles from './StockChart.module.css';

function StockChart({ stock, onLatestVwap, onShowToast }) {
  const ui = useUI();
  const { state, actions } = useChartReducer();
  const [volumeProfileLevels, setVolumeProfileLevels] = useState(null);

  const handleProfileLoad = useCallback((levels) => {
    setVolumeProfileLevels(levels);
  }, []);

  const chartPayload = useChartData({
    assetId: stock.id,
    period: state.period,
    customStartDate: state.customStartDate,
    customEndDate: state.customEndDate,
    onLatestVwap
  });

  const { indicatorsMap, bollingerSignal: lazyBollingerSignal } = useChartIndicators({
    assetId: stock.id,
    period: state.period,
    customStartDate: state.customStartDate,
    customEndDate: state.customEndDate,
    enabled: Boolean(chartPayload.baseChartData?.length),
    seedIndicators: chartPayload.seedIndicators,
    toggles: {
      showSMA50: state.showSMA50,
      showSMA200: state.showSMA200,
      showRSI: state.showRSI,
      showMACD: state.showMACD,
      showStochastic: state.showStochastic,
      showBollinger: state.showBollinger,
      showATR: state.showATR,
      showVWAP: state.showVWAP,
      showIchimoku: state.showIchimoku
    }
  });

  const eventsPayload = useChartEvents({
    assetId: stock.id,
    period: state.period,
    customStartDate: state.customStartDate,
    customEndDate: state.customEndDate,
    enabled: Boolean(chartPayload.baseChartData?.length),
    showDividends: state.showDividends,
    showSplits: state.showSplits,
    showEarnings: state.showEarnings,
    debounceMs: 350
  });

  const chartData = useMemo(() => {
    if (!chartPayload.baseChartData) return null;
    const withIndicators = mergeIndicatorMaps(chartPayload.baseChartData, indicatorsMap);
    return mergeEventMarkers(withIndicators, eventsPayload, {
      showDividends: state.showDividends,
      showSplits: state.showSplits,
      showEarnings: state.showEarnings
    });
  }, [
    chartPayload.baseChartData,
    indicatorsMap,
    eventsPayload,
    state.showDividends,
    state.showSplits,
    state.showEarnings
  ]);

  const activeBollingerSignal = lazyBollingerSignal || chartPayload.bollingerSignal;
  const periodDays = useMemo(
    () => getPeriodDays(state.period, state.customStartDate, state.customEndDate),
    [state.period, state.customStartDate, state.customEndDate]
  );

  const divergenceMarkers = useDivergenceMarkers({
    showDivergences: state.showDivergences,
    divergenceData: chartPayload.divergenceData,
    chartData,
    period: state.period
  });

  const crossoverMarkers = useCrossoverMarkers({
    showCrossovers: state.showCrossovers,
    crossoverData: chartPayload.crossoverData,
    chartData,
    period: state.period,
    stock
  });

  const fibonacciLevels = useFibonacciLevels({
    showFibonacci: state.showFibonacci,
    fibonacciData: chartPayload.fibonacciData,
    fibonacciType: state.fibonacciType,
    selectedFibLevels: state.selectedFibLevels,
    selectedExtensionLevels: state.selectedExtensionLevels,
    stock
  });

  const supportResistanceLevels = useSupportResistanceLevels({
    showSupportResistance: state.showSupportResistance,
    supportResistanceData: chartPayload.supportResistanceData,
    stock
  });

  const handleExportError = useCallback((message) => {
    const notify = onShowToast || ui.showToast;
    notify(message, 'error');
  }, [onShowToast, ui]);

  const { chartCaptureRef, exportToPNG, exportToCSV } = useChartExport(
    stock,
    state.period,
    chartData,
    handleExportError
  );

  const {
    minPrice,
    maxPrice,
    priceRange,
    displayData,
    displayDomain,
    linearAxisScale
  } = useMemo(
    () => computePriceChartProjection(chartData, {
      isPercentageView: state.isPercentageView,
      chartType: state.chartType
    }),
    [chartData, state.isPercentageView, state.chartType]
  );

  if (chartPayload.loading) {
    return (
      <div className={styles.stockChart}>
        <div className={styles.loadingControls} aria-hidden="true">
          <div className={styles.loadingControlsRow}>
            <div className={`skeleton ${styles.loadingMediumControl}`} />
            <div className={`skeleton ${styles.loadingShortControl}`} />
            <div className={`skeleton ${styles.loadingLongControl}`} />
          </div>
        </div>

        <div className={`${styles.chartSection} ${styles.positionedSection}`}>
          <div className={styles.loadingChartContent}>
            <div className={`skeleton ${styles.loadingTitleSkeleton}`} />
            <div className={`skeleton ${styles.loadingChartSkeleton}`} />
          </div>

          <div className={styles.loadingPanels}>
            <div className={`skeleton ${styles.loadingMainPanel}`} />
            <div className={`skeleton ${styles.loadingSidePanel}`} />
          </div>

          <div className={styles.loadingInfo}>
            <div className={`skeleton ${styles.loadingInfoSkeleton}`} />
          </div>
        </div>
      </div>
    );
  }

  if (chartPayload.error) {
    return (
      <div className={styles.stockChart}>
        <div className={styles.chartError}>
          <p>❌ Fehler beim Laden der Chart-Daten</p>
          <p className={styles.errorMessage}>{chartPayload.error}</p>
          <button type="button" onClick={() => chartPayload.refetch()} className={styles.retryButton}>
            Erneut versuchen
          </button>
        </div>
      </div>
    );
  }

  if (!chartData || chartData.length === 0) {
    return (
      <div className={styles.stockChart}>
        <div className={styles.chartError}>
          <p>Keine Chart-Daten verfügbar</p>
        </div>
      </div>
    );
  }

  if (minPrice === 0 && maxPrice === 0) {
    return (
      <div className={styles.stockChart}>
        <div className={styles.chartError}>
          <p>Keine gültigen Preis-Daten verfügbar</p>
        </div>
      </div>
    );
  }

  const latestK = chartData.length ? chartData[chartData.length - 1].k_percent : null;
  const latestD = chartData.length ? chartData[chartData.length - 1].d_percent : null;

  return (
    <div className={styles.stockChart}>
      <ChartControls
        periods={TIME_PERIODS}
        period={state.period}
        setPeriod={actions.setPeriod}
        showCustomDatePicker={state.showCustomDatePicker}
        setShowCustomDatePicker={actions.setShowCustomDatePicker}
        customStartDate={state.customStartDate}
        setCustomStartDate={actions.setCustomStartDate}
        customEndDate={state.customEndDate}
        setCustomEndDate={actions.setCustomEndDate}
        chartType={state.chartType}
        setChartType={actions.setChartType}
        CHART_TYPES={CHART_TYPES}
        isLogScale={state.isLogScale}
        setIsLogScale={actions.setIsLogScale}
        isPercentageView={state.isPercentageView}
        setIsPercentageView={actions.setIsPercentageView}
        onApplyCustomRange={() => chartPayload.refetch()}
        exportToPNG={exportToPNG}
        exportToCSV={exportToCSV}
      />

      <IndicatorTogglesPanel
        stock={stock}
        state={state}
        actions={actions}
        fibonacciData={chartPayload.fibonacciData}
        supportResistanceData={chartPayload.supportResistanceData}
        bollingerSignal={activeBollingerSignal}
        volumeProfileLevels={volumeProfileLevels}
      />

      <UnifiedPriceChart
        stock={stock}
        period={state.period}
        periodDays={periodDays}
        chartData={chartData}
        displayData={displayData}
        chartType={state.chartType}
        isLogScale={state.isLogScale}
        isPercentageView={state.isPercentageView}
        minPrice={minPrice}
        maxPrice={maxPrice}
        priceRange={priceRange}
        displayDomain={displayDomain}
        linearAxisScale={linearAxisScale}
        toggles={state}
        volumeProfileLevels={volumeProfileLevels}
        onProfileLoad={handleProfileLoad}
        fibonacciLevels={fibonacciLevels}
        supportResistanceLevels={supportResistanceLevels}
        crossoverMarkers={crossoverMarkers}
        divergenceMarkers={divergenceMarkers}
        chartCaptureRef={chartCaptureRef}
        sectionClassName={`${styles.chartSection} ${styles.positionedSection} ${styles.priceChartSection}`}
        titleClassName={styles.chartTitle}
      />

      {state.showVolume && (
        <div className={`${styles.chartSection} ${styles.volumeChartSection}`}>
          <h4 className={styles.chartSubtitle}>Volume</h4>
          <ResponsiveContainer width="100%" height={SUBCHART_HEIGHT}>
            <ComposedChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
              <XAxis
                dataKey="date"
                tick={{ angle: -45, textAnchor: 'end' }}
                height={SUBCHART_X_AXIS_HEIGHT}
                interval="preserveStartEnd"
                minTickGap={40}
              />
              <YAxis tickFormatter={(value) => `${(value / 1000000)?.toFixed(0) || '0'}M`} />
              <Tooltip
                formatter={(value, name) => {
                  if (name === 'Volume MA (10)' || name === 'Volume MA (20)') {
                    return [`${(value / 1000000)?.toFixed(2) || '0'}M`, name];
                  }
                  return [`${(value / 1000000)?.toFixed(2) || '0'}M`, 'Volume'];
                }}
                cursor={{ fill: 'rgba(0, 123, 255, 0.1)' }}
              />
              <Legend verticalAlign="bottom" height={SUBCHART_LEGEND_HEIGHT} />
              <Bar dataKey="volume" fill="#007bff" opacity={0.6} name="Volume" />
              <Line type="monotone" dataKey="volumeMA10" stroke="#ff6b6b" strokeWidth={2} dot={false} name="Volume MA (10)" />
              <Line type="monotone" dataKey="volumeMA20" stroke="#6a1b9a" strokeWidth={1.5} dot={false} name="Volume MA (20)" />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}

      {state.showRSI && <RsiChart data={chartData} ticks={chartPayload.xAxisTicks} />}

      {state.showStochastic && (
        <div className={styles.chartSection}>
          <StochasticChart
            data={chartData}
            kPercent={latestK}
            dPercent={latestD}
            ticks={chartPayload.xAxisTicks}
          />
        </div>
      )}

      {state.showMACD && <MacdChart data={chartData} ticks={chartPayload.xAxisTicks} />}

      {state.showATR && <AtrChart data={chartData} stock={stock} />}

      {state.showVolumeProfile && (
        <div className={styles.chartSection}>
          <h4 className={styles.chartSubtitle}>Volume Profile Analysis</h4>
          <VolumeProfile
            stockId={stock.id}
            period={periodDays}
            numBins={50}
            height={400}
            onLoad={handleProfileLoad}
          />
        </div>
      )}

      <div className={styles.chartInfo}>
        <p className={styles.infoText}>
          <small>
            📊 Datenpunkte: {chartData.length} ·{' '}
            🔄 Cache: {chartData[0]?.from_cache ? 'Ja' : 'Nein'} ·{' '}
            📅 Stand: {new Date().toLocaleString('de-DE')}
          </small>
        </p>
      </div>
    </div>
  );
}

export default StockChart;
