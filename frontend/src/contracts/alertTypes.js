/**
 * Shared Alert Types Contract
 *
 * Single source of truth for all alert type definitions, labels, units,
 * conditions, and metadata used across the frontend.
 *
 * This replaces duplicate definitions in:
 * - AlertModal.js (getAlertTypes function)
 * - currencyUtils.js (getAlertTypesForStock, getAlertTypeLabel, getConditionLabel, getUnitForAlertType)
 * - AlertsView.js (inline label mappings)
 * - StockAlertPopover.jsx (imports from currencyUtils)
 */

import { getCurrencyForStock } from '../utils/currencyUtils';

/**
 * Core alert type definitions with all metadata
 * Each type defines:
 * - value: unique identifier (matches backend alert_type)
 * - label: human-readable German label
 * - unit: unit of measurement (currency symbol, %, x, Tage, Punkte, or empty)
 * - needsTimeframe: whether timeframe_days is required
 * - conditionOptions: available conditions for this alert type
 * - defaultCondition: default condition when type is selected
 * - defaultThreshold: default threshold value
 * - specialFlags: additional metadata (isComposite, isDivergence, isEarnings, etc.)
 */
export const ALERT_TYPE_DEFINITIONS = [
  {
    value: 'price',
    label: 'Preis',
    unit: (stock) => getCurrencyForStock(stock),
    needsTimeframe: false,
    conditionOptions: [
      { value: 'above', label: 'über' },
      { value: 'below', label: 'unter' },
      { value: 'equals', label: 'gleich' }
    ],
    defaultCondition: 'above',
    defaultThreshold: null,
    specialFlags: {}
  },
  {
    value: 'pe_ratio',
    label: 'KGV (P/E Ratio)',
    unit: '',
    needsTimeframe: false,
    conditionOptions: [
      { value: 'above', label: 'über' },
      { value: 'below', label: 'unter' },
      { value: 'equals', label: 'gleich' }
    ],
    defaultCondition: 'below',
    defaultThreshold: 15,
    specialFlags: {}
  },
  {
    value: 'rsi',
    label: 'RSI',
    unit: '',
    needsTimeframe: false,
    conditionOptions: [
      { value: 'above', label: 'über' },
      { value: 'below', label: 'unter' },
      { value: 'equals', label: 'gleich' }
    ],
    defaultCondition: 'above',
    defaultThreshold: 70,
    specialFlags: {}
  },
  {
    value: 'rsi_falls_below',
    label: 'RSI fällt unter Wert',
    unit: '',
    needsTimeframe: false,
    conditionOptions: [
      { value: 'falls_below', label: 'fällt unter' }
    ],
    defaultCondition: 'falls_below',
    defaultThreshold: 70,
    specialFlags: { isRsiFallsBelow: true, specialDescription: 'Alarm wird ausgelöst, wenn der RSI von einem höheren Wert unter den Schwellenwert fällt (z.B. von über 70 auf unter 70).' }
  },
  {
    value: 'volatility',
    label: 'Volatilität',
    unit: '%',
    needsTimeframe: false,
    conditionOptions: [
      { value: 'above', label: 'über' },
      { value: 'below', label: 'unter' },
      { value: 'equals', label: 'gleich' }
    ],
    defaultCondition: 'above',
    defaultThreshold: 30,
    specialFlags: {}
  },
  {
    value: 'price_change_percent',
    label: 'Prozentuale Preisänderung',
    unit: '%',
    needsTimeframe: true,
    conditionOptions: [
      { value: 'above', label: 'über' },
      { value: 'below', label: 'unter' },
      { value: 'equals', label: 'gleich' }
    ],
    defaultCondition: 'above',
    defaultThreshold: 5,
    specialFlags: {}
  },
  {
    value: 'ma_cross',
    label: 'Moving Average Cross (50/200)',
    unit: '',
    needsTimeframe: false,
    conditionOptions: [
      { value: 'cross_above', label: 'kreuzt nach oben (Golden Cross)' },
      { value: 'cross_below', label: 'kreuzt nach unten (Death Cross)' }
    ],
    defaultCondition: 'cross_above',
    defaultThreshold: 0,
    specialFlags: { hasSpecialConditions: true, specialInfo: 'Der Alarm wird ausgelöst, wenn die 50-Tage-Linie die 200-Tage-Linie kreuzt.' }
  },
  {
    value: 'volume_spike',
    label: 'Volumen-Spike',
    unit: 'x',
    needsTimeframe: false,
    conditionOptions: [
      { value: 'above', label: 'über' },
      { value: 'below', label: 'unter' },
      { value: 'equals', label: 'gleich' }
    ],
    defaultCondition: 'above',
    defaultThreshold: 2,
    specialFlags: {}
  },
  {
    value: 'earnings',
    label: 'Earnings-Termin',
    unit: 'Tage',
    needsTimeframe: true,
    conditionOptions: [
      { value: 'before', label: 'vor Earnings-Termin' }
    ],
    defaultCondition: 'before',
    defaultThreshold: 0,
    specialFlags: { isEarnings: true, earningsInfo: 'Sie werden benachrichtigt, wenn der nächste Earnings-Termin im gewählten Zeitraum liegt.' }
  },
  {
    value: 'rsi_bullish_divergence',
    label: '📈 RSI Bullish Divergence',
    unit: '',
    needsTimeframe: false,
    conditionOptions: [
      { value: 'detected', label: 'erkannt' }
    ],
    defaultCondition: 'detected',
    defaultThreshold: 0,
    specialFlags: { isDivergence: true, specialDescription: 'Erkennt bullish RSI-Divergenzen automatisch' }
  },
  {
    value: 'rsi_bearish_divergence',
    label: '📉 RSI Bearish Divergence',
    unit: '',
    needsTimeframe: false,
    conditionOptions: [
      { value: 'detected', label: 'erkannt' }
    ],
    defaultCondition: 'detected',
    defaultThreshold: 0,
    specialFlags: { isDivergence: true, specialDescription: 'Erkennt bearish RSI-Divergenzen automatisch' }
  },
  {
    value: 'macd_bullish_divergence',
    label: '📈 MACD Bullish Divergence',
    unit: '',
    needsTimeframe: false,
    conditionOptions: [
      { value: 'detected', label: 'erkannt' }
    ],
    defaultCondition: 'detected',
    defaultThreshold: 0,
    specialFlags: { isDivergence: true, specialDescription: 'Erkennt bullish MACD-Divergenzen automatisch' }
  },
  {
    value: 'macd_bearish_divergence',
    label: '📉 MACD Bearish Divergence',
    unit: '',
    needsTimeframe: false,
    conditionOptions: [
      { value: 'detected', label: 'erkannt' }
    ],
    defaultCondition: 'detected',
    defaultThreshold: 0,
    specialFlags: { isDivergence: true, specialDescription: 'Erkennt bearish MACD-Divergenzen automatisch' }
  },
  {
    value: 'composite',
    label: 'Composite (UND-Verknüpfung)',
    unit: '',
    needsTimeframe: false,
    conditionOptions: [
      { value: 'above', label: 'über' },
      { value: 'below', label: 'unter' },
      { value: 'equals', label: 'gleich' }
    ],
    defaultCondition: 'above',
    defaultThreshold: 0,
    specialFlags: { isComposite: true, compositeInfo: 'Diese Funktion ist noch in Entwicklung. Erstellen Sie mehrere einzelne Alarme als Workaround.' }
  }
];

/**
 * Timeframe options for percentage change alerts
 */
export const TIMEFRAME_OPTIONS = [
  { value: 1, label: '1 Tag' },
  { value: 5, label: '5 Tage' },
  { value: 7, label: '1 Woche' },
  { value: 30, label: '1 Monat' }
];

/**
 * Timeframe options for earnings alerts (days before)
 */
export const EARNINGS_TIMEFRAME_OPTIONS = [
  { value: 1, label: '1 Tag vorher' },
  { value: 3, label: '3 Tage vorher' },
  { value: 7, label: '1 Woche vorher' },
  { value: 14, label: '2 Wochen vorher' }
];

/**
 * Get alert type definition by value
 * @param {string} value - Alert type value
 * @returns {Object|null} Alert type definition or null if not found
 */
export function getAlertTypeDefinition(value) {
  return ALERT_TYPE_DEFINITIONS.find(def => def.value === value) || null;
}

/**
 * Get all alert types formatted for a specific stock (with resolved currency unit)
 * @param {Object} stock - Stock object with ticker_symbol and country
 * @returns {Array} Array of alert types with resolved units
 */
export function getAlertTypesForStock(stock) {
  const ticker = stock && stock.ticker_symbol ? String(stock.ticker_symbol).toUpperCase() : '';
  const isIndex = ticker.startsWith('^');

  return ALERT_TYPE_DEFINITIONS.map(def => ({
    ...def,
    unit: typeof def.unit === 'function' ? def.unit(stock) : (isIndex && def.value === 'price' ? 'Punkte' : def.unit)
  }));
}

/**
 * Get human-readable label for alert type
 * @param {string} alertType - Alert type value
 * @returns {string} Human-readable label
 */
export function getAlertTypeLabel(alertType) {
  const def = getAlertTypeDefinition(alertType);
  return def ? def.label : alertType;
}

/**
 * Get human-readable label for condition
 * @param {string} condition - Condition value
 * @returns {string} Human-readable label
 */
export function getConditionLabel(condition) {
  const labels = {
    'above': 'über',
    'below': 'unter',
    'equals': 'gleich',
    'cross_above': 'kreuzt nach oben',
    'cross_below': 'kreuzt nach unten',
    'before': 'vor',
    'falls_below': 'fällt unter',
    'detected': 'erkannt'
  };
  return labels[condition] || condition;
}

/**
 * Get unit for alert type (resolved for specific stock)
 * @param {string} alertType - Alert type value
 * @param {Object} stock - Stock object
 * @returns {string} Unit string
 */
export function getUnitForAlertType(alertType, stock) {
  const def = getAlertTypeDefinition(alertType);
  if (!def) return '';

  const ticker = stock && stock.ticker_symbol ? String(stock.ticker_symbol).toUpperCase() : '';
  const isIndex = ticker.startsWith('^');

  if (typeof def.unit === 'function') {
    return isIndex && alertType === 'price' ? 'Punkte' : def.unit(stock);
  }
  return def.unit;
}

/**
 * Get available conditions for an alert type
 * @param {string} alertType - Alert type value
 * @returns {Array} Array of condition options
 */
export function getConditionsForAlertType(alertType) {
  const def = getAlertTypeDefinition(alertType);
  return def ? def.conditionOptions : [];
}

/**
 * Get default condition for an alert type
 * @param {string} alertType - Alert type value
 * @returns {string} Default condition value
 */
export function getDefaultCondition(alertType) {
  const def = getAlertTypeDefinition(alertType);
  return def ? def.defaultCondition : 'above';
}

/**
 * Get default threshold for an alert type
 * @param {string} alertType - Alert type value
 * @returns {number|null} Default threshold value
 */
export function getDefaultThreshold(alertType) {
  const def = getAlertTypeDefinition(alertType);
  return def ? def.defaultThreshold : null;
}

/**
 * Check if alert type needs timeframe
 * @param {string} alertType - Alert type value
 * @returns {boolean}
 */
export function alertTypeNeedsTimeframe(alertType) {
  const def = getAlertTypeDefinition(alertType);
  return def ? def.needsTimeframe : false;
}

/**
 * Check if alert type has special conditions (MA Cross)
 * @param {string} alertType - Alert type value
 * @returns {boolean}
 */
export function alertTypeHasSpecialConditions(alertType) {
  const def = getAlertTypeDefinition(alertType);
  return def ? def.specialFlags.hasSpecialConditions === true : false;
}

/**
 * Check if alert type is earnings alert
 * @param {string} alertType - Alert type value
 * @returns {boolean}
 */
export function alertTypeIsEarnings(alertType) {
  const def = getAlertTypeDefinition(alertType);
  return def ? def.specialFlags.isEarnings === true : false;
}

/**
 * Check if alert type is divergence alert
 * @param {string} alertType - Alert type value
 * @returns {boolean}
 */
export function alertTypeIsDivergence(alertType) {
  const def = getAlertTypeDefinition(alertType);
  return def ? def.specialFlags.isDivergence === true : false;
}

/**
 * Check if alert type is RSI falls below
 * @param {string} alertType - Alert type value
 * @returns {boolean}
 */
export function alertTypeIsRsiFallsBelow(alertType) {
  const def = getAlertTypeDefinition(alertType);
  return def ? def.specialFlags.isRsiFallsBelow === true : false;
}

/**
 * Check if alert type is composite
 * @param {string} alertType - Alert type value
 * @returns {boolean}
 */
export function alertTypeIsComposite(alertType) {
  const def = getAlertTypeDefinition(alertType);
  return def ? def.specialFlags.isComposite === true : false;
}

/**
 * Get special description for divergence/RSI falls below alerts
 * @param {string} alertType - Alert type value
 * @returns {string|null}
 */
export function getSpecialDescription(alertType) {
  const def = getAlertTypeDefinition(alertType);
  return def ? def.specialFlags.specialDescription || null : null;
}

/**
 * Get special info for MA Cross
 * @param {string} alertType - Alert type value
 * @returns {string|null}
 */
export function getSpecialInfo(alertType) {
  const def = getAlertTypeDefinition(alertType);
  return def ? def.specialFlags.specialInfo || null : null;
}

/**
 * Get earnings info
 * @param {string} alertType - Alert type value
 * @returns {string|null}
 */
export function getEarningsInfo(alertType) {
  const def = getAlertTypeDefinition(alertType);
  return def ? def.specialFlags.earningsInfo || null : null;
}

/**
 * Get composite info
 * @param {string} alertType - Alert type value
 * @returns {string|null}
 */
export function getCompositeInfo(alertType) {
  const def = getAlertTypeDefinition(alertType);
  return def ? def.specialFlags.compositeInfo || null : null;
}

/**
 * Get timeframe options for alert type
 * @param {string} alertType - Alert type value
 * @returns {Array} Timeframe options
 */
export function getTimeframeOptions(alertType) {
  if (alertTypeIsEarnings(alertType)) {
    return EARNINGS_TIMEFRAME_OPTIONS;
  }
  return TIMEFRAME_OPTIONS;
}
