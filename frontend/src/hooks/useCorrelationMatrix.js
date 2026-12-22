import { useQuery } from '@tanstack/react-query';
import { apiJson } from './useApiQuery';
import { queryKeys } from '../utils/queryKeys';

export function useCorrelationMatrix(symbols, period = '1y', enabled = true) {
  const symList = Array.isArray(symbols)
    ? [...symbols]
    : (typeof symbols === 'string'
        ? symbols.split(',').map((s) => s.trim()).filter(Boolean)
        : []);
  const sortedSymbolsKey = [...symList].sort().join(',');

  return useQuery({
    queryKey: queryKeys.indices.correlationMatrix(sortedSymbolsKey, period),
    queryFn: ({ signal }) => {
      if (!symList.length) return null;
      const joined = symList.join(',');
      return apiJson(
        `/indices/correlation-matrix?symbols=${encodeURIComponent(joined)}&period=${encodeURIComponent(period)}`,
        { signal }
      );
    },
    enabled: enabled && symList.length > 1,
    staleTime: 30 * 60 * 1000,
    retry: 1,
  });
}

export default useCorrelationMatrix;
