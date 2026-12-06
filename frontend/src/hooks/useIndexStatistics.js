import { useQuery } from '@tanstack/react-query';
import { apiJson } from './useApiQuery';
import { queryKeys } from '../utils/queryKeys';

/**
 * Fetch comprehensive statistics for an index
 * @param {string} tickerSymbol - Index ticker symbol (e.g., '^GSPC')
 * @param {number} riskFreeRate - Annual risk-free rate (default 0.04 for 4%)
 * @returns {object} Query result with statistics data
 */
export function useIndexStatistics(tickerSymbol, riskFreeRate = 0.04) {
  return useQuery({
    queryKey: queryKeys.indices.statistics(tickerSymbol, riskFreeRate),
    queryFn: ({ signal }) =>
      apiJson(`/indices/${encodeURIComponent(tickerSymbol)}/statistics?risk_free_rate=${riskFreeRate}`, {
        cache: 'no-store',
        signal,
      }),
    enabled: !!tickerSymbol,
    retry: 2,
    staleTime: 5 * 60 * 1000,
  });
}
