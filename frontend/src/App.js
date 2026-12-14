import React, { Suspense, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import './App.css';
import appStyles from './App.module.css';
import AppSidebar from './components/AppSidebar';
import SidebarLayout from './components/SidebarLayout';
import AppHeader from './components/AppHeader';
import TopNavigation from './components/TopNavigation';
import StocksSection from './components/StocksSection';
import { useAlerts } from './hooks/useAlerts';
import { apiJson } from './hooks/useApiQuery';
import { queryKeys } from './utils/queryKeys';
import { useUI } from './context/UIContext';
import ErrorBoundary from './components/ErrorBoundary';
import WatchlistExpiryNotifications from './components/WatchlistExpiryNotifications';

const ScreenerView = React.lazy(() => import('./components/screener/ScreenerView'));
const EarningsView = React.lazy(() => import('./components/earnings/EarningsView'));
const AlertsView = React.lazy(() => import('./components/alerts/AlertsView'));
const StockDetailPage = React.lazy(() => import('./components/StockDetailPage'));
const IndexOverview = React.lazy(() => import('./components/IndexOverview'));
const IndexDetailPage = React.lazy(() => import('./components/IndexDetailPage'));
const CorrelationHeatmap = React.lazy(() => import('./components/CorrelationHeatmap'));
const PortfolioView = React.lazy(() => import('./components/portfolio/PortfolioView'));
const InvestmentCheckView = React.lazy(() => import('./components/investment-check/InvestmentCheckView'));
const AdminView = React.lazy(() => import('./components/AdminView'));
const PerformanceGallery = React.lazy(() => import('./components/PerformanceGallery'));

function RouteFallback() {
  return (
    <div className="loading loading--inline" role="status" aria-live="polite">
      Lade Bereich…
    </div>
  );
}

function LazyRoute({ resetKey, children }) {
  return (
    <ErrorBoundary resetKey={resetKey}>
      <Suspense fallback={<RouteFallback />}>{children}</Suspense>
    </ErrorBoundary>
  );
}

const DEFAULT_SETTINGS = { display_mode: 'compact', default_page: 'overview', theme: 'default' };
const VALID_DEFAULT_VIEWS = new Set([
  'overview',
  'portfolio',
  'watchlist',
  'screener',
  'indices',
  'earnings',
  'alerts',
  'investment-check',
]);

function routeForView(view) {
  if (!view || !VALID_DEFAULT_VIEWS.has(view)) return '/overview';
  return `/${view}`;
}

function WatchlistRouteView({
  watchlists,
  currentWatchlist,
  onSelectWatchlistById,
  onShowToast,
  onOpenStock,
}) {
  const { watchlistId } = useParams();

  useEffect(() => {
    if (!watchlistId || !Array.isArray(watchlists) || watchlists.length === 0) return;
    const found = watchlists.find((wl) => String(wl.id) === String(watchlistId));
    if (found && String(currentWatchlist?.id) !== String(found.id)) {
      onSelectWatchlistById(found);
    }
  }, [watchlistId, watchlists, currentWatchlist?.id, onSelectWatchlistById]);

  const activeWatchlist = useMemo(() => {
    if (watchlistId && Array.isArray(watchlists)) {
      return watchlists.find((wl) => String(wl.id) === String(watchlistId)) || currentWatchlist;
    }
    return currentWatchlist;
  }, [watchlistId, watchlists, currentWatchlist]);

  if (!activeWatchlist) {
    return (
      <div className="empty-state empty-state--hero">
        <h2>Wähle eine Watchlist aus</h2>
        <p>
          Markiere eine Watchlist auf der linken Seite, um Kursverläufe, Kennzahlen und Performance-Insights zu sehen.
        </p>
        <p className="empty-state__hint">
          Du kannst jederzeit neue Watchlists anlegen oder bestehende anpassen.
        </p>
      </div>
    );
  }

  return (
    <StocksSection
      watchlist={activeWatchlist}
      watchlists={watchlists}
      onShowToast={onShowToast}
      onOpenStock={onOpenStock}
    />
  );
}

function StockDetailRouteView({ currentWatchlistId, onShowToast, onOpenInvestmentCheck, onBack }) {
  const { stockId } = useParams();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') || 'chart';

  const handleTabChange = useCallback(
    (tabId) => {
      setSearchParams({ tab: tabId }, { replace: true });
    },
    [setSearchParams]
  );

  return (
    <StockDetailPage
      stock={location.state?.stock || null}
      stockId={stockId}
      initialTab={initialTab}
      onTabChange={handleTabChange}
      watchlistId={currentWatchlistId}
      onShowToast={onShowToast}
      onOpenInvestmentCheck={onOpenInvestmentCheck}
      onBack={onBack}
    />
  );
}

function IndexDetailRouteView({ onBack, onOpenStock }) {
  const { indexSymbol } = useParams();
  const location = useLocation();
  const decodedSymbol = indexSymbol ? decodeURIComponent(indexSymbol) : null;

  return (
    <main className="layout__content">
      <IndexDetailPage
        index={location.state?.index || null}
        indexSymbol={decodedSymbol}
        onBack={onBack}
        onOpenStock={onOpenStock}
      />
    </main>
  );
}

function InvestmentCheckRouteView({ showToast, onOpenPortfolio }) {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const initialIdentifier = searchParams.get('ticker') || location.state?.ticker || '';

  return (
    <InvestmentCheckView
      showToast={showToast}
      initialIdentifier={initialIdentifier}
      onOpenPortfolio={onOpenPortfolio}
    />
  );
}

function App() {
  const ui = useUI();
  const showToast = ui.showToast;
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const [currentWatchlist, setCurrentWatchlist] = useState(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);
  const [isGalleryOpen, setIsGalleryOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [galleryPeriod, setGalleryPeriod] = useState('1y');
  const settingsRef = useRef(null);

  const watchlistsQuery = useQuery({
    queryKey: queryKeys.watchlists.all(),
    queryFn: ({ signal }) => apiJson('/watchlists/', { signal }),

    staleTime: 60 * 1000,
  });

  const settingsQuery = useQuery({
    queryKey: queryKeys.settings.app(),
    queryFn: ({ signal }) => apiJson('/settings', { signal }),
    staleTime: 5 * 60 * 1000,
  });

  const themesQuery = useQuery({
    queryKey: queryKeys.settings.themes(),
    queryFn: ({ signal }) => apiJson('/settings/themes', { signal }),
    staleTime: 10 * 60 * 1000,
  });

  useEffect(() => {
    if (watchlistsQuery.error) {
      console.error('Error loading watchlists:', watchlistsQuery.error);
      showToast('Laden fehlgeschlagen · Watchlists konnten nicht geladen werden', 'error');
    }
  }, [watchlistsQuery.error, showToast]);

  useEffect(() => {
    if (settingsQuery.error) {
      console.error('Error loading application settings:', settingsQuery.error);
    }
  }, [settingsQuery.error]);

  useEffect(() => {
    if (themesQuery.error) {
      console.error('Error loading themes:', themesQuery.error);
    }
  }, [themesQuery.error]);

  const watchlists = useMemo(
    () => (Array.isArray(watchlistsQuery.data) ? watchlistsQuery.data : []),
    [watchlistsQuery.data]
  );

  const settings = useMemo(
    () => settingsQuery.data || DEFAULT_SETTINGS,
    [settingsQuery.data]
  );

  const themes = useMemo(() => {
    const payload = themesQuery.data;
    if (!payload) return [];
    if (Array.isArray(payload)) return payload;
    return Object.entries(payload?.themes || {}).map(([id, theme]) => ({
      id,
      name: theme?.name || id,
      variables: theme?.variables || theme?.colors || {},
    }));
  }, [themesQuery.data]);

  const saveSettingsMutation = useMutation({
    mutationFn: (patch) => apiJson('/settings', { method: 'PUT', body: patch }),

    onSuccess: (saved, patch) => {
      queryClient.setQueryData(queryKeys.settings.app(), saved);
      if (patch.default_page) {
        navigate(routeForView(patch.default_page));
      }
    },
    onError: (error) => {
      console.error('Error saving application settings:', error);
      showToast('Einstellungen konnten nicht gespeichert werden', 'error');
    },
  });

  const saveSettings = useCallback(
    (patch) => saveSettingsMutation.mutateAsync(patch),
    [saveSettingsMutation]
  );

  const { checkAllAlerts } = useAlerts(null, showToast);

  useEffect(() => {
    const selectedTheme = Array.isArray(themes)
      ? themes.find((theme) => theme.id === settings.theme)
      : null;
    const variables = selectedTheme?.variables || selectedTheme?.colors;
    if (variables) {
      Object.entries(variables).forEach(([name, value]) => {
        document.documentElement.style.setProperty(name, value);
      });
    }
  }, [settings.theme, themes]);

  useEffect(() => {
    const handleDocumentClick = (event) => {
      if (settingsRef.current && !settingsRef.current.contains(event.target)) {
        setIsSettingsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleDocumentClick);
    return () => document.removeEventListener('mousedown', handleDocumentClick);
  }, []);

  const loadWatchlists = useCallback(
    () => queryClient.invalidateQueries({ queryKey: queryKeys.watchlists.all() }),
    [queryClient]
  );

  useEffect(() => {
    const checkAlerts = async () => {
      try {
        const result = await checkAllAlerts();
        if (result.triggered_count > 0 && result.triggered_alerts) {
          result.triggered_alerts.forEach((triggered) => {
            showToast(`🔔 Alert: ${triggered.stock_name} (${triggered.ticker_symbol})`, 'warning');
          });
        }
      } catch (error) {
        console.error('Background alert check failed:', error);
      }
    };

    const initialTimer = setTimeout(checkAlerts, 60000);
    const interval = setInterval(checkAlerts, 15 * 60 * 1000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [showToast, checkAllAlerts]);

  const activeView = useMemo(() => {
    const path = location.pathname;
    if (path.startsWith('/watchlist')) return 'watchlist';
    if (path.startsWith('/stocks')) return 'stock';
    if (path.startsWith('/portfolio')) return 'portfolio';
    if (path.startsWith('/screener')) return 'screener';
    if (path.startsWith('/indices/')) return 'index-detail';
    if (path.startsWith('/indices')) return 'indices';
    if (path.startsWith('/earnings')) return 'earnings';
    if (path.startsWith('/alerts')) return 'alerts';
    if (path.startsWith('/investment-check')) return 'investment-check';
    if (path.startsWith('/admin')) return 'admin';
    if (path.startsWith('/overview')) return 'overview';
    return settings.default_page || 'overview';
  }, [location.pathname, settings.default_page]);

  const handleNavigate = useCallback(
    (view) => {
      if (view === 'watchlist' && currentWatchlist?.id) {
        navigate(`/watchlist/${currentWatchlist.id}`);
        return;
      }
      navigate(routeForView(view));
    },
    [navigate, currentWatchlist?.id]
  );

  const openStock = useCallback(
    (stock, options = {}) => {
      if (!stock?.id) return;
      navigate(`/stocks/${stock.id}`, { state: { stock } });
      if (options.announce && stock?.name) {
        showToast(`Aktie geöffnet · ${stock.name}`, 'info');
      }
    },
    [navigate, showToast]
  );

  const openInvestmentCheck = useCallback(
    (identifier = '') => {
      const target = identifier
        ? `/investment-check?ticker=${encodeURIComponent(identifier)}`
        : '/investment-check';
      navigate(target, { state: identifier ? { ticker: identifier } : undefined });
    },
    [navigate]
  );

  const handleWatchlistSelectAndCollapse = useCallback(
    (watchlist) => {
      setCurrentWatchlist(watchlist);
      setSidebarCollapsed(true);
      if (watchlist?.id) {
        navigate(`/watchlist/${watchlist.id}`);
      } else {
        navigate('/watchlist');
      }
      if (watchlist?.name) {
        showToast(`Watchlist geöffnet · ${watchlist.name}`, 'info');
      }
    },
    [navigate, showToast]
  );

  const sidebar = (
    <AppSidebar
      watchlists={watchlists}
      currentWatchlist={currentWatchlist}
      sidebarCollapsed={sidebarCollapsed}
      onToggleCollapsed={() => setSidebarCollapsed((s) => !s)}
      onWatchlistSelect={handleWatchlistSelectAndCollapse}
      onWatchlistsChange={loadWatchlists}
      onShowToast={showToast}
    />
  );

  const defaultRouteTarget = routeForView(settings.default_page || 'overview');

  return (
    <div className="app-shell">
      <WatchlistExpiryNotifications onResolved={loadWatchlists} />
      <div className="container">
        <AppHeader
          isSettingsOpen={isSettingsOpen}
          settings={settings}
          themes={themes}
          settingsRef={settingsRef}
          onToggleSettings={() => setIsSettingsOpen((open) => !open)}
          onOpenAdmin={() => {
            setIsSettingsOpen(false);
            navigate('/admin');
          }}
          onSaveSettings={saveSettings}
        />

        <TopNavigation
          activeView={activeView}
          onNavigate={handleNavigate}
          onStockSelect={(stock) => openStock(stock, { announce: true })}
          onOpenGallery={() => setIsGalleryOpen(true)}
        />

        {isGalleryOpen && (
          <div
            className="drawer-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Quick Insights Gallery"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setIsGalleryOpen(false);
              }
            }}
          >
            <div className="drawer drawer--right">
              <div className="drawer__header">
                <div className="drawer__title-group">
                  <div className="drawer__eyebrow">Quick Insights</div>
                  <div className="drawer__title">Performance-Gallery</div>
                </div>
                <div className="drawer__actions">
                  <div className="segmented">
                    {['6m', '1y', '3y'].map((p) => (
                      <button
                        key={p}
                        type="button"
                        className={`segmented__btn ${galleryPeriod === p ? 'is-active' : ''}`}
                        onClick={() => setGalleryPeriod(p)}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                  <button className="drawer__close" onClick={() => setIsGalleryOpen(false)} aria-label="Schließen">
                    ×
                  </button>
                </div>
              </div>
              <div className="drawer__body">
                <LazyRoute resetKey={`gallery-${galleryPeriod}`}>
                  <PerformanceGallery period={galleryPeriod} onToast={showToast} />
                </LazyRoute>
              </div>
            </div>
          </div>
        )}

        {watchlistsQuery.isLoading && (
          <div className="loading-overlay" role="status" aria-live="polite">
            <div className="spinner" />
          </div>
        )}

        <Routes>
          <Route path="/" element={<Navigate to={defaultRouteTarget} replace />} />
          <Route
            path="/screener"
            element={
              <SidebarLayout sidebarCollapsed={sidebarCollapsed} sidebar={sidebar}>
                <LazyRoute resetKey={location.pathname}>
                  <ScreenerView />
                </LazyRoute>
              </SidebarLayout>
            }
          />
          <Route
            path="/earnings"
            element={
              <SidebarLayout sidebarCollapsed={sidebarCollapsed} sidebar={sidebar}>
                <LazyRoute resetKey={location.pathname}>
                  <EarningsView />
                </LazyRoute>
              </SidebarLayout>
            }
          />
          <Route
            path="/alerts"
            element={
              <SidebarLayout sidebarCollapsed={sidebarCollapsed} sidebar={sidebar}>
                <LazyRoute resetKey={location.pathname}>
                  <AlertsView showToast={showToast} />
                </LazyRoute>
              </SidebarLayout>
            }
          />
          <Route
            path="/watchlist"
            element={
              <SidebarLayout sidebarCollapsed={sidebarCollapsed} sidebar={sidebar}>
                <WatchlistRouteView
                  watchlists={watchlists}
                  currentWatchlist={currentWatchlist}
                  onSelectWatchlistById={setCurrentWatchlist}
                  onShowToast={showToast}
                  onOpenStock={openStock}
                />
              </SidebarLayout>
            }
          />
          <Route
            path="/watchlist/:watchlistId"
            element={
              <SidebarLayout sidebarCollapsed={sidebarCollapsed} sidebar={sidebar}>
                <WatchlistRouteView
                  watchlists={watchlists}
                  currentWatchlist={currentWatchlist}
                  onSelectWatchlistById={setCurrentWatchlist}
                  onShowToast={showToast}
                  onOpenStock={openStock}
                />
              </SidebarLayout>
            }
          />
          <Route
            path="/stocks/:stockId"
            element={
              <SidebarLayout sidebarCollapsed={sidebarCollapsed} sidebar={sidebar}>
                <LazyRoute resetKey={location.pathname}>
                  <StockDetailRouteView
                    currentWatchlistId={currentWatchlist?.id}
                    onShowToast={showToast}
                    onOpenInvestmentCheck={openInvestmentCheck}
                    onBack={() => navigate(currentWatchlist?.id ? `/watchlist/${currentWatchlist.id}` : '/watchlist')}
                  />
                </LazyRoute>
              </SidebarLayout>
            }
          />
          <Route
            path="/overview"
            element={
              <main className="layout__content">
                <div className="panel">
                  <div className="panel__title-group">
                    <div className="panel__eyebrow">Überblick</div>
                    <div className="panel__title">Marktübersicht</div>
                    <div className="panel__subtitle">Kommende Kacheln: Marktbreite, Top Gainer/Loser, Sektor-Heatmap …</div>
                  </div>
                  <div className={appStyles.overviewHint}>Kommt bald.</div>
                </div>
              </main>
            }
          />
          <Route
            path="/portfolio"
            element={
              <LazyRoute resetKey={location.pathname}>
                <PortfolioView
                  showToast={showToast}
                  onOpenInvestmentCheck={openInvestmentCheck}
                  onOpenStock={openStock}
                />
              </LazyRoute>
            }
          />
          <Route
            path="/investment-check"
            element={
              <LazyRoute resetKey={location.pathname}>
                <InvestmentCheckRouteView
                  showToast={showToast}
                  onOpenPortfolio={() => navigate('/portfolio')}
                />
              </LazyRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <LazyRoute resetKey={location.pathname}>
                <AdminView showToast={showToast} />
              </LazyRoute>
            }
          />
          <Route
            path="/indices"
            element={
              <main className="layout__content">
                <LazyRoute resetKey={location.pathname}>
                  <IndexOverview
                    onIndexClick={(index) => {
                      navigate(`/indices/${encodeURIComponent(index.ticker_symbol)}`, { state: { index } });
                      showToast(`Index geöffnet · ${index.name}`, 'info');
                    }}
                  />
                </LazyRoute>
                <div className={appStyles.correlationSection}>
                  <div className="panel">
                    <div className="panel__title-group">
                      <div className="panel__eyebrow">Analyse</div>
                      <div className="panel__title">Index-Korrelationen</div>
                      <div className="panel__subtitle">Vergleich der täglichen Renditen wichtiger Leitindizes</div>
                    </div>
                  </div>
                  <LazyRoute resetKey={location.pathname}>
                    <CorrelationHeatmap />
                  </LazyRoute>
                </div>
              </main>
            }
          />
          <Route
            path="/indices/:indexSymbol"
            element={
              <LazyRoute resetKey={location.pathname}>
                <IndexDetailRouteView
                  onBack={() => navigate('/indices')}
                  onOpenStock={openStock}
                />
              </LazyRoute>
            }
          />
          <Route path="*" element={<Navigate to={defaultRouteTarget} replace />} />
        </Routes>
      </div>
    </div>
  );
}

export default App;
