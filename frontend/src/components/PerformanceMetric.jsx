import React from 'react';
import { formatPercent, formatSignedCurrency } from '../utils/formatting';

function PerformanceMetric({ label, data, hint, stock }) {
  const state = data ? data.direction : 'neutral';
  const appearance = state === 'positive' ? 'positive' : state === 'negative' ? 'negative' : 'neutral';

  return (
    <div className={`performance-metric performance-metric--${appearance}`}>
      <span className="performance-metric__label">{label}</span>
      <span className="performance-metric__value">{data ? formatPercent(data.percent) : '-'}</span>
      <span className="performance-metric__delta">{data ? formatSignedCurrency(data.amount, stock) : '-'}</span>
      {hint && <span className="performance-metric__hint">{hint}</span>}
    </div>
  );
}

export default PerformanceMetric;
