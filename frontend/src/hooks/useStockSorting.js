import { useState } from 'react';
import { calculatePerformance, normalizeSortScore } from '../utils/calculations';
import { PERFORMANCE_SORT_KEYS } from '../constants/stockTable';
import { getSparklineSeriesForStock } from './useStockData';

const LATEST_DATA_SORT_KEYS = new Set(['current_price', 'pe_ratio', 'rsi', 'volatility']);

export function useStockSorting(sparklineSeries, extendedDataMap) {
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });

  const getPerformanceScore = (stock, key) => {
    const latestData = stock.latest_data || stock.latestData || {};
    const sparkData = getSparklineSeriesForStock(stock, sparklineSeries)?.values || [];
    const displayPrice = typeof latestData.current_price === 'number'
      ? latestData.current_price
      : (sparkData.length ? sparkData[sparkData.length - 1] : null);
    if (typeof displayPrice !== 'number') {
      return null;
    }

    const previousPrice = sparkData.length > 1 ? sparkData[sparkData.length - 2] : null;
    const earliestPrice = sparkData.length > 0 ? sparkData[0] : null;
    const priceData = extendedDataMap[stock.id]?.price_data;

    switch (key) {
      case PERFORMANCE_SORT_KEYS.CURRENT: {
        const perf = calculatePerformance(previousPrice, displayPrice);
        return perf ? perf.percent : null;
      }
      case PERFORMANCE_SORT_KEYS.WATCHLIST: {
        const perf = calculatePerformance(earliestPrice, displayPrice);
        return perf ? perf.percent : null;
      }
      case PERFORMANCE_SORT_KEYS.WEEK: {
        if (!priceData || typeof priceData.fifty_two_week_low !== 'number') {
          return null;
        }
        const perf = calculatePerformance(priceData.fifty_two_week_low, displayPrice);
        return perf ? perf.percent : null;
      }
      default:
        return null;
    }
  };

  const handleSort = (key) => {
    let direction = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const getSortedStocks = (stocks) => {
    if (!sortConfig.key) return stocks;

    if (Object.values(PERFORMANCE_SORT_KEYS).includes(sortConfig.key)) {
      const sorted = [...stocks].sort((a, b) => {
        const aScoreRaw = getPerformanceScore(a, sortConfig.key);
        const bScoreRaw = getPerformanceScore(b, sortConfig.key);

        const aScore = normalizeSortScore(aScoreRaw, sortConfig.direction);
        const bScore = normalizeSortScore(bScoreRaw, sortConfig.direction);

        if (aScore < bScore) return -1;
        if (aScore > bScore) return 1;
        return 0;
      });

      return sortConfig.direction === 'asc' ? sorted : sorted.reverse();
    }

    return [...stocks].sort((a, b) => {
      let aValue;
      let bValue;

      if (LATEST_DATA_SORT_KEYS.has(sortConfig.key)) {
        aValue = (a.latest_data?.[sortConfig.key] ?? a.latestData?.[sortConfig.key]) || 0;
        bValue = (b.latest_data?.[sortConfig.key] ?? b.latestData?.[sortConfig.key]) || 0;
      } else {
        aValue = a[sortConfig.key] || '';
        bValue = b[sortConfig.key] || '';
      }

      if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
      if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });
  };

  const applySortPreset = (key, direction = 'desc') => {
    setSortConfig({ key, direction });
  };

  const isSortPresetActive = (key, direction = 'desc') => (
    sortConfig.key === key && sortConfig.direction === direction
  );

  return {
    sortConfig,
    setSortConfig,
    handleSort,
    getSortedStocks,
    applySortPreset,
    isSortPresetActive,
  };
}
