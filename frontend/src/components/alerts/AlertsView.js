import React, { useState, useEffect, useCallback } from 'react';
import { getAlertTypeLabel, getConditionLabel, getUnitForAlertType, formatNumber } from '../../utils/currencyUtils';
import { useAlerts } from '../../hooks/useAlerts';
import API_BASE from '../../config';
import { useQueryClient } from '@tanstack/react-query';
import ConfirmDialogModal from '../ConfirmDialogModal';
import styles from './AlertsView.module.css';

function AlertsView({ showToast }) {
  const { alerts, loading, loadAlerts, toggleAlert, deleteAlert, checkAllAlerts } = useAlerts(null, showToast);
  const [stocks, setStocks] = useState({});
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState('all'); // 'all', 'active', 'inactive', 'triggered'
  const [sortBy, setSortBy] = useState('created'); // 'created', 'triggered', 'stock', 'type'
  const [pendingDeleteAlertId, setPendingDeleteAlertId] = useState(null);
  const [deletingAlert, setDeletingAlert] = useState(false);

  const loadAllData = useCallback(async () => {
    try {
      // Load alerts
      await loadAlerts();
      
      // Load all stocks to get names
      const url = `${API_BASE}/watchlists/`;
      const watchlistsData = await queryClient.fetchQuery(['api', url], async () => {
        const r = await fetch(url);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      }, { staleTime: 60 * 1000 });
      
      // Create stock lookup
      const stockLookup = {};
      if (Array.isArray(watchlistsData)) {
        watchlistsData.forEach(watchlist => {
          watchlist.stocks?.forEach(stock => {
            stockLookup[stock.id] = stock;
          });
        });
      }
      
      setStocks(stockLookup);
    } catch (error) {
      console.error('Error loading data:', error);
      if (showToast) showToast('Fehler beim Laden der Daten', 'error');
    }
  }, [loadAlerts, showToast, queryClient]);

  useEffect(() => {
    loadAllData();
  }, [loadAllData]);

  const handleToggleAlert = async (alert) => {
    await toggleAlert(alert);
  };

  const handleDeleteAlert = (alertId) => {
    setPendingDeleteAlertId(alertId);
  };

  const confirmDeleteAlert = async () => {
    if (!pendingDeleteAlertId) return;
    try {
      setDeletingAlert(true);
      await deleteAlert(pendingDeleteAlertId);
      setPendingDeleteAlertId(null);
    } finally {
      setDeletingAlert(false);
    }
  };

  const handleCheckAll = async () => {
    try {
      const result = await checkAllAlerts();
      
      // Show toast notifications for triggered alerts
      if (result.triggered_count > 0 && result.triggered_alerts) {
        result.triggered_alerts.forEach((triggered, index) => {
          setTimeout(() => {
            const alertTypeLabel = getAlertTypeLabel(triggered.alert_type);
            const conditionLabel = getConditionLabel(triggered.condition);
            const message = `🔔 ${triggered.stock_name} (${triggered.ticker_symbol}) · ${alertTypeLabel} ${conditionLabel} ${triggered.threshold_value}`;
            if (showToast) showToast(message, 'warning');
          }, index * 1000); // Stagger toasts by 1 second
        });
      }
      
      if (showToast) {
        const summaryMessage = `${result.checked_count || 0} Alarme geprüft · ${result.triggered_count || 0} ausgelöst`;
        setTimeout(() => {
          showToast(summaryMessage, result.triggered_count > 0 ? 'info' : 'success');
        }, (result.triggered_alerts?.length || 0) * 1000);
      }
    } catch (error) {
      console.error('Error checking alerts:', error);
    }
  };

  // Filter alerts
  const filteredAlerts = alerts.filter(alert => {
    if (filter === 'active') return alert.is_active;
    if (filter === 'inactive') return !alert.is_active;
    if (filter === 'triggered') return alert.trigger_count > 0;
    return true;
  });

  // Sort alerts
  const sortedAlerts = [...filteredAlerts].sort((a, b) => {
    if (sortBy === 'created') {
      return new Date(b.created_at) - new Date(a.created_at);
    }
    if (sortBy === 'triggered') {
      if (!a.last_triggered && !b.last_triggered) return 0;
      if (!a.last_triggered) return 1;
      if (!b.last_triggered) return -1;
      return new Date(b.last_triggered) - new Date(a.last_triggered);
    }
    if (sortBy === 'stock') {
      const stockA = stocks[a.stock_id]?.name || '';
      const stockB = stocks[b.stock_id]?.name || '';
      return stockA.localeCompare(stockB);
    }
    if (sortBy === 'type') {
      return (a.alert_type || '').localeCompare(b.alert_type || '');
    }
    return 0;
  });

  // Statistics
  const stats = {
    total: alerts.length,
    active: alerts.filter(a => a.is_active).length,
    triggered: alerts.filter(a => a.trigger_count > 0).length,
    lastHour: alerts.filter(a => 
      a.last_triggered && 
      (new Date() - new Date(a.last_triggered)) < 3600000
    ).length
  };

  if (loading) {
    return (
      <div className="panel">
        <div className={styles.loadingState}>
          Lade Alarme...
        </div>
      </div>
    );
  }

  return (
    <div className="panel">
      {/* Header */}
      <div className="panel__title-group">
        <div className="panel__eyebrow">Überwachung</div>
        <div className="panel__title">Alarm-Dashboard</div>
        <div className="panel__subtitle">Übersicht und Verwaltung aller Alarme</div>
      </div>

      {/* Statistics */}
      <div className={styles.statsGrid}>
        <div className={`panel ${styles.statCard} ${styles.statCardNeutral}`}>
          <div className={`${styles.statLabel} ${styles.statLabelNeutral}`}>
            Gesamt
          </div>
          <div className={`${styles.statValue} ${styles.statValueNeutral}`}>
            {stats.total}
          </div>
        </div>
        <div className={`panel ${styles.statCard} ${styles.statCardSuccess}`}>
          <div className={`${styles.statLabel} ${styles.statLabelSuccess}`}>
            Aktiv
          </div>
          <div className={`${styles.statValue} ${styles.statValueSuccess}`}>
            {stats.active}
          </div>
        </div>
        <div className={`panel ${styles.statCard} ${styles.statCardDanger}`}>
          <div className={`${styles.statLabel} ${styles.statLabelDanger}`}>
            Ausgelöst
          </div>
          <div className={`${styles.statValue} ${styles.statValueDanger}`}>
            {stats.triggered}
          </div>
        </div>
        <div className={`panel ${styles.statCard} ${styles.statCardWarning}`}>
          <div className={`${styles.statLabel} ${styles.statLabelWarning}`}>
            Letzte Stunde
          </div>
          <div className={`${styles.statValue} ${styles.statValueWarning}`}>
            {stats.lastHour}
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className={`filter-bar filter-bar--surface ${styles.controlsBar}`}>
        <div className="filter-group">
          <label htmlFor="alert-filter">Filter</label>
          <select 
            id="alert-filter"
            value={filter} 
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="all">Alle Alarme</option>
            <option value="active">Nur Aktive</option>
            <option value="inactive">Nur Inaktive</option>
            <option value="triggered">Bereits ausgelöst</option>
          </select>
        </div>

        <div className="filter-group">
          <label htmlFor="alert-sort">Sortierung</label>
          <select 
            id="alert-sort"
            value={sortBy} 
            onChange={(e) => setSortBy(e.target.value)}
          >
            <option value="created">Erstellungsdatum</option>
            <option value="triggered">Zuletzt ausgelöst</option>
            <option value="stock">Nach Aktie</option>
            <option value="type">Nach Typ</option>
          </select>
        </div>

        <div className={styles.checkAllWrapper}>
          <button
            onClick={handleCheckAll}
            className="btn"
          >
            <span className="btn__icon">🔍</span>
            Alle Alarme prüfen
          </button>
        </div>
      </div>

      {/* Alerts List */}
      {sortedAlerts.length === 0 ? (
        <div className="empty-state empty-state--hero">
          <h2>Keine Alarme gefunden</h2>
          <p>
            {filter === 'all' 
              ? 'Es wurden noch keine Alarme erstellt.' 
              : `Keine Alarme für den Filter "${filter}" gefunden.`}
          </p>
          <p className="empty-state__hint">
            Erstelle Alarme in den Aktiendetails, um über wichtige Kursveränderungen benachrichtigt zu werden.
          </p>
        </div>
      ) : (
        <div className={styles.alertsList}>
          {sortedAlerts.map(alert => {
            const stock = stocks[alert.stock_id];
            const unit = stock ? getUnitForAlertType(alert.alert_type, stock) : '';
            
            return (
              <div 
                key={alert.id}
                className={`panel ${styles.alertCard}${!alert.is_active ? ` ${styles.alertCardInactive}` : ''}`}
              >
                <div className={styles.alertRow}>
                  {/* Stock Info */}
                  <div className={styles.alertContent}>
                    <div className={styles.stockHeader}>
                      <span className={styles.stockName}>
                        {stock?.name || 'Unknown Stock'}
                      </span>
                      <span className={styles.stockTicker}>
                        ({stock?.ticker_symbol || 'N/A'})
                      </span>
                    </div>
                    
                    {/* Alert Details */}
                    <div className={styles.alertDetails}>
                      <span className={styles.alertTypeBadge}>
                        {getAlertTypeLabel(alert.alert_type)}
                      </span>
                      
                      {alert.alert_type !== 'ma_cross' && (
                        <span className={styles.alertCondition}>
                          {getConditionLabel(alert.condition)} {formatNumber(alert.threshold_value, 2)}{unit && ` ${unit}`}
                        </span>
                      )}
                      
                      {alert.timeframe_days && (
                        <span className={styles.alertTimeframe}>
                          ({alert.timeframe_days} Tag{alert.timeframe_days > 1 ? 'e' : ''})
                        </span>
                      )}
                    </div>

                    {/* Trigger Info */}
                    {alert.last_triggered && (
                      <div className={styles.triggerInfo}>
                        🔔 Zuletzt ausgelöst: {new Date(alert.last_triggered).toLocaleString('de-DE')}
                        {alert.trigger_count > 1 && ` (${alert.trigger_count}x)`}
                      </div>
                    )}

                    {/* Notes */}
                    {alert.notes && (
                      <div className={styles.notesBox}>
                        💬 {alert.notes}
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className={styles.actionsGroup}>
                    <button
                      type="button"
                      onClick={() => handleToggleAlert(alert)}
                      className={`${styles.actionBtn} ${alert.is_active ? styles.actionPause : styles.actionStart}`}
                    >
                      {alert.is_active ? '⏸️ Pause' : '▶️ Start'}
                    </button>
                    
                    <button
                      type="button"
                      onClick={() => handleDeleteAlert(alert.id)}
                      className={`${styles.actionBtn} ${styles.actionDelete}`}
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <ConfirmDialogModal
        isOpen={Boolean(pendingDeleteAlertId)}
        title="Alarm löschen?"
        message="Möchten Sie diesen Alarm wirklich löschen?"
        note="Diese Aktion kann nicht rückgängig gemacht werden."
        confirmLabel="Löschen"
        confirmBusyLabel="Wird gelöscht..."
        isBusy={deletingAlert}
        onClose={() => setPendingDeleteAlertId(null)}
        onConfirm={confirmDeleteAlert}
      />
    </div>
  );
}

export default AlertsView;
