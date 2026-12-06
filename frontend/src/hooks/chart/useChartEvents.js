import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  buildChartRangeKey,
  buildChartRangeParams,
  getPeriodInterval
} from '../../utils/chart/chartConfig';
import { useApi } from '../useApi';

/**
 * Declarative chart events hook (dividends, splits, earnings) with toggle debounce.
 * Returns pure event payload without mutating parent chart state.
 */
export function useChartEvents({
  assetId,
  period,
  customStartDate,
  customEndDate,
  enabled: hasBaseData,
  showDividends,
  showSplits,
  showEarnings,
  debounceMs = 350
}) {
  const { fetchApi } = useApi();
  const hasAnyEventToggle = Boolean(showDividends || showSplits || showEarnings);
  const [debouncedActive, setDebouncedActive] = useState(hasAnyEventToggle);

  useEffect(() => {
    if (!hasAnyEventToggle) {
      setDebouncedActive(false);
      return undefined;
    }
    const timer = setTimeout(() => {
      setDebouncedActive(true);
    }, debounceMs);
    return () => clearTimeout(timer);
  }, [hasAnyEventToggle, showDividends, showSplits, showEarnings, period, customStartDate, customEndDate, debounceMs]);

  const rangeKey = useMemo(
    () => buildChartRangeKey(period, customStartDate, customEndDate),
    [period, customStartDate, customEndDate]
  );
  const isRangeReady = period !== 'custom' || (Boolean(customStartDate) && Boolean(customEndDate));

  const query = useQuery({
    queryKey: ['chart', 'events', assetId, rangeKey],
    enabled: Boolean(assetId && hasBaseData && isRangeReady && debouncedActive && hasAnyEventToggle),
    staleTime: 30000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const interval = getPeriodInterval(period);
      const rangeParams = buildChartRangeParams(period, customStartDate, customEndDate);
      const endpoint = `/stock-data/${assetId}/chart?interval=${interval}&${rangeParams}&include_earnings=true`;
      const json = await fetchApi(endpoint, { staleTime: 30000 });
      return {
        dividends: json?.dividends || [],
        dividends_annual: json?.dividends_annual || [],
        splits: json?.splits || [],
        earnings: json?.earnings || []
      };
    }
  });

  if (!hasAnyEventToggle) {
    return null;
  }

  return query.data || null;
}

export default useChartEvents;
