import React from 'react';
import {
  INVESTMENT_CHECK_STEPS,
  useInvestmentCheck,
} from '../../hooks/useInvestmentCheck';
import {
  formatMetricValue,
} from '../../utils/numberFormatting';
import styles from './InvestmentCheckView.module.css';

function statusLabel(status) {
  return status === 'not_evaluated' ? 'Nicht bewertet' : status;
}

function formatDataLabel(key) {
  return key
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function DataList({ data }) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return <p className={styles.muted}>Keine Daten verfügbar.</p>;
  }
  const entries = Object.entries(data).filter(([, value]) => value !== null && value !== undefined && typeof value !== 'object');
  if (!entries.length) return <p className={styles.muted}>Keine Daten verfügbar.</p>;
  return (
    <dl className={styles.dataList}>
      {entries.map(([key, value]) => (
        <div key={key}>
          <dt>{formatDataLabel(key)}</dt>
          <dd>{formatMetricValue(key, value)}</dd>
        </div>
      ))}
    </dl>
  );
}

function StepContent({ step, result, identifier, setIdentifier, quantity, setQuantity, onSubmit, loading }) {
  if (step.key === 'input') {
    return (
      <form className={styles.inputForm} onSubmit={onSubmit}>
        <p>Gib ein Wertpapier und die geplante Stückzahl für die hypothetische Prüfung ein.</p>
        <label>
          Symbol oder ISIN
          <input value={identifier} onChange={(event) => setIdentifier(event.target.value)} placeholder="z. B. AAPL oder US0378331005" required />
        </label>
        <label>
          Zu kaufende Stückzahl
          <input type="number" min="0.0001" step="any" value={quantity} onChange={(event) => setQuantity(event.target.value)} required />
        </label>
        <button className={`${styles.button} ${styles.buttonPrimary}`} type="submit" disabled={loading}>
          {loading ? 'Wird berechnet...' : 'Check starten'}
        </button>
      </form>
    );
  }

  if (!result) return <p className={styles.muted}>Noch keine Prüfung gestartet.</p>;
  const stepData = result.steps?.[step.key];
  if (step.key === 'result') {
    return (
      <div className={styles.resultList}>
        {INVESTMENT_CHECK_STEPS.slice(1, -1).map((item) => {
          const itemResult = result.steps?.[item.key];
          return (
            <div className={styles.resultRow} key={item.key}>
              <span>{item.label}</span>
              <strong className={`${styles.status} ${styles.statusNeutral}`}>
                {statusLabel(itemResult?.status || 'not_evaluated')}
              </strong>
            </div>
          );
        })}
        <p className={styles.muted}>{result.result?.reason}</p>
      </div>
    );
  }

  return (
    <div className={styles.stepContent}>
      <div className={styles.statusLine}>
        <span>Status</span>
        <strong className={`${styles.status} ${styles.statusNeutral}`}>
          {statusLabel(stepData?.status || 'not_evaluated')}
        </strong>
      </div>
      <DataList data={stepData?.data || stepData} />
      {stepData?.pending_thresholds?.length > 0 && (
        <p className={styles.muted}>
          Kriterien werden angezeigt. Schwellenwerte folgen später: {stepData.pending_thresholds.join(', ')}.
        </p>
      )}
    </div>
  );
}

function InvestmentCheckView({ showToast, initialIdentifier = '', onOpenPortfolio }) {
  const check = useInvestmentCheck({ showToast, initialIdentifier });
  const step = INVESTMENT_CHECK_STEPS[check.currentStep];
  const isInput = check.currentStep === 0;
  const isResult = check.currentStep === INVESTMENT_CHECK_STEPS.length - 1;

  if (check.portfolioLoading) {
    return <div className={`panel ${styles.gate}`}>Portfolio-Status wird geprüft...</div>;
  }

  if (!check.hasPortfolioHoldings) {
    return (
      <main className={styles.root}>
        <section className={`${styles.shell} ${styles.gate}`}>
          <div className={styles.eyebrow}>Investitions-Check</div>
          <h2>Zuerst Bestand anlegen</h2>
          <p>Der Investitions-Check startet, sobald mindestens eine Position in deinem Portfolio vorhanden ist.</p>
          <button className={`${styles.button} ${styles.buttonPrimary}`} type="button" onClick={onOpenPortfolio}>
            Zum Portfolio
          </button>
        </section>
      </main>
    );
  }

  const submitInput = async (event) => {
    event.preventDefault();
    await check.runCheck();
  };

  return (
    <main className={styles.root}>
      <section className={styles.shell}>
        <header className={styles.header}>
          <div>
            <div className={styles.eyebrow}>Analyse</div>
            <h2>Investitions-Check</h2>
          </div>
          <button className={styles.resetButton} type="button" onClick={check.reset}>Neu starten</button>
        </header>

        <nav className={styles.stepper} aria-label="Investitions-Check Fortschritt">
          {INVESTMENT_CHECK_STEPS.map((item, index) => {
            const visible = index === check.currentStep || index === check.currentStep - 1 || index === check.currentStep + 1;
            const completed = index < check.currentStep;
            return (
              <React.Fragment key={item.key}>
                {index > 0 && (
                  <span
                    className={`${styles.connector} ${completed ? styles.connectorComplete : ''}`}
                    aria-hidden="true"
                  >
                    ••••
                  </span>
                )}
                <button
                  type="button"
                  className={`${styles.step} ${visible ? styles.isVisible : styles.isCompact} ${index === check.currentStep ? styles.isCurrent : ''} ${completed ? styles.isComplete : ''}`}
                  onClick={() => visible && check.setCurrentStep(index)}
                  aria-current={index === check.currentStep ? 'step' : undefined}
                  aria-label={`${item.label}, Schritt ${index + 1} von ${INVESTMENT_CHECK_STEPS.length}`}
                >
                  <span className={styles.circle}>{completed ? '✓' : index + 1}</span>
                  {visible && <span className={styles.label}>{item.label}</span>}
                </button>
              </React.Fragment>
            );
          })}
        </nav>

        <div className={styles.progress}>{check.currentStep + 1}/{INVESTMENT_CHECK_STEPS.length}</div>
        {check.result?.data_quality?.price?.is_stale && (
          <div className={styles.freshnessWarning} role="status">
            Kursdaten sind {check.result.data_quality.price.status === 'missing' ? 'nicht vorhanden' : 'veraltet'}.
            Ergebnisse mit diesen Daten sind nur eingeschränkt aussagekräftig.
          </div>
        )}
        {check.result?.step_errors && Object.keys(check.result.step_errors).length > 0 && (
          <div className={styles.errorWarning} role="alert">
            Einige Stationen konnten nicht vollständig berechnet werden. Die betroffenen Daten sind nicht bewertet.
          </div>
        )}
        <article className={styles.card}>
          <div className={styles.cardHeading}>
            <h3>{step.title}</h3>
            {!isInput && check.result?.input?.ticker_symbol && <span>{check.result.input.ticker_symbol}</span>}
          </div>
          <StepContent
            step={step}
            result={check.result}
            identifier={check.identifier}
            setIdentifier={check.setIdentifier}
            quantity={check.quantity}
            setQuantity={check.setQuantity}
            onSubmit={submitInput}
            loading={check.loading}
          />
        </article>

        {!isInput && (
          <div className={styles.actions}>
            <button type="button" className={styles.button} onClick={check.goBack}>Zurück</button>
            {!isResult && <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} onClick={check.goNext}>Weiter</button>}
          </div>
        )}
      </section>
    </main>
  );
}

export default InvestmentCheckView;
