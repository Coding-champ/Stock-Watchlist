import React, { useState, useEffect, useMemo } from 'react';
import '../styles/skeletons.css';
import StockChart from './StockChart';
import FundamentalsTimeSeriesTab from './stock-detail/FundamentalsTimeSeriesTab';
import SectorComparisonTab from './stock-detail/SectorComparisonTab';
import AnalystTab from './stock-detail/AnalystTab';
import SeasonalityTab from './stock-detail/SeasonalityTab';
import AlertModal from './AlertModal';
import StockModal from './StockModal';
import { useAlerts } from '../hooks/useAlerts';
import { useStockDetailData } from '../hooks/useStockDetailData';
import { inferDefaultBenchmark } from '../hooks/useBenchmarkComparison';
import { useUI } from '../context/UIContext';
import { StockDetailHeader } from './stock-detail/StockDetailHeader';
import { FundamentalsOverviewTab } from './stock-detail/FundamentalsOverviewTab';
import { AnalysisOverviewTab } from './stock-detail/AnalysisOverviewTab';
import { CompanyInfoTab } from './stock-detail/CompanyInfoTab';
import { MarketContextTab } from './stock-detail/MarketContextTab';

const STOCK_TABS = [
  { id: 'chart', label: 'Chart' },
  { id: 'fundamentals', label: 'Fundamentaldaten' },
  { id: 'fundamentals_ts', label: 'Fundamentaldaten (Zeitreihe)' },
  { id: 'sector_comparison', label: 'PeerGroup' },
  { id: 'analysis', label: 'Bewertung' },
  { id: 'saisonalität', label: 'Saisonalität' },
  { id: 'analysten', label: 'Analysten' },
  { id: 'company', label: 'Unternehmensinfo' },
  { id: 'market_context', label: 'Market Context' },
];

function StockDetailPage({
  stock: initialStock = null,
  stockId: stockIdProp = null,
  initialTab = 'chart',
  onTabChange,
  onBack,
  watchlistId,
  onShowToast,
  onOpenInvestmentCheck,
}) {
  const ui = useUI();
  const notify = onShowToast || ui.showToast;

  const effectiveStockId = stockIdProp ?? initialStock?.id;
  const [chartLatestVwap, setChartLatestVwap] = useState(null);
  const [activeTab, setActiveTab] = useState(initialTab || 'chart');
  const [alertModalConfig, setAlertModalConfig] = useState(null);
  const [showAddToWatchlistModal, setShowAddToWatchlistModal] = useState(false);
  const [bookmarkedTicker, setBookmarkedTicker] = useState(null);

  const {
    stock,
    extendedData,
    latestFundamentals,
    irWebsite,
    calendarData,
    changeInfo,
    loading,
  } = useStockDetailData(effectiveStockId, initialStock);

  const { alerts, loadAlerts, toggleAlert, deleteAlert } = useAlerts(effectiveStockId, notify);

  const [benchmarkSymbol, setBenchmarkSymbol] = useState(() => inferDefaultBenchmark(stock?.country));
  const [benchmarkPeriod, setBenchmarkPeriod] = useState('1y');

  useEffect(() => {
    setBenchmarkSymbol(inferDefaultBenchmark(stock?.country));
  }, [stock?.country, effectiveStockId]);

  useEffect(() => {
    if (initialTab && STOCK_TABS.some((tab) => tab.id === initialTab)) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  useEffect(() => {
    setBookmarkedTicker(null);
    setShowAddToWatchlistModal(false);
    setChartLatestVwap(null);
  }, [effectiveStockId]);

  const isBookmarked = useMemo(() => {
    if (!bookmarkedTicker || !stock?.ticker_symbol) return false;
    return String(bookmarkedTicker).toUpperCase() === String(stock.ticker_symbol).toUpperCase();
  }, [bookmarkedTicker, stock?.ticker_symbol]);

  const handleSelectTab = (tabId) => {
    setActiveTab(tabId);
    onTabChange?.(tabId);
  };

  const handleOpenAddToWatchlist = () => {
    if (!watchlistId) {
      notify('Keine Watchlist ausgewählt', 'warning');
      return;
    }
    setShowAddToWatchlistModal(true);
  };

  const handleDeleteAlert = async (alertId) => {
    const confirmed = await ui.confirm({
      title: 'Alarm löschen?',
      message: 'Möchten Sie diesen Alarm wirklich löschen?',
      note: 'Diese Aktion kann nicht rückgängig gemacht werden.',
      confirmLabel: 'Löschen',
      confirmVariant: 'danger',
    });
    if (!confirmed) return;
    await deleteAlert(alertId);
  };

  if (loading || !stock) {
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
      <StockDetailHeader
        stock={stock}
        changeInfo={changeInfo}
        isBookmarked={isBookmarked}
        alerts={alerts}
        calendarData={calendarData}
        onBack={onBack}
        onOpenAddToWatchlist={handleOpenAddToWatchlist}
        onOpenInvestmentCheck={onOpenInvestmentCheck}
        onCreateAlert={() => setAlertModalConfig({ mode: 'create', alert: null })}
        onEditAlert={(alert) => setAlertModalConfig({ mode: 'edit', alert })}
        onToggleAlert={toggleAlert}
        onDeleteAlert={handleDeleteAlert}
      />

      <div className="panel__body">
        <div className="stock-detail-content">
          <div className="tab-navigation">
            {STOCK_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`tab-button ${activeTab === tab.id ? 'active' : ''}`}
                onClick={() => handleSelectTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="tab-content">
            {activeTab === 'chart' && (
              <div className="tab-panel">
                <StockChart
                  stock={stock}
                  onLatestVwap={setChartLatestVwap}
                  onShowToast={notify}
                />
              </div>
            )}

            {activeTab === 'market_context' && (
              <MarketContextTab
                stock={stock}
                benchmarkSymbol={benchmarkSymbol}
                setBenchmarkSymbol={setBenchmarkSymbol}
                benchmarkPeriod={benchmarkPeriod}
                setBenchmarkPeriod={setBenchmarkPeriod}
                isActive={activeTab === 'market_context'}
              />
            )}

            {activeTab === 'fundamentals' && (
              <FundamentalsOverviewTab
                stock={stock}
                extendedData={extendedData}
                latestFundamentals={latestFundamentals}
              />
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
              <AnalysisOverviewTab
                stock={stock}
                extendedData={extendedData}
                isActive={activeTab === 'analysis'}
                chartLatestVwap={chartLatestVwap}
              />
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
              <CompanyInfoTab
                stock={stock}
                extendedData={extendedData}
                irWebsite={irWebsite}
              />
            )}
          </div>

          {showAddToWatchlistModal && (
            <StockModal
              watchlistId={watchlistId}
              initialTicker={stock.ticker_symbol}
              onShowToast={notify}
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
