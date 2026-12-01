import { useQuery } from '@tanstack/react-query';
import API_BASE from '../config';

/**
 * Fetch sector breakdown for an index
 * @param {string} tickerSymbol - Index ticker symbol (e.g., '^GSPC')
 * @returns {object} Query result with sector breakdown data
 */
export function useIndexSectorBreakdown(tickerSymbol) {
  return useQuery({
    queryKey: ['index-sector-breakdown', tickerSymbol],
    queryFn: async () => {
      const response = await fetch(`${API_BASE}/indices/${encodeURIComponent(tickerSymbol)}/sector-breakdown`, { cache: 'no-store' });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.detail || `Failed to fetch sector breakdown for ${tickerSymbol} (${response.status})`);
      }
      return response.json();
    },
    enabled: !!tickerSymbol,
    retry: 2,
    staleTime: 10 * 60 * 1000, // Sector data is relatively stable, cache for 10 minutes
  });
}
