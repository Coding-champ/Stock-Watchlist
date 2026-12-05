import { useQuery } from '@tanstack/react-query';
import API_BASE from '../config';

/**
 * Fetch comprehensive statistics for an index
 * @param {string} tickerSymbol - Index ticker symbol (e.g., '^GSPC')
 * @param {number} riskFreeRate - Annual risk-free rate (default 0.04 for 4%)
 * @returns {object} Query result with statistics data
 */
export function useIndexStatistics(tickerSymbol, riskFreeRate = 0.04) {
  return useQuery({
    queryKey: ['index-statistics', tickerSymbol, riskFreeRate],
    queryFn: async () => {
      const response = await fetch(`${API_BASE}/indices/${encodeURIComponent(tickerSymbol)}/statistics?risk_free_rate=${riskFreeRate}`, { cache: 'no-store' });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.detail || `Failed to fetch statistics for ${tickerSymbol} (${response.status})`);
      }
      return response.json();
    },
    enabled: !!tickerSymbol,
    retry: 2,
    staleTime: 5 * 60 * 1000, // Statistics are relatively stable, cache for 5 minutes
  });
}
