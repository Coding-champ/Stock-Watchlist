/**
 * Shared Formatting Contract
 *
 * Consolidates formatting utilities from:
 * - formatting.js
 * - currencyUtils.js
 * - numberFormatting.js
 *
 * Provides a single source of truth for all formatting functions.
 */

import { DISPLAY_LOCALE, DISPLAY_DECIMAL_PLACES, formatDisplayNumber, formatCompactDisplayNumber } from '../utils/numberFormatting';
import { getCurrencyForStock, getCurrencyCodeForStock } from '../utils/currencyUtils';

// Re-export for backward compatibility
export { DISPLAY_LOCALE, DISPLAY_DECIMAL_PLACES, formatDisplayNumber, formatCompactDisplayNumber };

/**
 * Format a number for normal UI output using German locale
 * @param {number} value - The number to format
 * @param {number} decimals - Number of decimal places (default: 2)
 * @returns {string} Formatted number or '-' if invalid
 */
export function formatNumber(value, decimals = DISPLAY_DECIMAL_PLACES) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '-';
  return formatDisplayNumber(value, decimals);
}

/**
 * Format large numbers into compact B/M/K style (e.g., 1.23 Mrd.)
 * @param {number} value - The number to format
 * @param {number} decimals - Number of decimal places (default: 2)
 * @returns {string} Formatted compact number or '-' if invalid
 */
export function formatCompactNumber(value, decimals = DISPLAY_DECIMAL_PLACES) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '-';
  return formatCompactDisplayNumber(value, decimals);
}

/**
 * Format volume using compact notation
 * @param {number} volume - Volume value
 * @param {number} decimals - Number of decimal places (default: 2)
 * @returns {string} Formatted volume
 */
export function formatVolume(volume, decimals = DISPLAY_DECIMAL_PLACES) {
  return formatCompactNumber(volume, decimals);
}

/**
 * Format a price with the correct currency for a stock
 * @param {number} value - The price value
 * @param {Object} stock - Stock object with ticker_symbol and country
 * @param {number} decimals - Number of decimal places (default: 2)
 * @returns {string} Formatted price with currency
 */
export function formatPrice(value, stock, decimals = 2) {
  if (value === null || value === undefined || isNaN(value)) return '-';
  decimals = Math.min(2, Math.max(0, decimals));

  // Indices: Ticker starts with '^' => unit is points, no currency
  const ticker = stock && stock.ticker_symbol ? String(stock.ticker_symbol).toUpperCase() : '';
  const isIndex = ticker.startsWith('^');
  if (isIndex) {
    return formatDisplayNumber(value, decimals) + ' Punkte';
  }

  // Determine ISO currency code and use Intl for German localization
  const iso = getCurrencyCodeForStock(stock);
  try {
    const nf = new Intl.NumberFormat(DISPLAY_LOCALE, {
      style: 'currency',
      currency: iso,
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
    return nf.format(Number(value));
  } catch (e) {
    // Fallback: symbol based formatting
    const symbol = getCurrencyForStock(stock) || '$';
    const formattedValue = formatDisplayNumber(value, decimals);
    if (symbol === '€' || symbol === 'CHF' || symbol === 'kr') return `${formattedValue} ${symbol}`;
    return `${symbol}${formattedValue}`;
  }
}

/**
 * Format a price with explicit currency code (legacy compatibility)
 * @param {number} price - The price value
 * @param {string} currency - ISO currency code (e.g., 'USD', 'EUR')
 * @param {string} tickerSymbol - Ticker symbol (for index detection)
 * @param {Object} options - Options: decimals, nullValue
 * @returns {string} Formatted price with currency code
 */
export function formatPriceWithCurrencyCode(price, currency = 'USD', tickerSymbol = '', options = {}) {
  const { decimals: requestedDecimals = DISPLAY_DECIMAL_PLACES, nullValue = '-' } = options;
  const decimals = Math.min(2, Math.max(0, requestedDecimals));

  if (price == null || Number.isNaN(Number(price))) return nullValue;

  let formatted;
  try {
    formatted = formatDisplayNumber(price, decimals);
  } catch (e) {
    formatted = String(price);
  }

  const t = (tickerSymbol || '').toUpperCase();
  if (t.startsWith('^')) {
    return `${formatted} Punkte`;
  }

  return `${formatted} ${currency || ''}`.trim();
}

/**
 * Convert snake_case identifiers into a more human-friendly display string
 * Example: "market_cap_weighted" -> "Market Cap Weighted"
 * @param {string} value - The identifier to humanize
 * @param {Object} options - Options: nullValue, titleCase
 * @returns {string} Humanized string
 */
export function humanizeIdentifier(value, options = {}) {
  const { nullValue = '-', titleCase = true } = options;
  if (value == null) return nullValue;

  const raw = String(value).trim();
  if (!raw) return nullValue;

  const spaced = raw.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  if (!titleCase) return spaced;

  return spaced
    .split(' ')
    .map((word) => {
      if (!word) return '';
      // keep acronyms / already-uppercase words as-is
      if (word === word.toUpperCase()) return word;
      // keep words with digits as-is (e.g. "SMA200")
      if (/\d/.test(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

/**
 * Format a timestamp to German locale date and time
 * @param {number|Date|string} timestamp - The timestamp to format
 * @returns {string} Formatted date and time string
 */
export function formatTime(timestamp) {
  if (!timestamp) return '-';

  // Handle numeric epoch seconds
  if (typeof timestamp === 'number') {
    const dateNum = new Date(timestamp * 1000);
    if (!isNaN(dateNum.getTime())) {
      return `${dateNum.toLocaleDateString('de-DE')} · ${dateNum.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`;
    }
  }

  // Handle Date objects
  if (timestamp instanceof Date) {
    const d = timestamp;
    if (Number.isNaN(d.getTime())) return '-';
    return `${d.toLocaleDateString('de-DE')} · ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`;
  }

  // Handle strings
  if (typeof timestamp === 'string') {
    const trimmed = timestamp.trim();
    // Date-only format YYYY-MM-DD -> show only date (no 00:00)
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      try {
        const d = new Date(trimmed + 'T00:00:00');
        if (!isNaN(d.getTime())) return d.toLocaleDateString('de-DE');
      } catch (e) {
        return trimmed;
      }
    }

    // Pure epoch digits in string
    if (/^\d+$/.test(trimmed)) {
      try {
        const sec = parseInt(trimmed, 10);
        const d = new Date(sec * 1000);
        if (!isNaN(d.getTime())) return `${d.toLocaleDateString('de-DE')} · ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`;
      } catch (e) {
        // fallthrough
      }
    }

    // Fallback: let Date parse ISO strings
    const parsed = new Date(trimmed);
    if (!isNaN(parsed.getTime())) {
      return `${parsed.toLocaleDateString('de-DE')} · ${parsed.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`;
    }

    return trimmed;
  }

  return '-';
}

/**
 * Format a currency value with sign (+ or -)
 * @param {number} value - The currency value
 * @param {Object} stockLike - Stock object for currency detection
 * @returns {string} Formatted signed currency string
 */
export function formatSignedCurrency(value, stockLike) {
  if (typeof value !== 'number' || Number.isNaN(value)) return '-';
  const sign = value > 0 ? '+' : value < 0 ? '-' : '';
  const formatted = formatPrice(Math.abs(value), stockLike);
  return `${sign}${formatted}`;
}

/**
 * Format a percentage value with sign
 * @param {number} value - The percentage value
 * @returns {string} Formatted percentage string
 */
export function formatPercent(value) {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return '-';
  }

  const sign = value > 0 ? '+' : value < 0 ? '-' : '';
  const formatted = new Intl.NumberFormat(DISPLAY_LOCALE, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(Math.abs(value));

  return `${sign}${formatted} %`;
}

/**
 * Format watchlist duration in days
 * @param {string|Date} watchlistAddedAt - The watchlist entry timestamp
 * @returns {string|null} Formatted duration string or null
 */
export function formatWatchlistDuration(watchlistAddedAt) {
  if (!watchlistAddedAt) {
    return null;
  }

  const created = new Date(watchlistAddedAt);
  if (Number.isNaN(created.getTime())) {
    return null;
  }

  const diffMs = Date.now() - created.getTime();
  const diffDays = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));

  if (diffDays === 0) {
    return 'Heute hinzugefügt';
  }

  return `${diffDays} ${diffDays === 1 ? 'Tag' : 'Tage'}`;
}

/**
 * Format a metric value according to central display rules
 * Ratio fields such as margins and ROE are returned as percentages.
 * Large monetary values use compact notation.
 * @param {string} key - Metric key/name
 * @param {number|string|boolean} value - Metric value
 * @returns {string} Formatted metric value
 */
export function formatMetricValue(key, value) {
  if (typeof value === 'boolean') return value ? 'Ja' : 'Nein';
  if (typeof value !== 'number' || !Number.isFinite(value)) return String(value);

  const normalizedKey = key.toLowerCase();
  if (/(month|months|count|number|observations|quantity|days|years)$/.test(normalizedKey)) {
    return formatDisplayNumber(value, 0);
  }
  if (/(margin|return_on_equity|roe)$/.test(normalizedKey)) {
    return `${formatDisplayNumber(value * 100)} %`;
  }
  if (/(revenue|earnings|cashflow|cash_flow|income|assets|equity|debt|market_cap|volume)$/.test(normalizedKey)) {
    return formatCompactDisplayNumber(value);
  }
  return formatDisplayNumber(value);
}
