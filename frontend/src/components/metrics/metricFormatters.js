import { formatDisplayNumber } from '../../utils/numberFormatting';

export function formatMetricNumber(value, decimals = 2, suffix = '') {
  if (value === null || value === undefined) return '-';
  if (typeof value === 'number') {
    return formatDisplayNumber(value, decimals) + suffix;
  }
  return '-';
}

export function getScoreClass(score) {
  if (score >= 80) return 'excellent';
  if (score >= 60) return 'good';
  if (score >= 40) return 'moderate';
  if (score >= 20) return 'poor';
  return 'bad';
}

export function getScoreLabel(score) {
  if (score >= 80) return 'Exzellent 🟢';
  if (score >= 60) return 'Gut 🟢';
  if (score >= 40) return 'Moderat 🟡';
  if (score >= 20) return 'Schwach 🟠';
  return 'Schlecht 🔴';
}

export function getTrendIcon(value, threshold = 0) {
  if (value === null || value === undefined) return '→';
  if (value > threshold) return '📈';
  if (value < threshold) return '📉';
  return '→';
}

export function clampPercent(val) {
  return Math.max(0, Math.min(100, Number(val) || 0));
}

export function getRiskRatingLabel(rating) {
  const labels = {
    low: 'Niedrig',
    moderate: 'Moderat',
    high: 'Hoch',
    very_high: 'Sehr Hoch'
  };
  return labels[rating] || rating;
}

export function formatTimeAgo(date) {
  if (!date) return '';
  const seconds = Math.floor((new Date() - date) / 1000);
  if (seconds < 60) return 'gerade eben';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `vor ${minutes} Min.`;
  const hours = Math.floor(minutes / 60);
  return `vor ${hours} Std.`;
}
