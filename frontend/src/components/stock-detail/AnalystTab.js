import React from 'react';
import PropTypes from 'prop-types';
import { useQuery } from '@tanstack/react-query';
import { apiJson } from '../../hooks/useApiQuery';
import { queryKeys } from '../../utils/queryKeys';
import styles from './AnalystTab.module.css';
import '../../styles/skeletons.css';

const RATING_SEGMENTS = [
  { key: 'strong_buy', label: 'Strong Buy', barClass: styles.barStrongBuy },
  { key: 'buy', label: 'Buy', barClass: styles.barBuy },
  { key: 'hold', label: 'Hold', barClass: styles.barHold },
  { key: 'sell', label: 'Sell', barClass: styles.barSell },
  { key: 'strong_sell', label: 'Strong Sell', barClass: styles.barStrongSell },
];

function getRatingModifier(rating) {
  const normalized = (rating || '').toLowerCase();
  if (normalized.includes('buy')) return styles.ratingBuy;
  if (normalized.includes('hold')) return styles.ratingHold;
  if (normalized.includes('sell')) return styles.ratingSell;
  return '';
}

function AnalystTab({ stockId }) {
  const { data: analystData, isLoading, error } = useQuery({
    queryKey: queryKeys.stocks.analyst(stockId),
    queryFn: ({ signal }) => apiJson(`/stocks/${stockId}/analyst-ratings`, { signal }),
    enabled: Boolean(stockId),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false
  });

  const latestDateFormatted = (() => {
    const rawDate = analystData?.recommendations?.latest_date;
    if (!rawDate || rawDate === '1970-01-01') return null;
    const dateObj = new Date(rawDate);
    if (Number.isNaN(dateObj.getTime())) return null;
    return `Stand: ${dateObj.toLocaleDateString('de-DE')}`;
  })();

  const numAnalysts = analystData?.price_targets?.num_analysts || 0;

  return (
    <div className={styles.analystTab}>
      {isLoading ? (
        <div className="loading">Lade Analystendaten...</div>
      ) : error ? (
        <div className="error">Fehler beim Laden der Analystendaten</div>
      ) : analystData ? (
        <>
          {analystData.price_targets && (
            <div className={styles.cards}>
              <div className={`${styles.card} ${styles.cardCurrent}`}>
                <div className={styles.cardTitle}>Aktueller Kurs</div>
                <div className={styles.cardValue}>{analystData.price_targets.current_price} €</div>
              </div>
              <div className={`${styles.card} ${styles.cardMean}`}>
                <div className={styles.cardTitle}>Ø Kursziel</div>
                <div className={styles.cardValue}>{analystData.price_targets.target_mean} €</div>
                <div
                  className={`${styles.cardPotential} ${
                    analystData.price_targets.upside_mean >= 0
                      ? styles.potentialPositive
                      : styles.potentialNegative
                  }`}
                >
                  {analystData.price_targets.upside_mean >= 0 ? '+' : ''}
                  {analystData.price_targets.upside_mean}% Potential
                </div>
              </div>
              <div className={`${styles.card} ${styles.cardHigh}`}>
                <div className={styles.cardTitle}>Höchstes Ziel</div>
                <div className={styles.cardValue}>{analystData.price_targets.target_high} €</div>
                <div className={`${styles.cardPotential} ${styles.potentialBrand}`}>
                  +{analystData.price_targets.upside_high}% Potential
                </div>
              </div>
              <div className={`${styles.card} ${styles.cardLow}`}>
                <div className={styles.cardTitle}>Niedrigstes Ziel</div>
                <div className={styles.cardValue}>{analystData.price_targets.target_low} €</div>
                <div className={`${styles.cardPotential} ${styles.potentialNegative}`}>
                  {analystData.price_targets.upside_low}% Potential
                </div>
              </div>
              <div className={`${styles.card} ${styles.cardSpread}`}>
                <div className={styles.cardTitle}>Spread</div>
                <div className={styles.cardValue}>{analystData.price_targets.target_spread} €</div>
                <div className={styles.cardMeta}>{analystData.price_targets.target_spread_pct}%</div>
              </div>
              <div className={styles.card}>
                <div className={styles.cardTitle}>Anzahl Analysten</div>
                <div className={styles.cardValue}>{numAnalysts}</div>
              </div>
            </div>
          )}

          {analystData.recommendations?.current && (
            <div className={styles.recommendations}>
              <div className={styles.recommendationsHeader}>
                <div
                  className={`${styles.rating} ${getRatingModifier(
                    analystData.recommendations.current.consensus_rating
                  )}`}
                >
                  {analystData.recommendations.current.consensus_rating}
                </div>
                <div className={styles.score}>
                  Score: <strong>{analystData.recommendations.current.consensus_score}</strong>/5.0
                </div>
                <div className={styles.meta}>
                  <span>
                    <strong>{numAnalysts}</strong> Analysten
                  </span>
                </div>
              </div>

              <div className={styles.barList}>
                {RATING_SEGMENTS.map((seg) => {
                  const value = Number(analystData.recommendations.current[seg.key] || 0);
                  const pct = numAnalysts > 0 ? Math.round((value / numAnalysts) * 100) : 0;
                  return (
                    <div key={seg.label} className={styles.barRow}>
                      <div className={styles.barLabel}>{seg.label}</div>
                      <div className={styles.barTrack}>
                        <div className={`${styles.barFill} ${seg.barClass}`} style={{ width: `${pct}%` }}>
                          {value > 0 && <span className={styles.barValue}>{value}</span>}
                        </div>
                      </div>
                      <div className={styles.barPercent}>{pct}%</div>
                    </div>
                  );
                })}
              </div>

              <div className={styles.revisions}>
                <span className={`${styles.revisionBox} ${styles.revisionBlue}`}>
                  Revisionen (1 Monat): <strong>{analystData.recommendations.revisions_1m}</strong>
                </span>
                <span className={`${styles.revisionBox} ${styles.revisionPurple}`}>
                  Revisionen (3 Monate): <strong>{analystData.recommendations.revisions_3m}</strong>
                </span>
              </div>

              {latestDateFormatted && (
                <div className={`${styles.revisionBox} ${styles.revisionGray}`}>
                  {latestDateFormatted}
                </div>
              )}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}

AnalystTab.propTypes = {
  stockId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
};

export default AnalystTab;
