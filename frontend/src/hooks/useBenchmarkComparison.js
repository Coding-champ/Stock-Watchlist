import { useQuery } from '@tanstack/react-query';
import { apiJson } from './useApiQuery';
import { queryKeys } from '../utils/queryKeys';

const PERIOD_OPTIONS = ['1mo', '3mo', '6mo', '1y', '2y', '5y'];

export function useBenchmarkComparison(stockId, indexSymbol, period = '1y', enabled = true) {
  return useQuery({
    queryKey: queryKeys.stocks.benchmarkComparison(stockId, indexSymbol, period),
    queryFn: ({ signal }) => {
      if (!stockId || !indexSymbol) return null;
      return apiJson(
        `/stocks/${stockId}/benchmark-comparison?index_symbol=${encodeURIComponent(indexSymbol)}&period=${encodeURIComponent(period)}`,
        { signal }
      );
    },
    enabled: enabled && !!stockId && !!indexSymbol,
    staleTime: 60 * 60 * 1000,
    retry: 1,
  });
}

export function inferDefaultBenchmark(country) {
  if (!country) return '^GSPC';
  const c = country.toUpperCase();
  if (c === 'US' || c === 'USA') return '^GSPC';
  if (c === 'DE' || c.includes('GERM')) return '^GDAXI';
  if (c === 'GB' || c === 'UK') return '^FTSE';
  if (c === 'JP') return '^N225';
  return '^GSPC';
}

export const BENCHMARK_PERIODS = PERIOD_OPTIONS;

export default useBenchmarkComparison;
