/**
 * Utility-Funktionen für Währungen
 *
 * Alert type functions have been moved to contracts/alertTypes.js
 * Formatting functions have been moved to contracts/formatting.js
 */

import { DISPLAY_LOCALE, formatDisplayNumber } from './numberFormatting';

// Währungszuordnung nach Land/Region (symbol)
const CURRENCY_MAP = {
  // Nordamerika
  'USA': '$',
  'United States': '$',
  'US': '$',
  'Kanada': 'C$',
  'Canada': 'C$',

  // Europa (Euro)
  'Deutschland': '€',
  'Germany': '€',
  'Österreich': '€',
  'Austria': '€',
  'Frankreich': '€',
  'France': '€',
  'Italien': '€',
  'Italy': '€',
  'Spanien': '€',
  'Spain': '€',
  'Niederlande': '€',
  'Netherlands': '€',
  'Belgien': '€',
  'Belgium': '€',
  'Portugal': '€',
  'Griechenland': '€',
  'Greece': '€',
  'Irland': '€',
  'Ireland': '€',
  'Finnland': '€',
  'Finland': '€',

  // Andere Europa
  'Schweiz': 'CHF',
  'Switzerland': 'CHF',
  'Großbritannien': '£',
  'United Kingdom': '£',
  'UK': '£',
  'England': '£',
  'Norwegen': 'kr',
  'Norway': 'kr',
  'Schweden': 'kr',
  'Sweden': 'kr',
  'Dänemark': 'kr',
  'Denmark': 'kr',

  // Asien
  'Japan': '¥',
  'China': '¥',
  'Indien': '₹',
  'India': '₹',
  'Südkorea': '₩',
  'South Korea': '₩',

  // Ozeanien
  'Australien': 'A$',
  'Australia': 'A$',
  'Neuseeland': 'NZ$',
  'New Zealand': 'NZ$',
};

// ISO currency codes mapping for key countries / exchanges
const CURRENCY_CODE_MAP = {
  'Germany': 'EUR', 'Deutschland': 'EUR',
  'France': 'EUR', 'Frankreich': 'EUR',
  'Italy': 'EUR', 'Italien': 'EUR',
  'Spain': 'EUR', 'Spanien': 'EUR',
  'Netherlands': 'EUR', 'Niederlande': 'EUR',
  'Belgium': 'EUR', 'Belgien': 'EUR',
  'Portugal': 'EUR',
  'Greece': 'EUR', 'Griechenland': 'EUR',
  'Ireland': 'EUR', 'Irland': 'EUR',
  'Finland': 'EUR', 'Finnland': 'EUR',
  'Austria': 'EUR', 'Österreich': 'EUR',
  'United States': 'USD', 'USA': 'USD', 'US': 'USD',
  'Canada': 'CAD', 'Kanada': 'CAD',
  'United Kingdom': 'GBP', 'UK': 'GBP', 'Großbritannien': 'GBP',
  'Switzerland': 'CHF', 'Schweiz': 'CHF',
  'Japan': 'JPY',
  'China': 'CNY',
  'India': 'INR', 'Indien': 'INR',
  'South Korea': 'KRW', 'Südkorea': 'KRW',
  'Australia': 'AUD', 'Australien': 'AUD',
  'New Zealand': 'NZD', 'Neuseeland': 'NZD',
  'Hong Kong': 'HKD'
};

// Börsen-Suffix zu Währung Mapping
const EXCHANGE_SUFFIX_MAP = {
  '.DE': 'EUR',    // Xetra (Frankfurt)
  '.F': 'EUR',     // Frankfurt
  '.DU': 'EUR',    // Düsseldorf
  '.MU': 'EUR',    // München
  '.BE': 'EUR',    // Berlin
  '.HM': 'EUR',    // Hamburg
  '.HA': 'EUR',    // Hannover
  '.STU': 'EUR',   // Stuttgart
  '.PA': 'EUR',    // Paris
  '.MI': 'EUR',    // Mailand
  '.AS': 'EUR',    // Amsterdam
  '.BR': 'EUR',    // Brüssel
  '.LS': 'EUR',    // Lissabon
  '.MC': 'EUR',    // Madrid
  '.L': 'GBP',     // London
  '.SW': 'CHF',    // Schweiz (SIX)
  '.VX': 'CHF',    // Schweiz (Virt-X)
  '.TO': 'CAD',    // Toronto
  '.V': 'CAD',     // TSX Venture
  '.AX': 'AUD',    // Australian Securities Exchange
  '.NZ': 'NZD',    // New Zealand Stock Exchange
  '.T': 'JPY',     // Tokyo
  '.HK': 'HKD',    // Hong Kong
  '.SS': 'CNY',    // Shanghai
  '.SZ': 'CNY',    // Shenzhen
  '.KS': 'KRW',    // Korea Stock Exchange
  '.BO': 'INR',    // Bombay Stock Exchange
  '.NS': 'INR',    // National Stock Exchange of India
  '.OL': 'NOK',    // Oslo
  '.ST': 'SEK',    // Stockholm
  '.CO': 'DKK',    // Copenhagen
};

// Map symbol fallback for backward compatibility (used by getCurrencyForStock)
const EXCHANGE_SUFFIX_SYMBOL_MAP = {
  '.DE': '€', '.F': '€', '.DU': '€', '.MU': '€', '.BE': '€', '.HM': '€', '.HA': '€', '.STU': '€', '.PA': '€', '.MI': '€', '.AS': '€', '.BR': '€', '.LS': '€', '.MC': '€',
  '.L': '£', '.SW': 'CHF', '.VX': 'CHF', '.TO': 'C$', '.V': 'C$', '.AX': 'A$', '.NZ': 'NZ$', '.T': '¥', '.HK': 'HK$', '.SS': '¥', '.SZ': '¥', '.KS': '₩', '.BO': '₹', '.NS': '₹', '.OL': 'kr', '.ST': 'kr', '.CO': 'kr'
};

/**
 * Ermittelt die Währung für eine Aktie basierend auf Land und Ticker-Symbol
 * @param {Object} stock - Das Stock-Objekt mit country und ticker_symbol
 * @returns {string} Das Währungssymbol (z.B. '$', '€', '£')
 */
export function getCurrencyForStock(stock) {
  if (!stock) return '$'; // Fallback zu USD

  // 1. Prüfe nach Land
  if (stock.country && CURRENCY_MAP[stock.country]) {
    return CURRENCY_MAP[stock.country];
  }

  // 2. Prüfe nach Ticker-Symbol Suffix (Börsen-Kürzel)
  if (stock.ticker_symbol) {
    const ticker = stock.ticker_symbol.toUpperCase();

    // Suche nach bekannten Börsen-Suffixen
    for (const suffix of Object.keys(EXCHANGE_SUFFIX_MAP)) {
        if (ticker.endsWith(suffix)) {
          // return symbol mapping for backward compatibility
          return EXCHANGE_SUFFIX_SYMBOL_MAP[suffix] || CURRENCY_MAP[stock.country] || '$';
        }
      }
  }

  // 3. Fallback zu USD (Standard für US-Aktien und unbekannte)
  return '$';
}

/**
 * Determine ISO currency code for stock (e.g., 'EUR', 'USD')
 * @param {Object} stock
 * @returns {string} ISO currency (defaults to 'USD')
 */
export function getCurrencyCodeForStock(stock) {
  if (!stock) return 'USD';

  // 1. country mapping
  if (stock.country && CURRENCY_CODE_MAP[stock.country]) return CURRENCY_CODE_MAP[stock.country];

  // 2. explicit currency code in stock object (common in extended data)
  if (stock.currency && typeof stock.currency === 'string' && /^[A-Za-z]{3}$/.test(stock.currency)) {
    return stock.currency.toUpperCase();
  }

  // 3. ticker suffix mapping
  if (stock.ticker_symbol) {
    const ticker = stock.ticker_symbol.toUpperCase();
    for (const [suffix, iso] of Object.entries(EXCHANGE_SUFFIX_MAP)) {
      if (ticker.endsWith(suffix)) return iso;
    }
  }

  // 4. exchange field heuristic
  if (stock.exchange && typeof stock.exchange === 'string') {
    const e = stock.exchange.toUpperCase();
    if (e.includes('DE') || e === 'XETRA' || e === 'FRA') return 'EUR';
    if (['NASDAQ','NMS','NYSE','AMEX','ARCA'].includes(e)) return 'USD';
  }

  return 'USD';
}

/**
 * Formatiert einen Preis mit der richtigen Währung
 * @param {number} value - Der Preis
 * @param {Object} stock - Das Stock-Objekt
 * @param {number} decimals - Anzahl Dezimalstellen (Standard: 2)
 * @returns {string} Formatierter Preis mit Währung (z.B. "$150.00", "€45.50")
 */
export function formatPrice(value, stock, decimals = 2) {
  if (value === null || value === undefined || isNaN(value)) return '-';
  decimals = Math.min(2, Math.max(0, decimals));

  // Leitindizes: Ticker beginnt mit '^' => Einheit Punkte, keine Währung
  const ticker = stock && stock.ticker_symbol ? String(stock.ticker_symbol).toUpperCase() : '';
  const isIndex = ticker.startsWith('^');
  if (isIndex) {
    try {
      const nf = new Intl.NumberFormat(DISPLAY_LOCALE, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
      return nf.format(Number(value)) + ' Punkte';
    } catch (e) {
      return formatDisplayNumber(value, decimals) + ' Punkte';
    }
  }

  // Determine ISO currency code and use Intl for German localization
  const iso = getCurrencyCodeForStock(stock);
  try {
    const nf = new Intl.NumberFormat(DISPLAY_LOCALE, { style: 'currency', currency: iso, minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    return nf.format(Number(value));
  } catch (e) {
    // Fallback: symbol based formatting
    const symbol = getCurrencyForStock(stock) || '$';
    const formattedValue = formatDisplayNumber(value, decimals);
    if (symbol === '€' || symbol === 'CHF' || symbol === 'kr') return `${formattedValue} ${symbol}`;
    return `${symbol}${formattedValue}`;
  }
}

// Re-export alert type functions from contracts for backward compatibility
export {
  getAlertTypesForStock,
  getAlertTypeLabel,
  getConditionLabel,
  getUnitForAlertType
} from '../contracts/alertTypes';
