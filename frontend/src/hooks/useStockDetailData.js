import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import API_BASE from '../config';

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.json();
}

export function formatFundamentalQuarter(fundamental) {
  const period = fundamental?.period ? String(fundamental.period) : '';
  const periodMatch = period.match(/(?:FY)?(\d{4})Q([1-4])/i);
  if (periodMatch) return `Q${periodMatch[2]} ${periodMatch[1]}`;

  if (fundamental?.period_end_date) {
    const periodEndDate = new Date(fundamental.period_end_date);
    if (!Number.isNaN(periodEndDate.getTime())) {
      const quarter = Math.floor(periodEndDate.getUTCMonth() / 3) + 1;
      return `Q${quarter} ${periodEndDate.getUTCFullYear()}`;
    }
  }

  return null;
}

/**
 * Declarative stock detail data hook using parallel React Query queries.
 */
export function useStockDetailData(stockId, initialStock = null) {
  const enabled = Boolean(stockId);

  const detailedQuery = useQuery({
    queryKey: ['api', `${API_BASE}/stocks/${stockId}/detailed`],
    enabled,
    staleTime: 300000,
    refetchOnWindowFocus: false,
    queryFn: () => fetchJson(`${API_BASE}/stocks/${stockId}/detailed`)
  });

  const fundamentalsQuery = useQuery({
    queryKey: ['api', `${API_BASE}/stocks/${stockId}/fundamentals?periods=1`],
    enabled,
    staleTime: 300000,
    refetchOnWindowFocus: false,
    retry: false,
    queryFn: async () => {
      try {
        return await fetchJson(`${API_BASE}/stocks/${stockId}/fundamentals?periods=1`);
      } catch {
        return null;
      }
    }
  });

  const calendarQuery = useQuery({
    queryKey: ['api', `${API_BASE}/stocks/${stockId}/calendar`],
    enabled,
    staleTime: 300000,
    refetchOnWindowFocus: false,
    retry: false,
    queryFn: async () => {
      try {
        return await fetchJson(`${API_BASE}/stocks/${stockId}/calendar`);
      } catch {
        return null;
      }
    }
  });

  const detailedPayload = detailedQuery.data;
  const extendedData = detailedPayload?.extended_data || null;

  const resolvedStock = useMemo(() => {
    if (initialStock && initialStock.id) {
      return initialStock;
    }
    if (!detailedPayload) {
      return initialStock;
    }
    const base = detailedPayload.stock || detailedPayload;
    return {
      id: Number(stockId),
      name: base?.name || detailedPayload?.name || `Aktie #${stockId}`,
      ticker_symbol: base?.ticker_symbol || detailedPayload?.ticker_symbol || '',
      isin: base?.isin || detailedPayload?.isin || null,
      country: base?.country || detailedPayload?.country || null,
      sector: base?.sector || detailedPayload?.sector || null,
      industry: base?.industry || detailedPayload?.industry || null,
      currency: base?.currency || detailedPayload?.currency || extendedData?.price_data?.currency || null,
      exchange: base?.exchange || detailedPayload?.exchange || null
    };
  }, [initialStock, detailedPayload, stockId, extendedData]);

  const irWebsite = useMemo(() => {
    if (!detailedPayload) return null;
    return (
      detailedPayload.ir_website ||
      extendedData?.website ||
      extendedData?.info_full?.website ||
      extendedData?.business_summary?.website ||
      null
    );
  }, [detailedPayload, extendedData]);

  const latestFundamentals = useMemo(() => {
    const rows = fundamentalsQuery.data?.data;
    return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
  }, [fundamentalsQuery.data]);

  const changeFromExtended = useMemo(() => {
    const current = extendedData?.price_data?.current_price;
    const prev =
      extendedData?.price_data?.previous_close ??
      extendedData?.price_data?.previousClose ??
      extendedData?.price_data?.previous_close_price ??
      null;
    if (typeof current === 'number' && typeof prev === 'number') {
      const absolute = current - prev;
      const relative = prev !== 0 ? (absolute / prev) * 100 : 0;
      return { absolute, relative };
    }
    return null;
  }, [extendedData]);

  const priceHistoryFallbackQuery = useQuery({
    queryKey: ['api', `${API_BASE}/stocks/${stockId}/price-history?limit=2`],
    enabled: enabled && detailedQuery.isFetched && !changeFromExtended,
    staleTime: 60000,
    refetchOnWindowFocus: false,
    retry: false,
    queryFn: async () => {
      try {
        const json = await fetchJson(`${API_BASE}/stocks/${stockId}/price-history?limit=2`);
        const raw = Array.isArray(json)
          ? json
          : (Array.isArray(json?.data) ? json.data : (Array.isArray(json?.price_series) ? json.price_series : []));
        const filtered = raw.filter((e) => e && (e.close ?? e.price ?? e.current_price) != null);
        const ordered = filtered.slice().sort((a, b) => new Date(a.date || a.timestamp) - new Date(b.date || b.timestamp));
        if (ordered.length >= 2) {
          const first = Number(ordered[ordered.length - 2].close ?? ordered[ordered.length - 2].price ?? ordered[ordered.length - 2].current_price);
          const last = Number(ordered[ordered.length - 1].close ?? ordered[ordered.length - 1].price ?? ordered[ordered.length - 1].current_price);
          if (!Number.isNaN(first) && !Number.isNaN(last)) {
            const absolute = last - first;
            const relative = first !== 0 ? (absolute / first) * 100 : 0;
            return { absolute, relative };
          }
        }
        return null;
      } catch {
        return null;
      }
    }
  });

  const changeInfo = changeFromExtended ?? priceHistoryFallbackQuery.data ?? null;

  return {
    stock: resolvedStock,
    extendedData,
    latestFundamentals,
    irWebsite,
    calendarData: calendarQuery.data || null,
    changeInfo,
    loading: detailedQuery.isLoading && !detailedPayload,
    error: detailedQuery.error
  };
}

export default useStockDetailData;
