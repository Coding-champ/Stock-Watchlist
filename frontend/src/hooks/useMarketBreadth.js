import { useQuery } from '@tanstack/react-query';
import { apiJson } from './useApiQuery';
import { queryKeys } from '../utils/queryKeys';

export function useBreadthSnapshot(symbol, date = null, enabled = true) {
  return useBreadthSnapshotWithMode(symbol, date, enabled, 'sma200');
}

export function useBreadthSnapshotWithMode(symbol, date = null, enabled = true, mode = 'sma200') {
  return useQuery({
    queryKey: queryKeys.indices.breadthSnapshot(symbol, date, mode),
    queryFn: ({ signal }) => {
      const params = [];
      if (date) params.push(`date_param=${encodeURIComponent(date)}`);
      if (mode) params.push(`mode=${encodeURIComponent(mode)}`);
      const qs = params.length ? `?${params.join('&')}` : '';
      return apiJson(`/indices/${encodeURIComponent(symbol)}/breadth${qs}`, { signal });
    },
    enabled: enabled && !!symbol,
    staleTime: 5 * 60 * 1000,
  });
}

export function useBreadthHistory(symbol, days = 30, includeMcClellan = false, enabled = true) {
  return useBreadthHistoryWithMode(symbol, days, includeMcClellan, enabled, 'sma200');
}

export function useBreadthHistoryWithMode(symbol, days = 30, includeMcClellan = false, enabled = true, mode = 'sma200') {
  return useQuery({
    queryKey: queryKeys.indices.breadthHistory(symbol, days, includeMcClellan, mode),
    queryFn: ({ signal }) =>
      apiJson(
        `/indices/${encodeURIComponent(symbol)}/breadth/history?days=${days}&include_mcclellan=${includeMcClellan}&mode=${encodeURIComponent(mode)}`,
        { signal }
      ),
    enabled: enabled && !!symbol,
    staleTime: 5 * 60 * 1000,
  });
}

const marketBreadthHooks = {
  useBreadthSnapshot,
  useBreadthHistory,
  useBreadthSnapshotWithMode,
  useBreadthHistoryWithMode,
};

export default marketBreadthHooks;
