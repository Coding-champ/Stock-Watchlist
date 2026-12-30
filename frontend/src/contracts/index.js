/**
 * Shared Contracts - Main Entry Point
 *
 * Single import point for all shared frontend contracts.
 *
 * Usage:
 * import {
 *   getAlertTypesForStock,
 *   getAlertTypeLabel,
 *   getConditionLabel,
 *   getUnitForAlertType,
 *   getObservationReasonOptions,
 *   getObservationReasonLabel,
 *   formatPrice,
 *   formatNumber,
 *   formatPercent,
 *   formatTime
 * } from '@/contracts';
 */

// Alert Types Contract
export * from './alertTypes';

// Observation Reasons Contract
export * from './observationReasons';

// Formatting Contract
export * from './formatting';
