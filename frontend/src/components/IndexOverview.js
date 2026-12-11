import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiJson, resolveApiUrl } from '../hooks/useApiQuery';
import { useIndices } from '../hooks/useIndices';
import { useUI } from '../context/UIContext';
import IndexCard from './IndexCard';
import './IndexOverview.css';

function IndexOverview({ onIndexClick }) {
  const { data: indices, isLoading, error } = useIndices();
  const queryClient = useQueryClient();
  const { showToast } = useUI();
  const [refreshingSymbol, setRefreshingSymbol] = useState(null);
  const [refreshAllProgress, setRefreshAllProgress] = useState(null);
  const isRefreshing = Boolean(refreshingSymbol || refreshAllProgress);

  const invalidateIndexData = async (symbols) => {
    await queryClient.invalidateQueries({
      queryKey: ['api', resolveApiUrl('/indices')],
    });

    const indexUrls = symbols.flatMap((symbol) => [
      resolveApiUrl(`/indices/${symbol}`),
      resolveApiUrl(`/indices/${encodeURIComponent(symbol)}`),
    ]);

    await queryClient.invalidateQueries({
      predicate: (query) => (
        query.queryKey[0] === 'api'
        && typeof query.queryKey[1] === 'string'
        && indexUrls.some((baseUrl) => (
          query.queryKey[1] === baseUrl || query.queryKey[1].startsWith(`${baseUrl}/`)
        ))
      ),
    });
  };

  const loadIndexPrices = async (index) => {
    const result = await apiJson(
      `/indices/${encodeURIComponent(index.ticker_symbol)}/load-prices?period=max&interval=1d`,
      { method: 'POST' }
    );
    if (!result?.success) {
      throw new Error(result?.error || 'Die Kursdaten konnten nicht aktualisiert werden.');
    }
    return result;
  };

  const refreshIndex = async (index) => {
    if (isRefreshing) return;
    setRefreshingSymbol(index.ticker_symbol);
    try {
      const result = await loadIndexPrices(index);
      await invalidateIndexData([index.ticker_symbol]);
      showToast(
        `Kursdaten für ${index.name} aktualisiert (${result.count || 0} Kurspunkte).`,
        'success'
      );
    } catch (refreshError) {
      console.error(`Kursdaten für ${index.ticker_symbol} konnten nicht aktualisiert werden:`, refreshError);
      showToast(`Aktualisierung für ${index.name} fehlgeschlagen: ${refreshError.message}`, 'error');
    } finally {
      setRefreshingSymbol(null);
    }
  };

  const refreshAllIndices = async () => {
    if (isRefreshing || !indices?.length) return;

    const failed = [];
    const refreshed = [];
    let priceCount = 0;
    setRefreshAllProgress({ current: 0, total: indices.length, symbol: null });

    for (let i = 0; i < indices.length; i += 1) {
      const index = indices[i];
      setRefreshAllProgress({ current: i + 1, total: indices.length, symbol: index.ticker_symbol });
      try {
        const result = await loadIndexPrices(index);
        refreshed.push(index.ticker_symbol);
        priceCount += result.count || 0;
      } catch (refreshError) {
        console.error(`Kursdaten für ${index.ticker_symbol} konnten nicht aktualisiert werden:`, refreshError);
        failed.push(index.ticker_symbol);
      }

      if (i < indices.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
    }

    try {
      if (refreshed.length) {
        await invalidateIndexData(refreshed);
      }

      if (failed.length) {
        const appearance = refreshed.length ? 'warning' : 'error';
        showToast(
          `${refreshed.length} von ${indices.length} Indizes aktualisiert, ${failed.length} fehlgeschlagen: ${failed.join(', ')}.`,
          appearance
        );
      } else {
        showToast(
          `Kursdaten für alle ${refreshed.length} Indizes aktualisiert (${priceCount} Kurspunkte).`,
          'success'
        );
      }
    } catch (refreshError) {
      console.error('Indexkurse wurden geladen, aber die Anzeige konnte nicht aktualisiert werden:', refreshError);
      showToast(`Anzeige der aktualisierten Indexkurse fehlgeschlagen: ${refreshError.message}`, 'error');
    } finally {
      setRefreshAllProgress(null);
    }
  };

  if (isLoading) {
    return (
      <div className="index-overview">
        <div className="loading-state">Lade Indizes...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="index-overview">
        <div className="error-state">Fehler beim Laden der Indizes: {error.message}</div>
      </div>
    );
  }

  // Group indices by region
  const groupedIndices = {};
  if (indices && indices.length > 0) {
    indices.forEach(index => {
      const region = index.region || 'Sonstige';
      if (!groupedIndices[region]) {
        groupedIndices[region] = [];
      }
      groupedIndices[region].push(index);
    });
  }

  return (
    <div className="index-overview">
      <div className="index-overview-header">
        <h2>Marktindizes</h2>
        <div className="index-overview-actions">
          <button
            type="button"
            className="btn btn--ghost"
            onClick={refreshAllIndices}
            disabled={isRefreshing || !indices?.length}
            title="Kursdaten für alle Indizes aktualisieren"
          >
            <span className="btn__icon" aria-hidden="true">
              {refreshAllProgress ? <span className="icon-spinner">⟳</span> : '⟳'}
            </span>
            <span>
              {refreshAllProgress
                ? `Aktualisiere ${refreshAllProgress.current}/${refreshAllProgress.total} …`
                : 'Alle aktualisieren'}
            </span>
          </button>
          <div className="index-stats">
            <span>{indices?.length || 0} Indizes</span>
          </div>
        </div>
      </div>

      {Object.keys(groupedIndices).length === 0 ? (
        <div className="empty-state">
          <p>Keine Indizes gefunden.</p>
          <p className="hint">Führen Sie das Seeding-Skript aus, um Indizes zu erstellen.</p>
        </div>
      ) : (
        Object.entries(groupedIndices).map(([region, regionIndices]) => (
          <div key={region} className="region-group">
            <h3 className="region-title">{region}</h3>
            <div className="indices-grid">
              {regionIndices.map(index => (
                <IndexCard
                  key={index.id}
                  index={index}
                  onClick={() => onIndexClick && onIndexClick(index)}
                  onRefresh={() => refreshIndex(index)}
                  refreshing={refreshingSymbol === index.ticker_symbol
                    || refreshAllProgress?.symbol === index.ticker_symbol}
                  refreshDisabled={isRefreshing}
                />
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}

export default IndexOverview;
