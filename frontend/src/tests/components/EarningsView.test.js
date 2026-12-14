import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import EarningsView from '../../components/earnings/EarningsView';

const originalFetch = global.fetch;

function jsonResponse(data) {
  const body = JSON.stringify(data);
  return {
    ok: true,
    status: 200,
    text: async () => body,
    json: async () => data,
  };
}

function renderEarnings() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, refetchOnWindowFocus: false },
      mutations: { retry: false },
    },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <EarningsView />
    </QueryClientProvider>
  );
  return queryClient;
}

afterEach(() => {
  cleanup();
  global.fetch = originalFetch;
  vi.restoreAllMocks();
});

test('loads earnings via a single batch request and shows partial failures', async () => {
  const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const calls = [];

  global.fetch = vi.fn((url, options = {}) => {
    calls.push({ url: String(url), options });
    if (String(url).includes('/stocks/?limit=100')) {
      return jsonResponse([
        { id: 1, ticker_symbol: 'AAPL', name: 'Apple Inc.' },
        { id: 2, ticker_symbol: 'FAIL', name: 'Fail Co' },
      ]);
    }
    if (String(url).includes('/stocks/earnings-batch')) {
      return jsonResponse({
        requested_count: 2,
        ok_count: 1,
        failed_count: 1,
        results: [
          {
            stock_id: 1,
            ticker_symbol: 'AAPL',
            name: 'Apple Inc.',
            status: 'ok',
            timezone: 'America/New_York',
            calendar: {
              earnings_dates: [
                { date: futureDate, eps_estimate: 1.5, reported_eps: null, surprise: null },
              ],
            },
          },
          {
            stock_id: 2,
            ticker_symbol: 'FAIL',
            name: 'Fail Co',
            status: 'error',
            calendar: null,
            message: 'Could not fetch calendar/earnings data',
          },
        ],
      });
    }
    throw new Error(`Unexpected API request: ${url}`);
  });

  renderEarnings();

  expect(await screen.findByText('AAPL')).toBeTruthy();
  expect(await screen.findByText(/Für 1 Aktie\(n\) konnten keine Earnings geladen werden/)).toBeTruthy();

  const batchCalls = calls.filter((c) => c.url.includes('/stocks/earnings-batch'));
  expect(batchCalls).toHaveLength(1);
  expect(batchCalls[0].options.method).toBe('POST');
  expect(JSON.parse(batchCalls[0].options.body)).toEqual({ stock_ids: [1, 2] });

  // No per-stock calendar or extended-data requests anymore.
  expect(calls.some((c) => /\/stocks\/\d+\/calendar/.test(c.url))).toBe(false);
  expect(calls.some((c) => /\/stocks\/\d+\/extended-data/.test(c.url))).toBe(false);
});

test('shows an error when the batch request fails', async () => {
  global.fetch = vi.fn((url) => {
    if (String(url).includes('/stocks/?limit=100')) {
      return jsonResponse([{ id: 1, ticker_symbol: 'AAPL', name: 'Apple Inc.' }]);
    }
    if (String(url).includes('/stocks/earnings-batch')) {
      return {
        ok: false,
        status: 503,
        text: async () => JSON.stringify({ detail: 'Backend nicht erreichbar' }),
        json: async () => ({ detail: 'Backend nicht erreichbar' }),
      };
    }
    throw new Error(`Unexpected API request: ${url}`);
  });

  renderEarnings();

  expect(await screen.findByText('Earnings konnten nicht geladen werden.')).toBeTruthy();
});
