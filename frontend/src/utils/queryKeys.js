export const queryKeys = {
  watchlists: {
    all: () => ['watchlists'],
  },
  stocks: {
    all: () => ['stocks'],
    list: (params = {}) => ['stocks', 'list', params],
    inWatchlist: (watchlistId) => ['stocks', 'watchlist', String(watchlistId ?? '')],
    detail: (stockId) => ['stocks', 'detail', String(stockId ?? '')],
    calendar: (stockId) => ['stocks', 'calendar', String(stockId ?? '')],
    earningsBatch: (stockIds = []) => ['stocks', 'earnings-batch', [...stockIds].map(String).sort().join(',')],
    extended: (stockId) => ['stocks', 'extended', String(stockId ?? '')],
    analyst: (stockId) => ['stocks', 'analyst', String(stockId ?? '')],
    seasonality: (stockId, params = {}) => ['stocks', 'seasonality', String(stockId ?? ''), params],
    timeseries: (stockId, params = {}) => ['stocks', 'timeseries', String(stockId ?? ''), params],
    peers: (stockId, params = {}) => ['stocks', 'peers', String(stockId ?? ''), params],
    fundamentals: (stockId, params = {}) => ['stocks', 'fundamentals', String(stockId ?? ''), params],
    priceHistory: (stockId, params = {}) => ['stocks', 'price-history', String(stockId ?? ''), params],
    chart: (stockId, params = {}) => ['stocks', 'chart', String(stockId ?? ''), params],
    calculatedMetrics: (stockId) => ['stocks', 'calculated-metrics', String(stockId ?? '')],
    technicalIndicators: (stockId, params = {}) => ['stocks', 'technical-indicators', String(stockId ?? ''), params],
    benchmarkComparison: (stockId, indexSymbol, period = '1y') => [
      'stocks',
      'benchmark-comparison',
      String(stockId ?? ''),
      String(indexSymbol ?? ''),
      period,
    ],
    search: (query, limit = 10) => ['stocks', 'search', String(query ?? ''), limit],
    performance: (period, page = 1, limit = 60) => ['stocks', 'performance', period, page, limit],
  },
  screener: {
    filters: () => ['screener', 'filters'],
    run: (queryString) => ['screener', 'run', queryString],
  },
  portfolio: {
    detail: () => ['portfolio', 'detail'],
  },
  admin: {
    assetsRoot: () => ['admin', 'assets'],
    assets: (includeArchived = false) => ['admin', 'assets', { includeArchived: Boolean(includeArchived) }],
  },
  alerts: {
    root: () => ['alerts'],
    list: (stockId = null) => (stockId ? ['alerts', 'stock', String(stockId)] : ['alerts', 'all']),
  },
  settings: {
    app: () => ['settings', 'app'],
    themes: () => ['settings', 'themes'],
  },
  expiry: {
    notifications: () => ['watchlist-expiry', 'notifications'],
  },
  indices: {
    list: (region = null, indexType = null) => ['indices', 'list', { region, indexType }],
    detail: (symbol) => ['indices', 'detail', symbol],
    constituents: (symbol, includeRemoved = false) => ['indices', 'constituents', symbol, Boolean(includeRemoved)],
    priceHistory: (symbol, params = {}) => ['indices', 'price-history', symbol, params],
    sectorBreakdown: (symbol) => ['indices', 'sector-breakdown', symbol],
    statistics: (symbol, riskFreeRate = 0.04) => ['indices', 'statistics', symbol, riskFreeRate],
    topFlops: (symbol, limit = 5) => ['indices', 'top-flops', symbol, limit],
    correlationMatrix: (symbolsKey, period = '1y') => ['indices', 'correlation-matrix', symbolsKey, period],
    breadthSnapshot: (symbol, date = null, mode = 'sma200') => ['indices', 'breadth-snapshot', symbol, date, mode],
    breadthHistory: (symbol, days = 30, includeMcClellan = false, mode = 'sma200') => [
      'indices',
      'breadth-history',
      symbol,
      days,
      Boolean(includeMcClellan),
      mode,
    ],
  },
};

export default queryKeys;
