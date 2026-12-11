import { useEffect, useMemo, useCallback } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  INITIAL_CHART_INDICATORS,
  buildChartRangeKey,
  buildChartRangeParams,
  getPeriodInterval
} from '../../utils/chart/chartConfig';
import {
  mergeIndicators,
  transformChartPayload,
  ensureVwap,
  ensureVolumeMovingAverages,
  computeSharedTicks,
  extractBollingerSignal
} from '../../utils/chart/dataTransforms';
import { useApi } from '../useApi';

/**
 * Declarative chart data hook backed by React Query.
 * Loads price history + initial SMAs, calculated metrics, and divergences in parallel.
 */
export function useChartData({
  assetId,
  period,
  customStartDate,
  customEndDate,
  onLatestVwap
}) {
  const { fetchApi } = useApi();

  const rangeKey = useMemo(
    () => buildChartRangeKey(period, customStartDate, customEndDate),
    [period, customStartDate, customEndDate]
  );

  const isRangeReady = period !== 'custom' || (Boolean(customStartDate) && Boolean(customEndDate));
  const isEnabled = Boolean(assetId) && isRangeReady;

  const baseQuery = useQuery({
    queryKey: ['chart', 'base', assetId, rangeKey],
    enabled: isEnabled,
    staleTime: 60000,
    refetchOnWindowFocus: false,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const interval = getPeriodInterval(period);
      const rangeParams = buildChartRangeParams(period, customStartDate, customEndDate);
      const chartEndpoint = `/stock-data/${assetId}/chart?interval=${interval}&include_volume=true&${rangeParams}`;
      const indicatorsEndpoint = `/stock-data/${assetId}/technical-indicators?${rangeParams}&${INITIAL_CHART_INDICATORS.map((item) => `indicators=${item}`).join('&')}`;

      const [chartJson, indicatorsJson] = await Promise.all([
        fetchApi(chartEndpoint, { staleTime: 60000 }),
        fetchApi(indicatorsEndpoint, { staleTime: 60000 }).catch(() => null)
      ]);

      const chartIndicators = chartJson?.indicators || {};
      const fetchedIndicators = indicatorsJson?.indicators || {};
      const sourceIndicators = mergeIndicators(chartIndicators, fetchedIndicators);

      let transformed = transformChartPayload(chartJson, sourceIndicators);
      transformed = ensureVwap(transformed, sourceIndicators);
      transformed = ensureVolumeMovingAverages(transformed);

      return {
        baseChartData: transformed,
        xAxisTicks: computeSharedTicks(transformed, 6),
        seedIndicators: fetchedIndicators,
        bollingerSignal: extractBollingerSignal(fetchedIndicators.bollinger),
        latestVwap: transformed.length ? transformed[transformed.length - 1].vwap : null
      };
    }
  });

  const metricsQuery = useQuery({
    queryKey: ['chart', 'metrics', assetId],
    enabled: Boolean(assetId),
    staleTime: 60000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      try {
        const json = await fetchApi(`/stock-data/${assetId}/calculated-metrics`, { staleTime: 60000 });
        const cross = json?.metrics?.basic_indicators?.sma_crossovers;
        return {
          crossoverData: cross && cross.all_crossovers ? cross : null,
          fibonacciData: json?.metrics?.basic_indicators?.fibonacci_levels || null,
          supportResistanceData: json?.metrics?.basic_indicators?.support_resistance || null
        };
      } catch {
        return {
          crossoverData: null,
          fibonacciData: null,
          supportResistanceData: null
        };
      }
    }
  });

  const divergenceQuery = useQuery({
    queryKey: ['chart', 'divergences', assetId],
    enabled: Boolean(assetId),
    staleTime: 60000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      try {
        const json = await fetchApi(`/stock-data/${assetId}/divergence-analysis`, { staleTime: 60000 });
        return json?.rsi_divergence || json?.macd_divergence ? json : null;
      } catch {
        return null;
      }
    }
  });

  const latestVwap = baseQuery.data?.latestVwap ?? null;
  useEffect(() => {
    if (typeof onLatestVwap === 'function' && baseQuery.data) {
      onLatestVwap(latestVwap);
    }
  }, [baseQuery.data, latestVwap, onLatestVwap]);

  const refetch = useCallback(() => {
    return Promise.all([
      baseQuery.refetch(),
      metricsQuery.refetch(),
      divergenceQuery.refetch()
    ]);
  }, [baseQuery, metricsQuery, divergenceQuery]);

  return useMemo(() => ({
    baseChartData: baseQuery.data?.baseChartData || null,
    xAxisTicks: baseQuery.data?.xAxisTicks || null,
    seedIndicators: baseQuery.data?.seedIndicators || {},
    bollingerSignal: baseQuery.data?.bollingerSignal || null,
    crossoverData: metricsQuery.data?.crossoverData || null,
    fibonacciData: metricsQuery.data?.fibonacciData || null,
    supportResistanceData: metricsQuery.data?.supportResistanceData || null,
    divergenceData: divergenceQuery.data || null,
    loading: baseQuery.isLoading && !baseQuery.data,
    isFetching: baseQuery.isFetching,
    error: baseQuery.error ? (baseQuery.error.message || 'Chart fetch failed') : null,
    refetch
  }), [baseQuery, metricsQuery.data, divergenceQuery.data, refetch]);
}

export default useChartData;
