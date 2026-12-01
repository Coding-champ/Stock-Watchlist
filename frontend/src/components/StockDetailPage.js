import React, { useState, useEffect, useCallback, useRef } from 'react';
import CalculatedMetricsTab from './CalculatedMetricsTab';
import AnalystTab from './AnalystTab';
import '../styles/skeletons.css';
import SeasonalityTab from './SeasonalityTab';
import StockChart from './StockChart';
import FundamentalsTimeSeriesTab from './FundamentalsTimeSeriesTab';
import SectorComparisonTab from './SectorComparisonTab';
import AlertModal from './AlertModal';
import StockModal from './StockModal';
import { getUnitForAlertType, getAlertTypeLabel, getConditionLabel, formatNumber, formatPrice } from '../utils/currencyUtils';
import { useAlerts } from '../hooks/useAlerts';
import { useQueryClient } from '@tanstack/react-query';

import API_BASE from '../config';
import { useBenchmarkComparison, inferDefaultBenchmark, BENCHMARK_PERIODS } from '../hooks/useBenchmarkComparison';
import { LineChart, Line, CartesianGrid, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from 'recharts';

function formatFundamentalQuarter(fundamental) {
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

function StockDetailPage({ stock, onBack, watchlistId, onShowToast, onOpenInvestmentCheck }) {
  const [chartLatestVwap, setChartLatestVwap] = useState(null);
  const { alerts, loadAlerts, toggleAlert, deleteAlert } = useAlerts(stock.id);
  const queryClient = useQueryClient();
  const [extendedData, setExtendedData] = useState(null);
  const [latestFundamentals, setLatestFundamentals] = useState(null);
  const [irWebsite, setIrWebsite] = useState(null);
  const [calendarData, setCalendarData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('chart');
  const [alertModalConfig, setAlertModalConfig] = useState(null);
  const [showAlertPopover, setShowAlertPopover] = useState(false);
  const alertPopoverRef = useRef(null);
  const [benchmarkSymbol, setBenchmarkSymbol] = useState(() => inferDefaultBenchmark(stock.country));
  const [benchmarkPeriod, setBenchmarkPeriod] = useState('1y');
  const [showAddToWatchlistModal, setShowAddToWatchlistModal] = useState(false);
  const [bookmarkedTicker, setBookmarkedTicker] = useState(null);
  const fundamentalQuarter = formatFundamentalQuarter(latestFundamentals);
  const earningsGrowth = latestFundamentals?.earnings_growth ?? extendedData?.financial_ratios?.earnings_growth ?? extendedData?.earnings_growth;
  const revenueGrowth = latestFundamentals?.revenue_growth ?? extendedData?.financial_ratios?.revenue_growth ?? extendedData?.revenue_growth;
  const { data: benchmarkData, isLoading: benchmarkLoading, error: benchmarkError } = useBenchmarkComparison(
    stock.id,
    benchmarkSymbol,
    benchmarkPeriod,
    activeTab === 'market_context'
  );

  useEffect(() => {
    setBookmarkedTicker(null);
    setShowAddToWatchlistModal(false);
    setShowAlertPopover(false);
  }, [stock?.ticker_symbol]);

  useEffect(() => {
    if (!showAlertPopover) return undefined;

    const handleOutsideClick = (event) => {
      if (alertPopoverRef.current && !alertPopoverRef.current.contains(event.target)) {
        setShowAlertPopover(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === 'Escape') setShowAlertPopover(false);
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [showAlertPopover]);

  const isBookmarked = React.useMemo(() => {
    if (!bookmarkedTicker) return false;
    return String(bookmarkedTicker).toUpperCase() === String(stock.ticker_symbol).toUpperCase();
  }, [bookmarkedTicker, stock.ticker_symbol]);

  const handleOpenAddToWatchlist = () => {
    if (!watchlistId) {
      if (onShowToast) onShowToast('Keine Watchlist ausgewählt', 'warning');
      return;
    }
    setShowAddToWatchlistModal(true);
  };

  const loadExtendedData = useCallback(async () => {
    try {
      const detailedUrl = `${API_BASE}/stocks/${stock.id}/detailed`;
      const data = await queryClient.fetchQuery(['api', detailedUrl], async () => {
        const r = await fetch(detailedUrl);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      }, { staleTime: 300000 });

      setExtendedData(data.extended_data);
      const website = data.ir_website || data.extended_data?.website || data.extended_data?.info_full?.website || data.extended_data?.business_summary?.website || null;
      setIrWebsite(website);

      try {
        const fundamentalsUrl = `${API_BASE}/stocks/${stock.id}/fundamentals?periods=1`;
        const fJson = await queryClient.fetchQuery(['api', fundamentalsUrl], async () => {
          const rr = await fetch(fundamentalsUrl);
          if (!rr.ok) throw new Error(`HTTP ${rr.status}`);
          return rr.json();
        }, { staleTime: 300000 });
        if (fJson && Array.isArray(fJson.data) && fJson.data.length > 0) {
          setLatestFundamentals(fJson.data[0]);
        }
      } catch (e) {
        // non-fatal
      }

      // Fetch calendar/earnings data
      try {
        console.log('Fetching calendar data for stock ID:', stock.id);
        const calUrl = `${API_BASE}/stocks/${stock.id}/calendar`;
        console.log('Calendar URL:', calUrl);
        
        const calJson = await queryClient.fetchQuery(['api', calUrl], async () => {
          const resp = await fetch(calUrl);
          console.log('Calendar API response status:', resp.status);
          if (!resp.ok) throw new Error(`Request failed: ${resp.status}`);
          const json = await resp.json();
          console.log('Calendar API response data:', json);
          return json;
        }, { staleTime: 300000 });

        console.log('Calendar data received:', calJson);
        setCalendarData(calJson);
        console.log('Calendar data state set');
      } catch (e) {
        console.error('Could not load calendar data:', e);
      }

    } catch (error) {
      console.error('Error loading extended stock data:', error);
    } finally {
      setLoading(false);
    }
  }, [stock.id, queryClient]);

  const handleDeleteAlert = async (alertId) => {
    await deleteAlert(alertId);
  };

  const handleToggleAlert = async (alert) => {
    await toggleAlert(alert);
  };

  useEffect(() => {
    loadAlerts();
    loadExtendedData();
  }, [loadAlerts, loadExtendedData]);

  const changeInfo = React.useMemo(() => {
    const current = extendedData?.price_data?.current_price;
    const prev = extendedData?.price_data?.previous_close ?? extendedData?.price_data?.previousClose ?? extendedData?.price_data?.previous_close_price ?? null;
    if (typeof current === 'number' && typeof prev === 'number') {
      const absolute = current - prev;
      const relative = prev !== 0 ? (absolute / prev) * 100 : 0;
      return { absolute, relative };
    }
    return null;
  }, [extendedData]);

  const [fetchedChangeInfo, setFetchedChangeInfo] = useState(null);
  useEffect(() => {
    let mounted = true;
    const controller = new AbortController();

    const needsFetch = !changeInfo && stock && stock.id;
    if (!needsFetch) return undefined;

    (async () => {
      try {
        const resp = await fetch(`${API_BASE}/stock-data/${stock.id}?limit=2`, { signal: controller.signal });
        if (!resp.ok) return;
        const json = await resp.json();
        const raw = Array.isArray(json) ? json : [];
        const filtered = raw.filter((e) => e && e.current_price != null);
        const ordered = filtered.slice().sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
        if (ordered.length >= 2 && mounted) {
          const first = Number(ordered[ordered.length - 2].current_price);
          const last = Number(ordered[ordered.length - 1].current_price);
          if (!Number.isNaN(first) && !Number.isNaN(last)) {
            const absolute = last - first;
            const relative = first !== 0 ? (absolute / first) * 100 : 0;
            setFetchedChangeInfo({ absolute, relative });
          }
        }
      } catch (e) {
        // ignore
      }
    })();

    return () => {
      mounted = false;
      controller.abort();
    };
  }, [changeInfo, stock]);

  const formatLargeNumber = (value) => {
    if (value === null || value === undefined) return '-';
    const numVal = (typeof value === 'number') ? value : (Number(String(value).replace(/[,\s]/g, '')));
    if (typeof numVal === 'number' && !Number.isNaN(numVal)) {
      if (value >= 1e12) return (value / 1e12).toFixed(2) + 'T';
      if (value >= 1e9) return (value / 1e9).toFixed(2) + 'B';
      if (value >= 1e6) return (value / 1e6).toFixed(2) + 'M';
      if (value >= 1e3) return (value / 1e3).toFixed(2) + 'K';
      return numVal.toFixed(2);
    }
    return '-';
  };

  const formatPercentAsIs = (value) => formatNumber(value, 2, '%');
  const formatPercentFromDecimal = (value) => formatNumber(value * 100, 2, '%');
  const formatDate = (timestamp) => {
    if (!timestamp) return '-';
    try {
      if (typeof timestamp === 'number') return new Date(timestamp * 1000).toLocaleDateString('de-DE');
      return new Date(timestamp).toLocaleDateString('de-DE');
    } catch (e) {
      return '-';
    }
  };

  // Defensive fallback: some API responses may place risk metrics under different keys
  const riskMetrics = extendedData?.risk_metrics ?? extendedData?.riskMetrics ?? extendedData?.riskMetricsSummary ?? extendedData?.statistics?.risk_metrics ?? extendedData?.statistics ?? {};

  if (loading) {
    return (
      <section className="panel">
        <div className="panel__header">
          <div className="panel__title-group">
            <h2 className="panel__title">Lade Aktie…</h2>
          </div>
        </div>
        <div className="panel__body">
          <div className="loading">Lade erweiterte Daten…</div>
        </div>
      </section>
    );
  }

  return (
    <section className="panel panel--stock-detail">
      <div className="panel__header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', width: '100%' }}>
          <button className="btn btn--ghost" onClick={() => onBack && onBack()} aria-label="Zurück">‹</button>
          <div className="stock-header" style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <h2>{stock.name} ({stock.ticker_symbol})</h2>
                
                {
                (() => {
                  const info = changeInfo ?? fetchedChangeInfo;
                  const cls = info ? (info.absolute >= 0 ? 'positive' : 'negative') : '';
                  return (
                    <div className={`stock-change-badge ${cls}`} role="status" aria-live="polite">
                      <div className="stock-change-values">
                        {info ? (
                          <>{info.relative >= 0 ? '+' : ''}{info.relative.toFixed(2)}% ({info.absolute >= 0 ? '+' : ''}{formatPrice(info.absolute, stock, 2)})</>
                        ) : (
                          <span className="stock-change-placeholder">—</span>
                        )}
                      </div>
                    </div>
                  );
                })()
                }

                <button
                  type="button"
                  className="stock-bookmark-btn"
                  onClick={handleOpenAddToWatchlist}
                  aria-label="Zur Watchlist hinzufügen"
                  title="Zur Watchlist hinzufügen"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                    <path
                      d="M6 3h12a1 1 0 0 1 1 1v18l-7-5-7 5V4a1 1 0 0 1 1-1z"
                      fill={isBookmarked ? 'currentColor' : 'none'}
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
                <div className="stock-alert-control" ref={alertPopoverRef}>
                  <button
                    type="button"
                    className={`stock-alert-btn${alerts.length > 0 ? ' has-alerts' : ''}`}
                    onClick={() => setShowAlertPopover((visible) => !visible)}
                    aria-label={`Alarme für ${stock.ticker_symbol} anzeigen`}
                    aria-expanded={showAlertPopover}
                    title="Alarme anzeigen"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                      <path
                        d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    {alerts.length > 0 && <span className="stock-alert-count">{alerts.length}</span>}
                  </button>
                  {showAlertPopover && (
                    <div className="stock-alert-popover" role="dialog" aria-label="Alarme">
                      <div className="stock-alert-popover__header">
                        <strong>Alarme</strong>
                        <button
                          type="button"
                          className="stock-alert-popover__add"
                          onClick={() => {
                            setAlertModalConfig({ mode: 'create', alert: null });
                            setShowAlertPopover(false);
                          }}
                        >
                          + Alarm hinzufügen
                        </button>
                      </div>
                      {alerts.length > 0 ? (
                        <div className="stock-alert-popover__list">
                          {alerts.map((alert) => {
                            const unit = getUnitForAlertType(alert.alert_type, stock);
                            return (
                              <div
                                key={alert.id}
                                className={`stock-alert-popover__item ${alert.is_active ? 'active' : 'inactive'}`}
                              >
                                <div className="stock-alert-popover__item-main">
                                  <span className="alert-type-badge">{getAlertTypeLabel(alert.alert_type)}</span>
                                  <span className="stock-alert-popover__condition">
                                    {getConditionLabel(alert.condition)}
                                    {alert.alert_type !== 'ma_cross' && (
                                      <> {formatNumber(alert.threshold_value, 2)}{unit && ` ${unit}`}</>
                                    )}
                                  </span>
                                </div>
                                <div className="stock-alert-popover__actions">
                                  <button
                                    type="button"
                                    onClick={() => handleToggleAlert(alert)}
                                    title={alert.is_active ? 'Alarm deaktivieren' : 'Alarm aktivieren'}
                                  >
                                    {alert.is_active ? '⏸' : '▶'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setAlertModalConfig({ mode: 'edit', alert });
                                      setShowAlertPopover(false);
                                    }}
                                    title="Alarm bearbeiten"
                                  >
                                    ✎
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteAlert(alert.id)}
                                    title="Alarm löschen"
                                  >
                                    ×
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="stock-alert-popover__empty">Keine Alarme gesetzt</p>
                      )}
                    </div>
                  )}
                </div>
                <button
                type="button"
                className="btn btn--ghost"
                onClick={() => onOpenInvestmentCheck?.(stock.ticker_symbol)}
                title="Investitions-Check öffnen"
                >
                Investitions-Check
                </button>
              </div>
              
              {/* Earnings Date Badge */}
              {calendarData && (calendarData.next_earnings_date || calendarData.earnings_date) && (
                <div style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '8px 14px',
                  background: 'linear-gradient(135deg, rgba(var(--brand-primary-rgb), 0.1) 0%, rgba(var(--brand-primary-dark-rgb), 0.06) 100%)',
                  borderRadius: '8px',
                  border: '1px solid rgba(var(--brand-primary-rgb), 0.25)',
                  boxShadow: '0 2px 6px rgba(var(--brand-primary-rgb), 0.08)',
                  fontSize: '0.85rem',
                  whiteSpace: 'nowrap'
                }}>
                 
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
                    <span style={{
                      fontSize: '0.7rem',
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                      color: 'var(--text-muted)',
                      fontWeight: '600'
                    }}>
                      Earnings
                    </span>
                    <span style={{ 
                      color: 'var(--brand-primary-dark)',
                      fontWeight: '700',
                      fontSize: '0.85rem'
                    }}>
                      {(() => {
                        const timestamp = calendarData.next_earnings_date || calendarData.earnings_date;
                        let date;
                        if (typeof timestamp === 'number') {
                          date = new Date(timestamp * 1000);
                        } else if (typeof timestamp === 'string') {
                          date = new Date(timestamp);
                        } else {
                          return 'N/A';
                        }
                        
                        if (isNaN(date.getTime())) {
                          return 'N/A';
                        }
                        
                        return date.toLocaleDateString('de-DE', { 
                          day: '2-digit',
                          month: 'short'
                        });
                      })()}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="panel__body">
        <div className="stock-detail-content">
          
          {/* Tab Navigation and content (same as modal tabs) */}
          <div className="tab-navigation">
            <button 
              className={`tab-button ${activeTab === 'chart' ? 'active' : ''}`}
              onClick={() => setActiveTab('chart')}
            >
              Chart
            </button>
            <button 
              className={`tab-button ${activeTab === 'fundamentals' ? 'active' : ''}`}
              onClick={() => setActiveTab('fundamentals')}
            >
              Fundamentaldaten
            </button>
            <button
              className={`tab-button ${activeTab === 'fundamentals_ts' ? 'active' : ''}`}
              onClick={() => setActiveTab('fundamentals_ts')}
            >
              Fundamentaldaten (Zeitreihe)
            </button>
            <button
              className={`tab-button ${activeTab === 'sector_comparison' ? 'active' : ''}`}
              onClick={() => setActiveTab('sector_comparison')}
            >
              PeerGroup
            </button>
            <button 
              className={`tab-button ${activeTab === 'analysis' ? 'active' : ''}`}
              onClick={() => setActiveTab('analysis')}
            >
              Bewertung
            </button>
            <button
              key="Saisonalität"
              className={`tab-button${activeTab === 'saisonalität' ? ' active' : ''}`}
              onClick={() => setActiveTab('saisonalität')}
            >
              Saisonalität
            </button>
            <button
              key="Analysten"
              className={`tab-button${activeTab === 'analysten' ? ' active' : ''}`}
              onClick={() => setActiveTab('analysten')}
            >
              Analysten
            </button>
            <button 
              className={`tab-button ${activeTab === 'company' ? 'active' : ''}`}
              onClick={() => setActiveTab('company')}
            >
              Unternehmensinfo
            </button>
            <button
              className={`tab-button ${activeTab === 'market_context' ? 'active' : ''}`}
              onClick={() => setActiveTab('market_context')}
            >
              Market Context
            </button>
          </div>

          <div className="tab-content">
            {activeTab === 'chart' && (
              <div className="tab-panel">
                <StockChart stock={stock} isEmbedded={false} onLatestVwap={setChartLatestVwap} />
              </div>
            )}

            {activeTab === 'market_context' && (
              <div className="tab-panel">
                <div style={{ display:'flex', flexWrap:'wrap', gap:'12px', marginBottom:'16px' }}>
                  <div>
                    <label style={{ fontSize:'0.75rem', fontWeight:600, textTransform:'uppercase', letterSpacing:'0.05em' }}>Benchmark</label><br />
                    <input
                      value={benchmarkSymbol}
                      onChange={e => setBenchmarkSymbol(e.target.value.trim())}
                      style={{ padding:'6px 10px', border:'1px solid var(--border-color)', borderRadius:6 }}
                      placeholder="^GSPC"
                    />
                  </div>
                  <div>
                    <label style={{ fontSize:'0.75rem', fontWeight:600, textTransform:'uppercase', letterSpacing:'0.05em' }}>Zeitraum</label><br />
                    <select
                      value={benchmarkPeriod}
                      onChange={e => setBenchmarkPeriod(e.target.value)}
                      style={{ padding:'6px 10px', border:'1px solid var(--border-color)', borderRadius:6 }}
                    >
                      {BENCHMARK_PERIODS.map(p => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </div>
                </div>

                {benchmarkLoading && <div>Lade Benchmark Daten…</div>}
                {benchmarkError && <div style={{ color:'var(--danger-color)' }}>Fehler: {String(benchmarkError.message || benchmarkError)}</div>}

                {benchmarkData && !benchmarkLoading && !benchmarkError && (
                  <>
                    <div className="data-section">
                      <h3>Relative Performance</h3>
                      <div style={{ width:'100%', height:300 }}>
                        <ResponsiveContainer>
                          <LineChart data={benchmarkData.relative_performance_series} margin={{ top:10, right:20, left:0, bottom:0 }}>
                            <CartesianGrid stroke="#eee" strokeDasharray="3 3" />
                            <XAxis dataKey="date" tick={{ fontSize:12 }} minTickGap={24} />
                            <YAxis tick={{ fontSize:12 }} domain={['auto','auto']} />
                            <Tooltip formatter={(val, name) => [val, name]} />
                            <Legend />
                            <Line type="monotone" dataKey="stock" stroke="#2563eb" dot={false} name={stock.ticker_symbol} />
                            <Line type="monotone" dataKey="benchmark" stroke="#9333ea" dot={false} name={benchmarkSymbol} />
                            <Line type="monotone" dataKey="relative" stroke="#16a34a" dot={false} name="Outperformance" />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="data-section">
                      <h3>Benchmark Kennzahlen</h3>
                      <div className="detail-grid">
                        <div className="detail-item">
                          <strong>Beta</strong>
                          {benchmarkData.beta != null ? benchmarkData.beta.toFixed(2) : '—'}
                        </div>
                        <div className="detail-item">
                          <strong>Beta Klassifizierung</strong>
                          {benchmarkData.beta_class || '—'}
                        </div>
                        <div className="detail-item">
                          <strong>Korrelation</strong>
                          {benchmarkData.correlation != null ? benchmarkData.correlation.toFixed(2) : '—'}
                        </div>
                        <div className="detail-item">
                          <strong>Korrelation Stärke</strong>
                          {benchmarkData.correlation_class || '—'}
                        </div>
                        <div className="detail-item">
                          <strong>Outperformance</strong>
                          {benchmarkData.outperformance != null ? `${benchmarkData.outperformance >= 0 ? '+' : ''}${benchmarkData.outperformance.toFixed(2)}` : '—'}
                        </div>
                        <div className="detail-item">
                          <strong>Max Drawdown Aktie</strong>
                          {benchmarkData.drawdown_comparison?.stock_max_drawdown != null ? `${(benchmarkData.drawdown_comparison.stock_max_drawdown * 100).toFixed(2)}%` : '—'}
                        </div>
                        <div className="detail-item">
                          <strong>Max Drawdown Benchmark</strong>
                          {benchmarkData.drawdown_comparison?.benchmark_max_drawdown != null ? `${(benchmarkData.drawdown_comparison.benchmark_max_drawdown * 100).toFixed(2)}%` : '—'}
                        </div>
                        <div className="detail-item">
                          <strong>Datenpunkte</strong>
                          {benchmarkData.data_points}
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {activeTab === 'fundamentals' && (
              <div className="tab-panel">
                {/* Price Data Section */}
                <div className="data-section">
                  <h3>📈 Preisdaten</h3>
                  <div className="detail-grid">
                    <div className="detail-item">
                      <strong>Aktueller Kurs</strong>
                      {formatPrice(extendedData?.price_data?.current_price, stock)}
                    </div>
                    <div className="detail-item">
                      <strong>Tageshoch</strong>
                      {formatPrice(extendedData?.price_data?.day_high, stock)}
                    </div>
                    <div className="detail-item">
                      <strong>Tagestief</strong>
                      {formatPrice(extendedData?.price_data?.day_low, stock)}
                    </div>
                    <div className="detail-item">
                      <strong>52-Wochen Hoch</strong>
                      {formatPrice(extendedData?.price_data?.fifty_two_week_high, stock)}
                    </div>
                    <div className="detail-item">
                      <strong>52-Wochen Tief</strong>
                      {formatPrice(extendedData?.price_data?.fifty_two_week_low, stock)}
                    </div>
                    <div className="detail-item">
                      <strong>All-Time High</strong>
                      {formatPrice(extendedData?.price_data?.all_time_high, stock)}
                    </div>
                    <div className="detail-item">
                      <strong>All-Time Low</strong>
                      {formatPrice(extendedData?.price_data?.all_time_low, stock)}
                    </div>
                    <div className="detail-item">
                      <strong>50-Tage SMA</strong>
                      {formatPrice(extendedData?.price_data?.fifty_day_average, stock)}
                    </div>
                    <div className="detail-item">
                      <strong>200-Tage SMA</strong>
                      {formatPrice(extendedData?.price_data?.two_hundred_day_average, stock)}
                    </div>
                  </div>
                </div>

                {/* Financial Ratios Section */}
                <div className="data-section">
                  <h3>Finanzielle Kennzahlen</h3>
                  <div className="detail-grid">
                    <div className="detail-item">
                      <strong>Marktkapitalisierung</strong>
                      {formatLargeNumber(extendedData?.financial_ratios?.market_cap)}
                    </div>
                    <div className="detail-item">
                      <strong>Enterprise Value</strong>
                      {formatLargeNumber(extendedData?.enterprise_value ?? extendedData?.financial_ratios?.enterprise_value)}
                    </div>
                    <div className="detail-item">
                      <strong>PEG-Ratio</strong>
                      {formatNumber(extendedData?.financial_ratios?.peg_ratio)}
                    </div>
                    <div className="detail-item">
                      <strong>Kurs-Gewinn (P/E)</strong>
                      {formatNumber(extendedData?.financial_ratios?.pe_ratio)}
                    </div>
                    <div className="detail-item">
                      <strong>Kurs-Buchwert (P/B)</strong>
                      {formatNumber(extendedData?.financial_ratios?.price_to_book)}
                    </div>
                    <div className="detail-item">
                      <strong>Kurs-Umsatz (P/S)</strong>
                      {formatNumber(extendedData?.financial_ratios?.price_to_sales)}
                    </div>
                    <div className="detail-item">
                      <strong>EPS (TTM)</strong>
                      {formatNumber(latestFundamentals?.eps_basic ?? extendedData?.financial_ratios?.eps)}
                    </div>
                    <div className="detail-item">
                      <strong>Buchwert je Aktie</strong>
                      {formatNumber(latestFundamentals?.book_value ?? extendedData?.book_value)}
                    </div>
                    <div className="detail-item">
                      <strong>Gewinnwachstum</strong>
                      {formatPercentFromDecimal(earningsGrowth)}
                      {earningsGrowth != null && fundamentalQuarter && ` (${fundamentalQuarter})`}
                    </div>
                    <div className="detail-item">
                      <strong>Umsatzwachstum</strong>
                      {formatPercentFromDecimal(revenueGrowth)}
                      {revenueGrowth != null && fundamentalQuarter && ` (${fundamentalQuarter})`}
                    </div>
                  </div>
                </div>

                {/* Income Statement (GuV) */}
                <div className="data-section">
                  <h3>📈 GuV (Ergebnisrechnung)</h3>
                  <div className="detail-grid">
                    <div className="detail-item">
                      <strong>Umsatz</strong>
                      {formatLargeNumber(latestFundamentals?.revenue ?? extendedData?.financial_ratios?.total_revenue ?? extendedData?.total_revenue)}
                    </div>
                    <div className="detail-item">
                      <strong>Bruttogewinn</strong>
                      {formatLargeNumber(latestFundamentals?.gross_profit ?? extendedData?.gross_profits ?? extendedData?.financial_ratios?.gross_profit)}
                    </div>
                    <div className="detail-item">
                      <strong>EBITDA</strong>
                      {formatLargeNumber(latestFundamentals?.ebitda ?? extendedData?.ebitda)}
                    </div>
                    <div className="detail-item">
                      <strong>Nettogewinn</strong>
                      {formatLargeNumber(latestFundamentals?.earnings ?? extendedData?.net_income_to_common)}
                    </div>
                  </div>
                </div>

                {/* Balance Sheet (Bilanz) */}
                <div className="data-section">
                  <h3>🏦 Bilanz</h3>
                  <div className="detail-grid">
                    <div className="detail-item">
                      <strong>Gesamtkapital</strong>
                      {formatLargeNumber(latestFundamentals?.total_assets ?? extendedData?.balance_sheet?.total_assets ?? extendedData?.total_assets)}
                    </div>
                    <div className="detail-item">
                      <strong>Eigenkapital</strong>
                      {formatLargeNumber(latestFundamentals?.shareholders_equity ?? extendedData?.balance_sheet?.shareholders_equity ?? extendedData?.shareholders_equity)}
                    </div>
                    <div className="detail-item">
                      <strong>Gesamtverschuldung</strong>
                      {formatLargeNumber(latestFundamentals?.total_liabilities ?? latestFundamentals?.total_debt ?? extendedData?.cashflow_data?.total_debt)}
                    </div>
                    <div className="detail-item">
                      <strong>Liquide Mittel</strong>
                      {formatLargeNumber(latestFundamentals?.total_cash ?? extendedData?.cashflow_data?.total_cash)}
                    </div>
                    <div className="detail-item">
                      <strong>Gesamtkapitalrendite (ROA)</strong>
                      {formatPercentFromDecimal(extendedData?.financial_ratios?.return_on_assets)}
                    </div>
                    <div className="detail-item">
                      <strong>Eigenkapitalrendite (ROE)</strong>
                      {formatPercentFromDecimal(extendedData?.financial_ratios?.return_on_equity)}
                    </div>
                    <div className="detail-item">
                      <strong>Verschuldungsgrad</strong>
                      {formatNumber(latestFundamentals?.debt_to_equity ?? extendedData?.cashflow_data?.debt_to_equity)}
                    </div>   
                  </div>
                </div>

                {/* Cashflow Section */}
                <div className="data-section">
                  <h3>💰 Cashflow</h3>
                  <div className="detail-grid">
                    <div className="detail-item">
                      <strong>Operativer Cashflow</strong>
                      {formatLargeNumber(latestFundamentals?.operating_cashflow ?? extendedData?.cashflow_data?.operating_cashflow)}
                    </div>
                    <div className="detail-item">
                      <strong>Freier Cashflow</strong>
                      {formatLargeNumber(latestFundamentals?.free_cashflow ?? extendedData?.cashflow_data?.free_cashflow)}
                    </div>
                  </div>
                </div>

                {/* Margins */}
                <div className="data-section">
                  <h3> Margen (Rentabilität)</h3>
                  <div className="detail-grid">
                    <div className="detail-item">
                      <strong>Gewinnmarge</strong>
                      {formatPercentFromDecimal(extendedData?.financial_ratios?.profit_margins)}
                    </div>
                    <div className="detail-item">
                      <strong>Operative Marge</strong>
                      {formatPercentFromDecimal(extendedData?.financial_ratios?.operating_margins)}
                    </div>
                    <div className="detail-item">
                      <strong>Bruttomarge</strong>
                      {formatPercentFromDecimal(extendedData?.financial_ratios?.gross_margins ?? extendedData?.financial_ratios?.gross_margin)}
                    </div>
                    <div className="detail-item">
                      <strong>EBITDA-Marge</strong>
                      {formatPercentFromDecimal(extendedData?.financial_ratios?.ebitda_margins)}
                    </div>
                  </div>
                </div>

                {/* Dividend Section */}
                {(extendedData?.dividend_info?.dividend_rate || extendedData?.dividend_info?.dividend_yield) && (
                  <div className="data-section">
                    <h3>💎 Dividenden</h3>
                    <div className="detail-grid">
                      <div className="detail-item">
                        <strong>Dividende (jährlich)</strong>
                        {formatPrice(extendedData?.dividend_info?.dividend_rate, stock)}
                      </div>
                      <div className="detail-item">
                        <strong>Letzte Dividende</strong>
                        {formatPrice(extendedData?.dividend_info?.last_dividend_value ?? latestFundamentals?.last_dividend_value, stock)}
                      </div>
                      <div className="detail-item">
                        <strong>Letztes Dividenden-Datum</strong>
                        {formatDate(extendedData?.dividend_info?.last_dividend_date ?? latestFundamentals?.last_dividend_date)}
                      </div>
                      <div className="detail-item">
                        <strong>Dividendenrendite</strong>
                        {formatPercentAsIs(extendedData?.dividend_info?.dividend_yield)}
                      </div>
                      <div className="detail-item">
                        <strong>Ausschüttungsquote</strong>
                        {formatPercentFromDecimal(extendedData?.dividend_info?.payout_ratio)}
                      </div>
                      <div className="detail-item">
                        <strong>5-Jahres Ø Rendite</strong>
                        {formatPercentAsIs(extendedData?.dividend_info?.five_year_avg_dividend_yield)}
                      </div>
                      <div className="detail-item">
                        <strong>Ex-Dividenden-Datum</strong>
                        {formatDate(extendedData?.dividend_info?.ex_dividend_date)}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'fundamentals_ts' && (
              <div className="tab-panel">
                <FundamentalsTimeSeriesTab stockId={stock.id} />
              </div>
            )}

            {activeTab === 'sector_comparison' && (
              <div className="tab-panel">
                <SectorComparisonTab stockId={stock.id} />
              </div>
            )}

            {activeTab === 'analysis' && (
              <div className="tab-panel">
                <div className="data-section">
                  <h3>Handelsvolumen</h3>
                  <div className="detail-grid">
                    <div className="detail-item">
                      <strong>Tagesvolumen</strong>
                      {formatLargeNumber(extendedData?.volume_data?.volume)}
                    </div>
                    <div className="detail-item">
                      <strong>Durchschnittsvolumen</strong>
                      {formatLargeNumber(extendedData?.volume_data?.average_volume)}
                    </div>
                    <div className="detail-item">
                      <strong>10-Tage Durchschnitt</strong>
                      {formatLargeNumber(extendedData?.volume_data?.average_volume_10days)}
                    </div>
                  </div>
                </div>

                <div className="data-section">
                  <h3>⚠️ Volatilität & Risiko</h3>
                  <div className="detail-grid">
                    <div className="detail-item">
                      <strong>Beta</strong>
                      {formatNumber(riskMetrics?.beta)}
                    </div>
                    <div className="detail-item">
                      <strong>30-Tage Volatilität</strong>
                      {formatPercentFromDecimal(riskMetrics?.volatility_30d)}
                    </div>
                    <div className="detail-item">
                      <strong>Aktien im Umlauf</strong>
                      {formatLargeNumber(riskMetrics?.shares_outstanding)}
                    </div>
                    <div className="detail-item">
                      <strong>Free Float</strong>
                      {formatLargeNumber(riskMetrics?.float_shares)}
                    </div>
                    <div className="detail-item">
                      <strong>Insider-Anteil</strong>
                      {formatPercentFromDecimal(riskMetrics?.held_percent_insiders)}
                    </div>
                    <div className="detail-item">
                      <strong>Institutionsanteil</strong>
                      {formatPercentFromDecimal(riskMetrics?.held_percent_institutions)}
                    </div>
                    <div className="detail-item" title="Anzahl der leerverkauften Aktien (ungefähr)">
                      <strong>Short Interest</strong>
                      {formatLargeNumber(riskMetrics?.short_interest)}
                    </div>
                    <div className="detail-item" title="Short Ratio: durchschnittliche Anzahl Tage, um Short-Positionen bei aktuellem Volumen zu decken">
                      <strong>Short Ratio</strong>
                      {(() => {
                        const sr = riskMetrics?.short_ratio;
                        if (sr === null || sr === undefined) return '-';
                        const num = Number(sr);
                        if (Number.isNaN(num)) return '-';
                        const isHigh = num > 5;
                        return (
                          <span style={isHigh ? { color: '#c62828', fontWeight: 600 } : {}}>
                            {formatNumber(num, 2)}{isHigh ? ' ⚠️' : ''}
                          </span>
                        );
                      })()}
                    </div>
                    <div className="detail-item" title="Prozentualer Anteil der leerverkauften Aktien (als Prozent)">
                      <strong>Short %</strong>
                      {(() => {
                        const sp = riskMetrics?.short_percent;
                        if (sp === null || sp === undefined) return '-';
                        const num = Number(sp);
                        if (Number.isNaN(num)) return '-';
                        const decimal = Math.abs(num) > 1 ? num / 100.0 : num;
                        return formatPercentFromDecimal(decimal);
                      })()}
                    </div>
                  </div>
                </div>

                <CalculatedMetricsTab stockId={stock.id} isActive={activeTab === 'analysis'} prefetch={true} chartLatestVwap={chartLatestVwap} />
              </div>
            )}

            {activeTab === 'saisonalität' && (
              <div className="tab-panel">
                <SeasonalityTab stockId={stock.id} />
              </div>
            )}

            {activeTab === 'analysten' && (
              <div className="tab-panel">
                <AnalystTab stockId={stock.id} />
              </div>
            )}

            {activeTab === 'company' && (
              <div className="tab-panel">
                {extendedData?.business_summary && (
                  <div className="data-section">
                    <h3>📄 Unternehmensbeschreibung</h3>
                    <div className="business-summary">
                      <p>{extendedData.business_summary}</p>
                    </div>
                  </div>
                )}

                <div className="data-section">
                  <h3>🏢 Unternehmensdaten</h3>
                  <div className="detail-grid">
                    <div className="detail-item">
                      <strong>Ticker-Symbol</strong>
                      {stock.ticker_symbol}
                    </div>
                    <div className="detail-item">
                      <strong>ISIN</strong>
                      {stock.isin || '-'}
                    </div>
                    <div className="detail-item">
                      <strong>Name</strong>
                      {stock.name}
                    </div>
                    <div className="detail-item">
                      <strong>Land</strong>
                      {stock.country || '-'}
                    </div>
                    <div className="detail-item">
                      <strong>Sektor</strong>
                      {stock.sector || '-'}
                    </div>
                    <div className="detail-item">
                      <strong>Branche</strong>
                      {stock.industry || '-'}
                    </div>
                    <div className="detail-item">
                      <strong>Investor Relations</strong>
                      {<a href={irWebsite} target="_blank" rel="noreferrer">{irWebsite}</a> || '-'}
                    </div>
                  </div>
                </div>

                {/* Fiscal Year Data */}
                {extendedData?.fiscal_year_data && (
                  <div className="data-section">
                    <h3>📅 Geschäftsjahr (Fiscal Year)</h3>
                    <div className="detail-grid">
                      {extendedData.fiscal_year_data.last_fiscal_year_end && (
                        <div className="detail-item">
                          <strong>Letztes Geschäftsjahresende</strong>
                          {formatDate(extendedData.fiscal_year_data.last_fiscal_year_end)}
                        </div>
                      )}
                      {extendedData.fiscal_year_data.next_fiscal_year_end && (
                        <div className="detail-item">
                          <strong>Nächstes Geschäftsjahresende</strong>
                          {formatDate(extendedData.fiscal_year_data.next_fiscal_year_end)}
                        </div>
                      )}
                      {extendedData.fiscal_year_data.most_recent_quarter && (
                        <div className="detail-item">
                          <strong>Letztes Quartalsende</strong>
                          {formatDate(extendedData.fiscal_year_data.most_recent_quarter)}
                        </div>
                      )}
                      {extendedData.fiscal_year_data.eps_current_year && (
                        <div className="detail-item">
                          <strong>EPS (laufendes Geschäftsjahr)</strong>
                          {formatNumber(extendedData.fiscal_year_data.eps_current_year, 2)}
                        </div>
                      )}
                      {extendedData.fiscal_year_data.forward_eps && (
                        <div className="detail-item">
                          <strong>Forward EPS</strong>
                          {formatNumber(extendedData.fiscal_year_data.forward_eps, 2)}
                        </div>
                      )}
                      {extendedData.fiscal_year_data.trailing_eps && (
                        <div className="detail-item">
                          <strong>Trailing EPS</strong>
                          {formatNumber(extendedData.fiscal_year_data.trailing_eps, 2)}
                        </div>
                      )}
                      {extendedData.fiscal_year_data.price_eps_current_year && (
                        <div className="detail-item">
                          <strong>P/E (laufendes Geschäftsjahr)</strong>
                          {formatNumber(extendedData.fiscal_year_data.price_eps_current_year, 2)}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {showAddToWatchlistModal && (
            <StockModal
              watchlistId={watchlistId}
              initialTicker={stock.ticker_symbol}
              onShowToast={onShowToast}
              onClose={() => setShowAddToWatchlistModal(false)}
              onStockAdded={() => {
                setBookmarkedTicker(stock.ticker_symbol);
                setShowAddToWatchlistModal(false);
              }}
            />
          )}

          {alertModalConfig && (
            <AlertModal
              stock={stock}
              existingAlert={alertModalConfig.alert}
              onClose={() => setAlertModalConfig(null)}
              onAlertSaved={async () => {
                await loadAlerts();
                setAlertModalConfig(null);
              }}
            />
          )}
        </div>
      </div>
    </section>
  );
}

export default StockDetailPage;
