import { useQuery } from '@tanstack/react-query';
import { apiJson } from './useApiQuery';
import { queryKeys } from '../utils/queryKeys';

export function useIndexTopFlops(symbol, limit = 5, enabled = true) {
  return useQuery({
    queryKey: queryKeys.indices.topFlops(symbol, limit),
    queryFn: ({ signal }) => {
      if (!symbol) return null;
      return apiJson(`/indices/${encodeURIComponent(symbol)}/top-flops?limit=${limit}`, { signal });
    },
    enabled: enabled && !!symbol,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
}

export default useIndexTopFlops;
