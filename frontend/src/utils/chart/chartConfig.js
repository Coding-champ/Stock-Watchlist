export const TIME_PERIODS = [
  { value: '1d', label: '1D', interval: '5m', days: 1 },
  { value: '5d', label: '5D', interval: '15m', days: 5 },
  { value: '1mo', label: '1M', interval: '1h', days: 30 },
  { value: '3mo', label: '3M', interval: '1d', days: 90 },
  { value: '6mo', label: '6M', interval: '1d', days: 180 },
  { value: '1y', label: '1Y', interval: '1d', days: 365 },
  { value: '3y', label: '3Y', interval: '1wk', days: 1095 },
  { value: '5y', label: '5Y', interval: '1wk', days: 1825 },
  { value: 'max', label: 'MAX', interval: '1wk', days: 3650 },
  { value: 'custom', label: 'Individuell', interval: '1d', days: 30 }
];

export const CHART_TYPES = {
  LINE: 'line',
  CANDLESTICK: 'candlestick'
};

export const INDICATOR_TOGGLE_MAP = {
  showSMA50: 'sma_50',
  showSMA200: 'sma_200',
  showRSI: 'rsi',
  showMACD: 'macd',
  showStochastic: 'stochastic',
  showBollinger: 'bollinger',
  showATR: 'atr',
  showVWAP: 'vwap',
  showIchimoku: 'ichimoku'
};

export const INITIAL_CHART_INDICATORS = ['sma_50', 'sma_200'];

export function getPeriodInterval(period) {
  return TIME_PERIODS.find((item) => item.value === period)?.interval || '1d';
}

export function getPeriodDays(period, customStartDate = '', customEndDate = '') {
  if (period === 'custom' && customStartDate && customEndDate) {
    const start = new Date(customStartDate);
    const end = new Date(customEndDate);
    if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())) {
      return Math.max(1, Math.ceil(Math.abs(end - start) / (1000 * 60 * 60 * 24)));
    }
  }
  return TIME_PERIODS.find((item) => item.value === period)?.days || 30;
}

export function buildChartRangeKey(period, customStartDate = '', customEndDate = '') {
  if (period === 'custom') {
    return `custom:${customStartDate || '-'}:${customEndDate || '-'}`;
  }
  return `${period}:-:-`;
}

export function buildChartRangeParams(period, customStartDate = '', customEndDate = '') {
  if (period === 'custom' && customStartDate && customEndDate) {
    return `start=${encodeURIComponent(customStartDate)}&end=${encodeURIComponent(customEndDate)}`;
  }
  return `period=${encodeURIComponent(period || '1y')}`;
}
