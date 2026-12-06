import { useQuery } from '@tanstack/react-query';
import { apiJson } from './useApiQuery';
import { queryKeys } from '../utils/queryKeys';

/**
 * Fetch sector breakdown for an index
 * @param {string} tickerSymbol - Index ticker symbol (e.g., '^GSPC')
 * @returns {object} Query result with sector breakdown data
 */
export function useIndexSectorBreakdown(tickerSymbol) {
  return useQuery({
    queryKey: queryKeys.indices.sectorBreakdown(tickerSymbol),
    queryFn: ({ signal }) =>
      apiJson(`/indices/${encodeURIComponent(tickerSymbol)}/sector-breakdown`, {
        cache: 'no-store',
        signal,
      }),
    enabled: !!tickerSymbol,
    retry: 2,
    staleTime: 10 * 60 * 1000,
  });
}
