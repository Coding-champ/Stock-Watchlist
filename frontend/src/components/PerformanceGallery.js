import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiJson } from '../hooks/useApiQuery';
import { queryKeys } from '../utils/queryKeys';
import { useUI } from '../context/UIContext';
import { formatDisplayNumber } from '../utils/numberFormatting';

const PAGE_LIMIT = 60;

function PerformanceGallery({ period, onToast }) {
  const ui = useUI();
  const notify = onToast || ui.showToast;
  const queryClient = useQueryClient();

  const [busyTicker, setBusyTicker] = useState(null);
  const containerRef = useRef(null);
  const loadMoreRef = useRef(null);

  const performanceQuery = useInfiniteQuery({
    queryKey: queryKeys.stocks.performance(period, 'infinite', PAGE_LIMIT),
    initialPageParam: 1,
    queryFn: ({ pageParam = 1, signal }) =>
      apiJson(
        `/stocks/performance?period=${encodeURIComponent(period)}&points=24&sort=desc&page=${pageParam}&limit=${PAGE_LIMIT}&includeSignals=true`,
        { signal }
      ),

    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
    getNextPageParam: (lastPage, allPages) => {
      const count = Array.isArray(lastPage?.items) ? lastPage.items.length : 0;
      return count === PAGE_LIMIT ? allPages.length + 1 : undefined;
    },
  });

  const items = useMemo(
    () => (performanceQuery.data?.pages || []).flatMap((page) => (Array.isArray(page?.items) ? page.items : [])),
    [performanceQuery.data]
  );

  const watchlistsQuery = useQuery({
    queryKey: queryKeys.watchlists.all(),
    queryFn: ({ signal }) => apiJson('/watchlists/', { signal }),

    staleTime: 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const quickWatchlist = useMemo(() => {
    const lists = Array.isArray(watchlistsQuery.data) ? watchlistsQuery.data : [];
    return lists.find((wl) => (wl.name || '').toLowerCase() === 'quick insights') || null;
  }, [watchlistsQuery.data]);

  const quickWatchlistId = quickWatchlist?.id || null;

  const quickStocksQuery = useQuery({
    queryKey: queryKeys.stocks.inWatchlist(quickWatchlistId),
    queryFn: ({ signal }) => apiJson(`/stocks/?watchlist_id=${quickWatchlistId}`, { signal }),

    enabled: Boolean(quickWatchlistId),
    staleTime: 30 * 1000,
    refetchOnWindowFocus: false,
  });

  const favoritedTickers = useMemo(() => {
    const stocks = Array.isArray(quickStocksQuery.data) ? quickStocksQuery.data : [];
    return new Set(stocks.map((s) => s.ticker_symbol));
  }, [quickStocksQuery.data]);

  const { hasNextPage, isFetchingNextPage, fetchNextPage, isLoading, error } = performanceQuery;

  // IntersectionObserver to trigger loading more when sentinel enters view
  useEffect(() => {
    if (!hasNextPage) return undefined;
    const rootEl = containerRef.current ? containerRef.current.closest('.drawer__body') : null;
    const sentinel = loadMoreRef.current;
    if (!sentinel) return undefined;
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && !isFetchingNextPage && hasNextPage) {
            fetchNextPage();
          }
        });
      },
      { root: rootEl || null, rootMargin: '200px', threshold: 0 }
    );
    obs.observe(sentinel);
    return () => obs.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const favoriteMutation = useMutation({
    mutationFn: async ({ ticker, stockId, already }) => {
      let wlId = quickWatchlistId;
      if (!wlId) {
        const lists = await apiJson('/watchlists/');
        const found = Array.isArray(lists)
          ? lists.find((wl) => (wl.name || '').toLowerCase() === 'quick insights')
          : null;
        if (found?.id) {
          wlId = found.id;
        } else {
          const created = await apiJson('/watchlists/', {
            method: 'POST',
            body: { name: 'Quick Insights', description: 'Auto-created for Quick Insights' },
          });
          wlId = created.id;
        }
      }

      if (already) {
        await apiJson(`/stocks/${stockId}?watchlist_id=${wlId}`, { method: 'DELETE' });
        return { action: 'removed', wlId, ticker };
      }

      try {
        await apiJson('/stocks/add-by-ticker', {
          method: 'POST',
          body: { ticker_symbol: ticker, watchlist_id: wlId },
        });
        return { action: 'added', wlId, ticker };
      } catch (err) {
        if (err?.message && /exists|already/i.test(err.message)) {
          return { action: 'exists', wlId, ticker };
        }
        throw err;
      }
    },

    onMutate: ({ ticker }) => {
      setBusyTicker(ticker);
    },

    onSuccess: ({ action, wlId, ticker }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.watchlists.all() });
      queryClient.invalidateQueries({ queryKey: queryKeys.stocks.inWatchlist(wlId) });
      if (action === 'removed') {
        notify?.(`Entfernt · ${ticker} aus Quick Insights`, 'info');
      } else if (action === 'exists') {
        notify?.(`Bereits vorhanden · ${ticker} in Quick Insights`, 'info');
      } else {
        notify?.(`✓ Hinzugefügt · ${ticker} → Quick Insights`, 'info');
      }
    },

    onError: (err, { ticker, already }) => {
      console.error('Favorite error', err);
      if (already) {
        notify?.(`Konnte ${ticker} nicht entfernen`, 'error');
      } else {
        notify?.(`Fehler beim Hinzufügen · ${ticker}`, 'error');
      }
    },

    onSettled: () => {
      setBusyTicker(null);
    }
  });

  if (isLoading && !items.length) return <div className="loading">Lade…</div>;
  if (error && !items.length) return <div className="empty-state">Konnte Performance nicht laden</div>;
  if (!items.length) return <div className="empty-state">Keine Daten</div>;

  return (
    <div ref={containerRef}>
      <div className="gallery-grid">
        {items.map((it) => {
          const isFavorited = favoritedTickers.has(it.ticker);
          const isBusy = busyTicker === it.ticker;
          return (
            <div key={it.id} className={`gallery-card ${isFavorited ? 'gallery-card--favorited' : ''}`}>
              <div className="gallery-card__header">
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <div className="gallery-card__title">{it.name}</div>
                  <div className="gallery-card__subtitle">{it.ticker}</div>
                </div>
                <button
                  type="button"
                  className={`icon-btn ${isFavorited ? 'icon-btn--active' : ''}`}
                  title={isFavorited ? 'In Quick Insights' : 'Zu Quick Insights hinzufügen'}
                  onClick={() => favoriteMutation.mutate({ ticker: it.ticker, stockId: it.id, already: isFavorited })}
                  disabled={isBusy}
                >
                  {isBusy ? (
                    <svg width="18" height="18" viewBox="0 0 24 24" className="icon-spinner" aria-hidden>
                      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" fill="none" opacity="0.25" />
                      <path d="M22 12a10 10 0 0 1-10 10" stroke="currentColor" strokeWidth="3" fill="none" />
                    </svg>
                  ) : (
                    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden>
                      <path d="M12 21s-6.716-3.868-9.193-6.346C.761 12.61.5 9.5 2.318 7.682 4.136 5.864 7.246 6.125 9.654 8.533L12 10.879l2.346-2.346c2.408-2.408 5.518-2.669 7.336-.851 1.818 1.818 1.557 4.928-.489 6.972C18.716 17.132 12 21 12 21z" fill="currentColor" />
                    </svg>
                  )}
                </button>
              </div>
              <MiniSparkline data={(it.price_series || []).map((p) => p.close)} />
              <div className="gallery-card__footer">
                <span className="perf">{it.performance_pct != null ? `${formatDisplayNumber(it.performance_pct)}%` : '-'}</span>
                <div className="badges">
                  <Badge label="RSI" value={it.signals?.rsi?.signal || '–'} />
                  <Badge label="MACD" value={it.signals?.macd?.trend || '–'} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {hasNextPage && (
        <>
          <div ref={loadMoreRef} className="infinite-sentinel" />
          {isFetchingNextPage && (
            <div className="infinite-loader" role="status" aria-live="polite">
              <div className="spinner" style={{ width: 24, height: 24, borderWidth: 3 }} />
            </div>
          )}
        </>
      )}
    </div>
  );
}

function MiniSparkline({ data, w = 140, h = 48, color = 'var(--brand-primary)' }) {
  const rawId = useId();
  const gid = `g${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  if (!data || data.length < 2) return <div className="sparkline sparkline--empty">–</div>;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const pts = data.map((v, i) => ({ x: (i / (data.length - 1)) * w, y: h - ((v - min) / range) * h }));
  const path = pts.reduce((a, p, i) => (i ? `${a} L ${p.x},${p.y}` : `M ${p.x},${p.y}`), '');
  const area = `${path} L ${w},${h} L 0,${h} Z`;
  const last = pts[pts.length - 1];
  return (
    <div className="sparkline" aria-hidden="true">
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.35" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={area} fill={`url(#${gid})`} className="sparkline__area" />
        <path d={path} stroke={color} strokeWidth="2" className="sparkline__line" />
        <circle cx={last.x} cy={last.y} r="3.5" fill={color} className="sparkline__dot" />
      </svg>
    </div>
  );
}

function Badge({ label, value }) {
  const tone = (value === 'bullish' || value === 'oversold')
    ? 'success'
    : (value === 'bearish' || value === 'overbought')
      ? 'warning'
      : 'neutral';
  const displayValue = value === 'bullish'
    ? '↑ bullish'
    : value === 'bearish'
      ? '↓ bearish'
      : value;
  return <span className={`badge badge--${tone}`} title={`${label}: ${value}`}>{label}: {displayValue}</span>;
}

export default PerformanceGallery;
