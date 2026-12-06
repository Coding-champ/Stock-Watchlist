import { useCallback, useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import API_BASE from '../config';
import { apiJson } from './useApiQuery';
import { queryKeys } from '../utils/queryKeys';
import { useUI } from '../context/UIContext';

export const INVESTMENT_CHECK_STEPS = [
  { key: 'input', label: 'Eingabe', title: 'Eingabe' },
  { key: 'chart', label: 'Chart / Muster', title: 'Chart / Muster' },
  { key: 'fundamentals', label: 'Finanzkennzahlen', title: 'Finanzkennzahlen' },
  { key: 'stock_metrics', label: 'Aktienkennzahlen', title: 'Aktienkennzahlen' },
  { key: 'peer_market', label: 'Peer / Markt', title: 'Peer / Markt' },
  { key: 'seasonality', label: 'Saisonalität', title: 'Saisonalität' },
  { key: 'dependent_assets', label: 'Kapitalmarkt-Assets', title: 'Abhängige Kapitalmarkt-Assets' },
  { key: 'allocation', label: 'Risiko-Allocation', title: 'Risiko-Allocation' },
  { key: 'result', label: 'Ergebnis', title: 'Ergebnis' },
];

export function useInvestmentCheck({ showToast: propShowToast, initialIdentifier = '' } = {}) {
  const ui = useUI();
  const notify = propShowToast || ui.showToast;

  const [currentStep, setCurrentStep] = useState(0);
  const [identifier, setIdentifier] = useState(initialIdentifier);
  const [quantity, setQuantity] = useState('');
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (initialIdentifier) {
      setIdentifier(initialIdentifier);
    }
  }, [initialIdentifier]);

  const portfolioQuery = useQuery(
    queryKeys.portfolio.detail(),
    ({ signal }) => apiJson('/portfolio', { signal }),
    {
      staleTime: 30 * 1000,
      refetchOnWindowFocus: false,
      onError: (error) => {
        console.error('Error loading portfolio gate:', error);
        notify?.('Portfolio-Status konnte nicht geprüft werden', 'error');
      },
    }
  );

  const hasPortfolioHoldings = Array.isArray(portfolioQuery.data?.holdings) && portfolioQuery.data.holdings.length > 0;

  const runCheckMutation = useMutation(async ({ id, qty }) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60000);
    try {
      const response = await fetch(`${API_BASE}/investment-check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: id, quantity: qty }),
        signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || `HTTP ${response.status}`);
      return data;
    } finally {
      clearTimeout(timeout);
    }
  });

  const runCheck = useCallback(async () => {
    if (!identifier.trim() || Number(quantity) <= 0) {
      notify?.('Bitte Symbol/ISIN und eine gültige Stückzahl eingeben', 'error');
      return false;
    }

    try {
      const data = await runCheckMutation.mutateAsync({
        id: identifier.trim(),
        qty: Number(quantity),
      });
      setResult(data);
      setCurrentStep(1);
      return true;
    } catch (error) {
      console.error('Error running investment check:', error);
      notify?.(
        error.name === 'AbortError'
          ? 'Investitions-Check hat das Zeitlimit von 60 Sekunden überschritten'
          : (error.message || 'Investitions-Check konnte nicht berechnet werden'),
        'error'
      );
      return false;
    }
  }, [identifier, quantity, notify, runCheckMutation]);

  const reset = useCallback(() => {
    setCurrentStep(0);
    setIdentifier('');
    setQuantity('');
    setResult(null);
  }, []);

  const goBack = useCallback(() => {
    setCurrentStep((step) => Math.max(0, step - 1));
  }, []);

  const goNext = useCallback(() => {
    setCurrentStep((step) => Math.min(INVESTMENT_CHECK_STEPS.length - 1, step + 1));
  }, []);

  return {
    currentStep,
    setCurrentStep,
    identifier,
    setIdentifier,
    quantity,
    setQuantity,
    result,
    loading: runCheckMutation.isLoading,
    portfolioLoading: portfolioQuery.isLoading,
    hasPortfolioHoldings,
    runCheck,
    reset,
    goBack,
    goNext,
  };
}
