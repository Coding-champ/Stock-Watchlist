import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiJson } from '../../hooks/useApiQuery';
import { queryKeys } from '../../utils/queryKeys';
import { useUI } from '../../context/UIContext';
import { DISPLAY_DECIMAL_PLACES, DISPLAY_LOCALE, formatDisplayNumber } from '../../utils/numberFormatting';
import styles from './PortfolioView.module.css';

const createEmptyForm = () => ({
  identifier: '',
  quantity: '',
  purchase_price: '',
  purchase_date: new Date().toISOString().slice(0, 10),
});

function formatValue(value, currency) {
  if (value === null || value === undefined) return '-';
  try {
    return new Intl.NumberFormat(DISPLAY_LOCALE, {
      style: 'currency',
      currency: currency || 'USD',
      minimumFractionDigits: DISPLAY_DECIMAL_PLACES,
      maximumFractionDigits: DISPLAY_DECIMAL_PLACES,
    }).format(value);
  } catch {
    return `${formatDisplayNumber(value)} ${currency || ''}`.trim();
  }
}

function formatQuantity(value) {
  return formatDisplayNumber(value);
}

function PortfolioView({ showToast: propShowToast, onOpenStock, onOpenInvestmentCheck }) {
  const ui = useUI();
  const notify = propShowToast || ui.showToast;
  const queryClient = useQueryClient();

  const [form, setForm] = useState(createEmptyForm);
  const [buyingHolding, setBuyingHolding] = useState(null);
  const [buyForm, setBuyForm] = useState({ quantity: '', purchase_price: '' });

  const portfolioQuery = useQuery({
    queryKey: queryKeys.portfolio.detail(),
    queryFn: ({ signal }) => apiJson('/portfolio', { signal }),

    staleTime: 30 * 1000,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (portfolioQuery.error) {
      console.error('Error loading portfolio:', portfolioQuery.error);
      notify('Portfolio konnte nicht geladen werden', 'error');
    }
  }, [portfolioQuery.error, notify]);

  const createHoldingMutation = useMutation({
    mutationFn: (payload) =>
      apiJson('/portfolio/holdings', {
        method: 'POST',
        body: payload,
      }),

    onSuccess: () => {
      setForm(createEmptyForm());
      notify('Position im Portfolio gespeichert', 'success');
      queryClient.invalidateQueries({ queryKey: queryKeys.portfolio.detail() });
    },

    onError: (error) => {
      console.error('Error creating portfolio holding:', error);
      notify(error.message || 'Position konnte nicht gespeichert werden', 'error');
    }
  });

  const buyHoldingMutation = useMutation({
    mutationFn: ({ holdingId, payload }) =>
      apiJson(`/portfolio/holdings/${holdingId}/buy`, {
        method: 'POST',
        body: payload,
      }),

    onSuccess: () => {
      setBuyingHolding(null);
      setBuyForm({ quantity: '', purchase_price: '' });
      notify('Nachkauf gespeichert und Einstand gewichtet gemittelt', 'success');
      queryClient.invalidateQueries({ queryKey: queryKeys.portfolio.detail() });
    },

    onError: (error) => {
      console.error('Error buying portfolio holding:', error);
      notify(error.message || 'Nachkauf konnte nicht gespeichert werden', 'error');
    }
  });

  const deleteHoldingMutation = useMutation({
    mutationFn: (holdingId) =>
      apiJson(`/portfolio/holdings/${holdingId}`, {
        method: 'DELETE',
      }),

    onSuccess: () => {
      notify('Position gelöscht', 'success');
      queryClient.invalidateQueries({ queryKey: queryKeys.portfolio.detail() });
    },

    onError: (error) => {
      console.error('Error deleting portfolio holding:', error);
      notify(error.message || 'Position konnte nicht gelöscht werden', 'error');
    }
  });

  const portfolio = portfolioQuery.data || null;
  const loading = portfolioQuery.isLoading;
  const saving = createHoldingMutation.isPending || buyHoldingMutation.isPending;

  const submit = (event) => {
    event.preventDefault();
    createHoldingMutation.mutate({
      ...form,
      quantity: Number(form.quantity),
      purchase_price: Number(form.purchase_price),
    });
  };

  const submitBuy = (event) => {
    event.preventDefault();
    if (!buyingHolding) return;
    buyHoldingMutation.mutate({
      holdingId: buyingHolding.id,
      payload: {
        quantity: Number(buyForm.quantity),
        purchase_price: Number(buyForm.purchase_price),
      },
    });
  };

  const deleteHolding = async (holding) => {
    const confirmed = await ui.confirm({
      title: 'Position löschen?',
      message: `${holding.ticker_symbol} vollständig aus dem Portfolio löschen?`,
      note: 'Diese Aktion kann nicht rückgängig gemacht werden.',
      confirmLabel: 'Löschen',
      confirmVariant: 'danger',
    });
    if (!confirmed) return;
    deleteHoldingMutation.mutate(holding.id);
  };

  const updateForm = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  if (loading && !portfolio) {
    return <div className={`panel ${styles.loadingState}`}>Portfolio wird geladen...</div>;
  }

  return (
    <main className={styles.portfolioView}>
      <section className="panel">
        <div className={styles.header}>
          <div className="panel__title-group">
            <div className="panel__eyebrow">Bestand</div>
            <div className="panel__title">{portfolio?.name || 'Mein Portfolio'}</div>
            <div className="panel__subtitle">Positionen verwalten und Nachkäufe zum Einstand hinzufügen.</div>
          </div>
          <div className={styles.totalBadge}>
            <span>Gesamtwert</span>
            <strong>{formatValue(portfolio?.total_value)}</strong>
          </div>
        </div>

        <form className={styles.form} onSubmit={submit}>
          <label>
            Ticker oder ISIN
            <input name="identifier" value={form.identifier} onChange={updateForm} required />
          </label>
          <label>
            Stückzahl
            <input name="quantity" type="number" min="0.0001" step="any" value={form.quantity} onChange={updateForm} required />
          </label>
          <label>
            Kaufkurs
            <input name="purchase_price" type="number" min="0.0001" step="any" value={form.purchase_price} onChange={updateForm} required />
          </label>
          <label>
            Kaufdatum
            <input name="purchase_date" type="date" value={form.purchase_date} onChange={updateForm} required />
          </label>
          <button className={`${styles.button} ${styles.buttonPrimary}`} type="submit" disabled={saving}>Position anlegen</button>
        </form>

        {portfolio?.has_mixed_currencies && (
          <div className={styles.warning} role="note">{portfolio.currency_warning}</div>
        )}

        {portfolio?.holdings?.length ? (
          <div className={`scroll-shadow ${styles.tableWrap}`}>
            <table className={`table ${styles.table}`}>
              <thead>
                <tr>
                  <th>Aktie</th>
                  <th>Stück</th>
                  <th>Einstand</th>
                  <th>Aktuell</th>
                  <th>Wert</th>
                  <th>GuV</th>
                  <th aria-label="Aktionen" />
                </tr>
              </thead>
              <tbody>
                {portfolio.holdings.map((holding) => (
                  <tr key={holding.id}>
                    <td>
                      <button
                        type="button"
                        className={styles.stockButton}
                        onClick={() => onOpenStock?.({ id: holding.stock_id, ticker_symbol: holding.ticker_symbol, name: holding.name, isin: holding.isin })}
                      >
                        <strong>{holding.ticker_symbol}</strong>
                        <span>{holding.name}</span>
                      </button>
                    </td>
                    <td className={styles.numericCell}>{formatQuantity(holding.quantity)}</td>
                    <td className={styles.numericCell}>{formatValue(holding.purchase_price, holding.currency)}</td>
                    <td className={styles.numericCell}>{formatValue(holding.current_price, holding.currency)}</td>
                    <td className={styles.numericCell}>{formatValue(holding.market_value, holding.currency)}</td>
                    <td className={holding.profit_loss >= 0 ? styles.positive : styles.negative}>
                      {formatValue(holding.profit_loss, holding.currency)}
                      <small>{holding.profit_loss_percent === null ? '-' : `${formatDisplayNumber(holding.profit_loss_percent)} %`}</small>
                    </td>
                    <td className={styles.actionsCell}>
                      {buyingHolding?.id === holding.id ? (
                        <form className={styles.buyForm} onSubmit={submitBuy}>
                          <input aria-label="Nachkauf Stückzahl" type="number" min="0.0001" step="any" placeholder="Stück" value={buyForm.quantity} onChange={(event) => setBuyForm({ ...buyForm, quantity: event.target.value })} required />
                          <input aria-label="Nachkauf Kurs" type="number" min="0.0001" step="any" placeholder="Kurs" value={buyForm.purchase_price} onChange={(event) => setBuyForm({ ...buyForm, purchase_price: event.target.value })} required />
                          <button className={`${styles.button} ${styles.buttonSmall} ${styles.buttonPrimary}`} type="submit" disabled={saving}>OK</button>
                          <button className={`${styles.button} ${styles.buttonSmall}`} type="button" onClick={() => setBuyingHolding(null)}>Abbrechen</button>
                        </form>
                      ) : (
                        <div className={styles.actions}>
                          <button className={`${styles.button} ${styles.buttonSmall} ${styles.buttonPrimary}`} type="button" onClick={() => onOpenInvestmentCheck?.(holding.ticker_symbol)}>Check</button>
                          <button className={`${styles.button} ${styles.buttonSmall}`} type="button" onClick={() => setBuyingHolding(holding)}>Nachkauf</button>
                          <button className={`${styles.button} ${styles.buttonSmall} ${styles.buttonDanger}`} type="button" disabled={deleteHoldingMutation.isPending} onClick={() => deleteHolding(holding)}>Löschen</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th colSpan="4">Gesamtwert</th>
                  <th>{formatValue(portfolio.total_value)}</th>
                  <th colSpan="2" />
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <div className="empty-state empty-state--card">
            <h3>Noch keine Positionen</h3>
            <p>Lege deine erste Position an, um dein Portfolio aufzubauen.</p>
          </div>
        )}
      </section>
    </main>
  );
}

export default PortfolioView;
