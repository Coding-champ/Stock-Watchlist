import React from 'react';
import MetricTooltip from '../MetricTooltip';
import {
  formatMetricNumber,
  getScoreClass,
  getScoreLabel,
  clampPercent
} from './metricFormatters';

const SCORE_CARDS = [
  {
    key: 'value_score',
    title: 'Value Score',
    description: 'Bewertet die Unterbewertung einer Aktie basierend auf KGV, KBV und anderen Faktoren.'
  },
  {
    key: 'quality_score',
    title: 'Quality Score',
    description: 'Misst die Qualität des Unternehmens anhand von ROE, Gewinnmargen und Verschuldung.'
  },
  {
    key: 'dividend_score',
    title: 'Dividend Score',
    description: 'Bewertet die Dividendenattraktivität basierend auf Rendite, Ausschüttungsquote und Nachhaltigkeit.'
  }
];

export function ValuationScoresSection({ valuationScores, animateReady }) {
  return (
    <div className="metrics-phase-section">
      <div className="phase-section-header phase-2">
        <span>VALUATION SCORES</span>
      </div>
      <div className="phase-section-body">
        <div className={`score-cards-container ${animateReady ? 'fade-in fade-in-delay' : ''}`}>
          {SCORE_CARDS.map((card) => {
            const score = valuationScores[card.key];
            const scoreClass = getScoreClass(score);
            return (
              <div key={card.key} className="score-card">
                <MetricTooltip
                  title={card.title}
                  value={`${formatMetricNumber(score, 1)}/100`}
                  description={card.description}
                  interpretation={[
                    { range: '80-100', label: 'Exzellent', isCurrent: score >= 80 },
                    { range: '60-79', label: 'Gut', isCurrent: score >= 60 && score < 80 },
                    { range: '40-59', label: 'Moderat', isCurrent: score >= 40 && score < 60 },
                    { range: '20-39', label: 'Schwach', isCurrent: score >= 20 && score < 40 },
                    { range: '0-19', label: 'Schlecht', isCurrent: score < 20 }
                  ]}
                >
                  <div className="score-card-title">{card.title}</div>
                </MetricTooltip>
                <div className="score-card-value">
                  {formatMetricNumber(score, 0)}
                  <span className="denominator">/100</span>
                </div>
                <div className="score-bar">
                  <div className={`score-bar-fill ${scoreClass}`} style={{ width: `${clampPercent(score)}%` }} />
                </div>
                <div className={`score-badge ${scoreClass}`}>{getScoreLabel(score)}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default ValuationScoresSection;
