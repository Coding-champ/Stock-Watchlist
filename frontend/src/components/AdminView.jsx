import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiJson } from '../hooks/useApiQuery';
import { queryKeys } from '../utils/queryKeys';
import { useUI } from '../context/UIContext';
import styles from './AdminView.module.css';

const emptyForm = {
  name: '',
  ticker_symbol: '',
  isin: '',
  wkn: '',
  country: '',
  industry: '',
  sector: '',
};

function AdminView({ showToast: propShowToast }) {
  const ui = useUI();
  const notify = propShowToast || ui.showToast;
  const queryClient = useQueryClient();

  const [includeArchived, setIncludeArchived] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [ticker, setTicker] = useState('');
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);

  const assetsQuery = useQuery({
    queryKey: queryKeys.admin.assets(includeArchived),
    queryFn: ({ signal }) => apiJson(`/admin/assets?include_archived=${includeArchived}`, { signal }),

    staleTime: 30 * 1000,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (assetsQuery.isSuccess) {
      setSelectedIds([]);
    }
  }, [assetsQuery.dataUpdatedAt, assetsQuery.isSuccess]);

  useEffect(() => {
    if (assetsQuery.error) {
      console.error('Admin assets could not be loaded:', assetsQuery.error);
      notify('Assets konnten nicht geladen werden', 'error');
    }
  }, [assetsQuery.error, notify]);

  const assets = useMemo(() => assetsQuery.data?.items || [], [assetsQuery.data]);
  const loading = assetsQuery.isLoading;

  const invalidateAssets = () => queryClient.invalidateQueries({ queryKey: queryKeys.admin.assetsRoot() });

  const reloadSelectedMutation = useMutation({
    mutationFn: (stockIds) =>
      apiJson('/admin/assets/reload-selected', {
        method: 'POST',
        body: { stock_ids: stockIds },
      }),

    onSuccess: (result) => {
      invalidateAssets();
      if (result?.failed) {
        notify(`${result.refreshed} ausgewählte Assets geladen, ${result.failed} fehlgeschlagen`, 'warning');
      } else {
        notify(`${result?.refreshed || 0} ausgewählte Assets erfolgreich neu geladen`, 'success');
      }
    },

    onError: (error) => {
      notify(`Reload selected fehlgeschlagen: ${error.message}`, 'error');
    }
  });

  const reloadAllMutation = useMutation({
    mutationFn: () => apiJson('/admin/assets/reload-all', { method: 'POST' }),

    onSuccess: (result) => {
      invalidateAssets();
      if (result?.failed) {
        notify(`${result.refreshed} Assets geladen, ${result.failed} fehlgeschlagen`, 'warning');
      } else {
        notify(`${result?.refreshed || 0} Assets erfolgreich neu geladen`, 'success');
      }
    },

    onError: (error) => {
      notify(`Reload all fehlgeschlagen: ${error.message}`, 'error');
    }
  });

  const reloadAssetMutation = useMutation({
    mutationFn: (asset) => apiJson(`/admin/assets/${asset.id}/reload`, { method: 'POST' }),
    onMutate: (asset) => setBusyId(asset.id),

    onSuccess: (_, asset) => {
      invalidateAssets();
      notify(`Daten für ${asset.ticker_symbol} wurden neu geladen`, 'success');
    },

    onError: (error) => {
      notify(`Reload fehlgeschlagen: ${error.message}`, 'error');
    },

    onSettled: () => setBusyId(null)
  });

  const archiveAssetMutation = useMutation({
    mutationFn: (asset) => apiJson(`/admin/assets/${asset.id}`, { method: 'DELETE' }),
    onMutate: (asset) => setBusyId(asset.id),

    onSuccess: (_, asset) => {
      invalidateAssets();
      notify(`${asset.name} wurde archiviert`, 'success');
    },

    onError: () => {
      notify('Asset konnte nicht archiviert werden', 'error');
    },

    onSettled: () => setBusyId(null)
  });

  const restoreAssetMutation = useMutation({
    mutationFn: (asset) => apiJson(`/admin/assets/${asset.id}/restore`, { method: 'POST' }),
    onMutate: (asset) => setBusyId(asset.id),

    onSuccess: (_, asset) => {
      invalidateAssets();
      notify(`${asset.name} wurde wieder aktiviert`, 'success');
    },

    onError: () => {
      notify('Asset konnte nicht aktiviert werden', 'error');
    },

    onSettled: () => setBusyId(null)
  });

  const importAssetMutation = useMutation({
    mutationFn: (tickerSymbol) =>
      apiJson('/admin/assets/import', {
        method: 'POST',
        body: { ticker_symbol: tickerSymbol, period: 'max', interval: '1d' },
      }),

    onSuccess: () => {
      setTicker('');
      invalidateAssets();
      notify('Asset und Historie wurden importiert', 'success');
    },

    onError: (error) => {
      notify(`Import fehlgeschlagen: ${error.message}`, 'error');
    }
  });

  const saveAssetMutation = useMutation({
    mutationFn: ({ id, payload }) =>
      apiJson(`/admin/assets/${id}`, {
        method: 'PUT',
        body: payload,
      }),

    onSuccess: () => {
      setEditing(null);
      invalidateAssets();
      notify('Asset gespeichert', 'success');
    },

    onError: () => {
      notify('Asset konnte nicht gespeichert werden', 'error');
    }
  });

  const toggleSelected = (assetId) => {
    setSelectedIds((current) => (current.includes(assetId)
      ? current.filter((id) => id !== assetId)
      : [...current, assetId]));
  };

  const toggleAllSelected = () => {
    setSelectedIds((current) => (current.length === assets.length ? [] : assets.map((asset) => asset.id)));
  };

  const reloadSelectedAssets = () => {
    if (!selectedIds.length) return;
    reloadSelectedMutation.mutate(selectedIds);
  };

  const archiveAsset = async (asset) => {
    const confirmed = await ui.confirm({
      title: 'Asset archivieren?',
      message: `${asset.name} wirklich archivieren?`,
      note: 'Historische Kurs- und Fundamentaldaten bleiben erhalten und können jederzeit wieder aktiviert werden.',
      confirmLabel: 'Archivieren',
      confirmVariant: 'danger',
    });
    if (!confirmed) return;
    archiveAssetMutation.mutate(asset);
  };

  const importAsset = (event) => {
    event.preventDefault();
    if (!ticker.trim()) return;
    importAssetMutation.mutate(ticker.trim());
  };

  const startEditing = (asset) => {
    setEditing(asset);
    setForm({
      name: asset.name || '',
      ticker_symbol: asset.ticker_symbol || '',
      isin: asset.isin || '',
      wkn: '',
      country: '',
      industry: '',
      sector: '',
    });
  };

  const saveAsset = (event) => {
    event.preventDefault();
    if (!editing) return;
    saveAssetMutation.mutate({ id: editing.id, payload: form });
  };

  const reloadingAll = reloadAllMutation.isPending;
  const reloadingSelected = reloadSelectedMutation.isPending;
  const importing = importAssetMutation.isPending;

  return (
    <main className={`layout__content ${styles.adminView}`}>
      <section className="panel">
        <div className="panel__header">
          <div className="panel__title-group">
            <div className="panel__eyebrow">Administration</div>
            <div className="panel__title">Assets & Datenqualität</div>
            <div className="panel__subtitle">Stammdaten verwalten und fehlende Kurslieferungen gezielt erneut laden.</div>
          </div>
          <label className={styles.toggle}>
            <input type="checkbox" checked={includeArchived} onChange={(event) => setIncludeArchived(event.target.checked)} />
            Archivierte anzeigen
          </label>
          <button className="btn btn--ghost" type="button" onClick={() => reloadAllMutation.mutate()} disabled={reloadingAll || loading}>
            {reloadingAll ? 'Alle werden geladen …' : '↻ Reload all'}
          </button>
          <button className="btn btn--ghost" type="button" onClick={reloadSelectedAssets} disabled={!selectedIds.length || reloadingSelected || reloadingAll || loading}>
            {reloadingSelected ? 'Auswahl wird geladen …' : `↻ Reload selected${selectedIds.length ? ` (${selectedIds.length})` : ''}`}
          </button>
        </div>
        <form className={styles.importForm} onSubmit={importAsset}>
          <input value={ticker} onChange={(event) => setTicker(event.target.value)} placeholder="Ticker, z. B. AAPL" aria-label="Ticker-Symbol" />
          <button className="btn" type="submit" disabled={importing}>{importing ? 'Import läuft …' : 'Asset per Ticker importieren'}</button>
        </form>
      </section>

      <section className={`panel ${styles.tablePanel}`}>
        {loading ? <div className={styles.empty}>Assets werden geladen …</div> : (
          <div className={styles.tableWrap}>
            <table className={`table ${styles.table}`}>
              <thead>
                <tr>
                  <th><input type="checkbox" checked={assets.length > 0 && selectedIds.length === assets.length} onChange={toggleAllSelected} aria-label="Alle Assets auswählen" /></th>
                  <th>Typ</th><th>Name</th><th>ISIN</th><th>Datenquelle</th><th>Letzte Lieferung</th><th>Status</th><th>Aktionen</th>
                </tr>
              </thead>
              <tbody>
                {assets.map((asset) => (
                  <tr key={asset.id} className={!asset.is_active ? styles.archivedRow : ''}>
                    <td><input type="checkbox" checked={selectedIds.includes(asset.id)} onChange={() => toggleSelected(asset.id)} aria-label={`${asset.name} auswählen`} /></td>
                    <td>{asset.asset_type}</td>
                    <td><strong>{asset.name}</strong><small>{asset.ticker_symbol}</small></td>
                    <td className={styles.numericCell}>{asset.isin || '—'}</td>
                    <td>{asset.data_source}</td>
                    <td className={styles.numericCell}>{asset.last_successful_delivery || 'Noch keine'}</td>
                    <td><span className={`${styles.status} ${asset.quality_status === 'ok' ? styles.statusOk : styles.statusMissing}`}>{asset.quality_status === 'ok' ? 'OK' : 'Fehlt'}</span></td>
                    <td className={styles.actions}>
                      {asset.quality_status === 'missing' && (
                        <button className="btn btn--ghost" disabled={busyId === asset.id} onClick={() => reloadAssetMutation.mutate(asset)}>
                          {busyId === asset.id ? 'Lädt …' : '↻ Reload'}
                        </button>
                      )}
                      <button className="btn btn--ghost" onClick={() => startEditing(asset)}>Bearbeiten</button>
                      {asset.is_active ? (
                        <button className="btn btn-danger" disabled={busyId === asset.id} onClick={() => archiveAsset(asset)}>Archivieren</button>
                      ) : (
                        <button className="btn btn--ghost" disabled={busyId === asset.id} onClick={() => restoreAssetMutation.mutate(asset)}>Aktivieren</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!assets.length && <div className={styles.empty}>Keine Assets gefunden.</div>}
          </div>
        )}
      </section>

      {editing && (
        <div className={styles.modalBackdrop} role="presentation">
          <form className={`panel ${styles.modal}`} onSubmit={saveAsset}>
            <div className="panel__header"><div className="panel__title">Asset bearbeiten</div><button type="button" className="drawer__close" onClick={() => setEditing(null)}>×</button></div>
            {Object.keys(form).map((field) => (
              <label className={styles.field} key={field}><span>{field.replace('_', ' ')}</span><input value={form[field]} onChange={(event) => setForm({ ...form, [field]: event.target.value })} /></label>
            ))}
            <div className={styles.modalActions}><button type="button" className="btn btn--ghost" onClick={() => setEditing(null)}>Abbrechen</button><button type="submit" className="btn" disabled={saveAssetMutation.isPending}>Speichern</button></div>
          </form>
        </div>
      )}
    </main>
  );
}

export default AdminView;
