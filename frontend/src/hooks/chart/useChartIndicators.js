import { useMemo } from 'react';
import { useQueries } from '@tanstack/react-query';
import {
  INDICATOR_TOGGLE_MAP,
  buildChartRangeKey,
  buildChartRangeParams
} from '../../utils/chart/chartConfig';
import { extractBollingerSignal } from '../../utils/chart/dataTransforms';
import { useApi } from '../useApi';

/**
 * Declarative lazy technical-indicator hook powered by React Query `useQueries`.
 * Eliminates imperative in-flight ref tracking and parent state callback loops.
 */
export function useChartIndicators({
  assetId,
  period,
  customStartDate,
  customEndDate,
  enabled: hasBaseData,
  seedIndicators = {},
  toggles = {}
}) {
  const { fetchApi } = useApi();

  const rangeKey = useMemo(
    () => buildChartRangeKey(period, customStartDate, customEndDate),
    [period, customStartDate, customEndDate]
  );

  const isRangeReady = period !== 'custom' || (Boolean(customStartDate) && Boolean(customEndDate));

  const requestedKeys = useMemo(() => {
    const keys = [];
    for (const [toggleName, indicatorKey] of Object.entries(INDICATOR_TOGGLE_MAP)) {
      if (toggles[toggleName] && !(indicatorKey in seedIndicators)) {
        keys.push(indicatorKey);
      }
    }
    return keys;
  }, [toggles, seedIndicators]);

  const queryResults = useQueries({
    queries: requestedKeys.map((indicatorKey) => ({
      queryKey: ['chart', 'indicator', assetId, rangeKey, indicatorKey],
      enabled: Boolean(assetId && hasBaseData && isRangeReady),
      staleTime: 60000,
      refetchOnWindowFocus: false,
      queryFn: async () => {
        const rangeParams = buildChartRangeParams(period, customStartDate, customEndDate);
        const endpoint = `/stock-data/${assetId}/technical-indicators?${rangeParams}&indicators=${encodeURIComponent(indicatorKey)}`;
        const json = await fetchApi(endpoint, { staleTime: 60000 });
        return json?.indicators || {};
      }
    }))
  });

  const indicatorsMap = useMemo(() => {
    const merged = { ...seedIndicators };
    queryResults.forEach((result) => {
      if (result.data && typeof result.data === 'object') {
        Object.assign(merged, result.data);
      }
    });
    return merged;
  }, [seedIndicators, queryResults]);

  const bollingerSignal = useMemo(
    () => extractBollingerSignal(indicatorsMap.bollinger),
    [indicatorsMap]
  );

  return {
    indicatorsMap,
    bollingerSignal
  };
}

export default useChartIndicators;
