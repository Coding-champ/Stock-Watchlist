/**
 * Constants for StockTable component
 */

// Sparkline configuration
export const SPARKLINE_POINT_LIMIT = 90;

// Performance sort keys
export const PERFORMANCE_SORT_KEYS = {
  CURRENT: 'current_performance',
  WATCHLIST: 'watchlist_performance',
  WEEK: 'week_performance'
};

// Observation reason labels (German) - from shared contract
import { getObservationReasonLabelMap } from '../contracts/observationReasons';
export const OBSERVATION_REASON_LABELS = getObservationReasonLabelMap();
