/**
 * Shared Observation Reasons Contract
 *
 * Single source of truth for observation reason definitions used across the frontend.
 *
 * This replaces duplicate definitions in:
 * - ObservationFields.js (OBSERVATION_REASON_OPTIONS)
 * - stockTable.js (OBSERVATION_REASON_LABELS)
 * - Various components that import from these files
 */

export const OBSERVATION_REASON_DEFINITIONS = [
  {
    value: 'chart_technical',
    label: 'Charttechnische Indikatoren'
  },
  {
    value: 'earnings',
    label: 'Earnings Berichte'
  },
  {
    value: 'fundamentals',
    label: 'Fundamentaldaten'
  },
  {
    value: 'company',
    label: 'Unternehmensdaten'
  },
  {
    value: 'industry',
    label: 'Branchendaten'
  },
  {
    value: 'economics',
    label: 'Wirtschaftsdaten'
  }
];

/**
 * Get all observation reason options for dropdowns
 * @returns {Array} Array of {value, label} objects
 */
export function getObservationReasonOptions() {
  return OBSERVATION_REASON_DEFINITIONS.map(def => ({
    value: def.value,
    label: def.label
  }));
}

/**
 * Get label for observation reason value
 * @param {string} value - Observation reason value
 * @returns {string} Human-readable label or the value itself if not found
 */
export function getObservationReasonLabel(value) {
  const def = OBSERVATION_REASON_DEFINITIONS.find(d => d.value === value);
  return def ? def.label : value;
}

/**
 * Get labels for multiple observation reason values
 * @param {Array<string>} values - Array of observation reason values
 * @returns {Array<string>} Array of human-readable labels
 */
export function getObservationReasonLabels(values) {
  if (!Array.isArray(values)) return [];
  return values.map(v => getObservationReasonLabel(v));
}

/**
 * Get object mapping values to labels (for backward compatibility)
 * @returns {Object} Object with value keys and label values
 */
export function getObservationReasonLabelMap() {
  return OBSERVATION_REASON_DEFINITIONS.reduce((acc, def) => {
    acc[def.value] = def.label;
    return acc;
  }, {});
}

/**
 * Validate observation reason values
 * @param {Array<string>} values - Array of observation reason values to validate
 * @returns {Array<string>} Array of valid values (invalid ones filtered out)
 */
export function validateObservationReasons(values) {
  if (!Array.isArray(values)) return [];
  const validValues = new Set(OBSERVATION_REASON_DEFINITIONS.map(d => d.value));
  return values.filter(v => validValues.has(v));
}
