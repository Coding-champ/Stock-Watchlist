import React, { useCallback, useState } from 'react';
import AlertModal from './AlertModal';
import EditObservationsModal from './EditObservationsModal';
import SortToolbar from './SortToolbar';
import MultiSelectionToolbar from './MultiSelectionToolbar';
import StockCard from './StockCard';
import ActionMenu from './ActionMenu';
import DeleteConfirmationModal from './DeleteConfirmationModal';
import TransferModal from './TransferModal';
import { getSparklineSeriesForStock, useStockData } from '../hooks/useStockData';
import { useStockSelection } from '../hooks/useStockSelection';
import { useStockSorting } from '../hooks/useStockSorting';
import { useActionMenu } from '../hooks/useActionMenu';
import { calculatePerformance } from '../utils/calculations';
import { formatWatchlistDuration } from '../utils/formatting';
import { formatPrice } from '../utils/currencyUtils';

function StockTable({
  stocks,
  watchlists,
  currentWatchlistId,
  onStockClick,
  onDeleteStock,
  onMoveStock,
  onCopyStock,
  onUpdateMarketData,
  onStocksReload,
  onShowChart,
  performanceFilter = 'all',
  onShowToast,
}) {
  const [alertModalStock, setAlertModalStock] = useState(null);
  const [editObservationsStock, setEditObservationsStock] = useState(null);
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferAction, setTransferAction] = useState(null);
  const [selectedTargetWatchlist, setSelectedTargetWatchlist] = useState(null);
  const [isTransferring, setIsTransferring] = useState(false);

  const notify = useCallback((message, appearance = 'info') => {
    if (typeof onShowToast === 'function') {
      onShowToast(message, appearance);
    } else if (message) {
      console.warn(message);
    }
  }, [onShowToast]);

  const { sparklineSeries, extendedDataMap } = useStockData(stocks);
  const {
    selectionMode,
    setSelectionMode,
    selectedStockIds,
    setSelectedStockIds,
    toggleSelectionMode,
    toggleStockSelection,
    selectAll,
    clearSelection,
  } = useStockSelection();
  const {
    sortConfig,
    setSortConfig,
    handleSort,
    getSortedStocks,
    applySortPreset,
    isSortPresetActive,
  } = useStockSorting(sparklineSeries, extendedDataMap);
  const {
    openMenuId,
    setOpenMenuId,
    menuCoords,
    setMenuCoords,
    transferContext,
    toggleMenu,
    openTransferPanel,
    handleTransferSelectionChange,
    handleCancelTransfer,
    handleConfirmTransfer,
  } = useActionMenu({
    watchlists,
    currentWatchlistId,
    onMoveStock,
    onCopyStock,
    notify,
  });

  const selectAllStocks = () => selectAll(stocks);

  const confirmDeleteSelectedStocks = () => {
    if (selectedStockIds.size === 0) return;
    setShowDeleteConfirmation(true);
  };

  const deleteSelectedStocks = async () => {
    if (selectedStockIds.size === 0) return;

    setIsDeleting(true);
    const count = selectedStockIds.size;

    try {
      for (const stockId of Array.from(selectedStockIds)) {
        await onDeleteStock(stockId, true);
      }

      setSelectedStockIds(new Set());
      setSelectionMode(false);
      setShowDeleteConfirmation(false);

      if (onStocksReload) {
        await onStocksReload();
      }

      notify(count === 1 ? 'Aktie erfolgreich entfernt' : `${count} Aktien erfolgreich entfernt`, 'success');
    } catch (error) {
      console.error('Delete error:', error);
      notify('Fehler beim Löschen der Aktien', 'error');
      setShowDeleteConfirmation(false);
    } finally {
      setIsDeleting(false);
    }
  };

  const openTransferModal = (action) => {
    if (selectedStockIds.size === 0) return;
    setTransferAction(action);
    setShowTransferModal(true);
    const availableWatchlists = watchlists.filter((wl) => wl.id !== currentWatchlistId);
    if (availableWatchlists.length > 0) {
      setSelectedTargetWatchlist(availableWatchlists[0].id);
    }
  };

  const confirmTransfer = async () => {
    if (selectedStockIds.size === 0 || !selectedTargetWatchlist) return;

    setIsTransferring(true);
    const count = selectedStockIds.size;
    const actionLabel = transferAction === 'move' ? 'verschoben' : 'kopiert';

    try {
      for (const stockId of Array.from(selectedStockIds)) {
        if (transferAction === 'move') {
          await onMoveStock(stockId, selectedTargetWatchlist);
        } else {
          await onCopyStock(stockId, selectedTargetWatchlist);
        }
      }

      setSelectedStockIds(new Set());
      setSelectionMode(false);
      setShowTransferModal(false);
      setTransferAction(null);

      if (onStocksReload) {
        await onStocksReload();
      }

      notify(
        count === 1
          ? `Aktie erfolgreich ${actionLabel}`
          : `${count} Aktien erfolgreich ${actionLabel}`,
        'success'
      );
    } catch (error) {
      console.error('Transfer error:', error);
      notify(`Fehler beim ${transferAction === 'move' ? 'Verschieben' : 'Kopieren'} der Aktien`, 'error');
      setShowTransferModal(false);
    } finally {
      setIsTransferring(false);
    }
  };

  const sortedStocks = getSortedStocks(stocks);

  const enrichedStocks = sortedStocks.map((stock) => {
    const latestData = stock.latest_data || stock.latestData || {};
    const sparkline = getSparklineSeriesForStock(stock, sparklineSeries);
    const priceTimestamp = latestData.timestamp || (sparkline?.timestamps?.slice(-1)[0] || null);
    const sparkData = sparkline?.values || [];
    const displayPrice = typeof latestData.current_price === 'number'
      ? latestData.current_price
      : (sparkData.length ? sparkData[sparkData.length - 1] : null);
    const previousPrice = sparkData.length > 1 ? sparkData[sparkData.length - 2] : null;
    const earliestPrice = sparkData.length > 0 ? sparkData[0] : null;
    const currentPerformance = calculatePerformance(previousPrice, displayPrice);
    const watchlistPerformance = calculatePerformance(earliestPrice, displayPrice);
    const priceData = extendedDataMap[stock.id]?.price_data;
    const stockHint = { ...stock, currency: priceData?.currency || stock.currency || stock.exchange };
    const weekPerformance = priceData && typeof priceData.fifty_two_week_low === 'number'
      ? calculatePerformance(priceData.fifty_two_week_low, displayPrice)
      : null;

    const fiftyTwoWeekLow = priceData && typeof priceData.fifty_two_week_low === 'number'
      ? formatPrice(priceData.fifty_two_week_low, stockHint)
      : null;

    const fiftyTwoWeekHigh = priceData && typeof priceData.fifty_two_week_high === 'number'
      ? formatPrice(priceData.fifty_two_week_high, stockHint)
      : null;

    const fiftyTwoWeekPosition = priceData
      && typeof priceData.fifty_two_week_low === 'number'
      && typeof priceData.fifty_two_week_high === 'number'
      && priceData.fifty_two_week_high > priceData.fifty_two_week_low
      ? ((displayPrice - priceData.fifty_two_week_low) / (priceData.fifty_two_week_high - priceData.fifty_two_week_low)) * 100
      : null;

    const watchlistDuration = formatWatchlistDuration(stock.watchlist_added_at);
    const chartId = `sparkline-${stock.id}`;
    const observationReasons = Array.isArray(stock.observation_reasons) ? stock.observation_reasons : [];
    const observationNote = typeof stock.observation_notes === 'string' ? stock.observation_notes : null;

    return {
      stock,
      latestData,
      sparkData,
      displayPrice,
      stockHint,
      priceTimestamp,
      currentPerformance,
      watchlistPerformance,
      weekPerformance,
      fiftyTwoWeekLow,
      fiftyTwoWeekHigh,
      fiftyTwoWeekPosition,
      watchlistDuration,
      chartId,
      observationReasons,
      observationNote,
    };
  });

  const filteredStocks = enrichedStocks.filter((entry) => matchesPerformanceFilter(performanceFilter, entry));

  if (stocks.length === 0) {
    return (
      <div className="empty-state">
        Keine Aktien in dieser Watchlist. Fügen Sie eine Aktie hinzu.
      </div>
    );
  }

  return (
    <div className="stock-table">
      <SortToolbar
        sortConfig={sortConfig}
        applySortPreset={applySortPreset}
        isSortPresetActive={isSortPresetActive}
        setSortConfig={setSortConfig}
      />

      {selectionMode && (
        <MultiSelectionToolbar
          selectedStockIds={selectedStockIds}
          totalStocks={stocks.length}
          selectAllStocks={selectAllStocks}
          clearSelection={clearSelection}
          openTransferModal={openTransferModal}
          confirmDeleteSelectedStocks={confirmDeleteSelectedStocks}
          toggleSelectionMode={toggleSelectionMode}
          isDeleting={isDeleting}
          watchlists={watchlists}
          currentWatchlistId={currentWatchlistId}
        />
      )}

      <div className="stock-table__header">
        <div>
          <button
            type="button"
            className="stock-table__header-button"
            onClick={() => handleSort('name')}
          >
            Name {renderSortIndicator('name', sortConfig)}
          </button>
        </div>
        <div>
          <button
            type="button"
            className="stock-table__header-button"
            onClick={() => handleSort('current_price')}
          >
            Kurs aktuell {renderSortIndicator('current_price', sortConfig)}
          </button>
        </div>
        <div>Chart</div>
        <div>Performance</div>
        <div></div>
      </div>

      <div className="stock-table__body">
        {filteredStocks.map((entry) => (
          <StockCard
            key={entry.stock.id}
            {...entry}
            extendedDataMap={extendedDataMap}
            openMenuId={openMenuId}
            selectionMode={selectionMode}
            selectedStockIds={selectedStockIds}
            toggleStockSelection={toggleStockSelection}
            setOpenMenuId={setOpenMenuId}
            onStockClick={onStockClick}
            onUpdateMarketData={onUpdateMarketData}
            toggleMenu={toggleMenu}
          />
        ))}
      </div>

      <ActionMenu
        openMenuId={openMenuId}
        menuCoords={menuCoords}
        enrichedStocks={enrichedStocks}
        stocks={stocks}
        sparklineSeries={sparklineSeries}
        watchlists={watchlists}
        currentWatchlistId={currentWatchlistId}
        setOpenMenuId={setOpenMenuId}
        setMenuCoords={setMenuCoords}
        setAlertModalStock={setAlertModalStock}
        setEditObservationsStock={setEditObservationsStock}
        onUpdateMarketData={onUpdateMarketData}
        onShowChart={onShowChart}
        onStockClick={onStockClick}
        openTransferPanel={openTransferPanel}
        transferContext={transferContext}
        handleTransferSelectionChange={handleTransferSelectionChange}
        handleCancelTransfer={handleCancelTransfer}
        handleConfirmTransfer={handleConfirmTransfer}
        setSelectionMode={setSelectionMode}
        setSelectedStockIds={setSelectedStockIds}
      />

      {alertModalStock && (
        <AlertModal
          stock={alertModalStock}
          onClose={() => setAlertModalStock(null)}
          onAlertSaved={() => {
            notify(`Alarm erstellt · Für ${alertModalStock.ticker_symbol}`, 'success');
          }}
        />
      )}

      {editObservationsStock && (
        <EditObservationsModal
          stock={editObservationsStock}
          watchlistId={currentWatchlistId}
          onClose={() => setEditObservationsStock(null)}
          onSaved={() => {
            if (onStocksReload) {
              onStocksReload();
            }
          }}
          onShowToast={notify}
        />
      )}

      {showDeleteConfirmation && (
        <DeleteConfirmationModal
          selectedStockIds={selectedStockIds}
          onClose={() => setShowDeleteConfirmation(false)}
          onConfirm={deleteSelectedStocks}
          isDeleting={isDeleting}
        />
      )}

      {showTransferModal && (
        <TransferModal
          selectedStockIds={selectedStockIds}
          transferAction={transferAction}
          watchlists={watchlists}
          currentWatchlistId={currentWatchlistId}
          selectedTargetWatchlist={selectedTargetWatchlist}
          setSelectedTargetWatchlist={setSelectedTargetWatchlist}
          onClose={() => setShowTransferModal(false)}
          onConfirm={confirmTransfer}
          isTransferring={isTransferring}
        />
      )}
    </div>
  );
}

export default StockTable;

function renderSortIndicator(key, sortConfig) {
  if (sortConfig.key !== key) {
    return null;
  }

  return (
    <span className="stock-table__header-sort" aria-hidden="true">
      {sortConfig.direction === 'asc' ? '▲' : '▼'}
    </span>
  );
}

function matchesPerformanceFilter(filter, entry) {
  if (!filter || filter === 'all') {
    return true;
  }

  const { currentPerformance, watchlistPerformance, weekPerformance } = entry;

  switch (filter) {
    case 'current-positive':
      return currentPerformance?.direction === 'positive';
    case 'current-negative':
      return currentPerformance?.direction === 'negative';
    case 'watchlist-positive':
      return watchlistPerformance?.direction === 'positive';
    case 'watchlist-negative':
      return watchlistPerformance?.direction === 'negative';
    case 'week-positive':
      return weekPerformance?.direction === 'positive';
    case 'week-negative':
      return weekPerformance?.direction === 'negative';
    default:
      return true;
  }
}
