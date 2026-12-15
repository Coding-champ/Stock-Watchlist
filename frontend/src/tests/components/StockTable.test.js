import React from 'react';
import { vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import StockTable from '../../components/StockTable';

// Mock global fetch used by StockTable for sparklines and extended data
beforeEach(() => {
  global.fetch = vi.fn((url) => {
    if (String(url).includes('/stocks/1/price-history')) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve([
          { close: 100, date: '2024-01-01' },
          { close: 110, date: '2024-01-02' }
        ])
      });
    }

    if (String(url).includes('/stocks/1/detailed')) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ extended_data: null })
      });
    }

    return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
  });
});

afterEach(() => {
  global.fetch = undefined;
  vi.restoreAllMocks();
});

test('renders BMW.DE with euro currency symbol and localized quote type', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(new Date('2024-01-03T12:00:00').getTime());

  const stock = {
    id: 1,
    name: 'Bayerische Motoren Werke AG',
    ticker_symbol: 'BMW.DE',
    exchange: 'BMW.DE',
    created_at: '2020-01-01T00:00:00',
    watchlist_added_at: '2024-01-01T12:00:00'
  };

  const queryClient = new QueryClient();
  const { container } = render(
    <QueryClientProvider client={queryClient}>
      <StockTable
        stocks={[stock]}
        watchlists={[]}
        currentWatchlistId={null}
        onStockClick={() => {}}
        onDeleteStock={() => {}}
        onMoveStock={() => {}}
        onCopyStock={() => {}}
        onUpdateMarketData={() => {}}
        onShowChart={() => {}}
        onShowToast={() => {}}
      />
    </QueryClientProvider>
  );

  // Wait for the component to finish async fetches and render price (not the '-' placeholder)
  await waitFor(() => {
    const el = container.querySelector('.stock-card__price-value');
    expect(el).toBeTruthy();
    // Expect a non-placeholder value that contains a currency symbol (e.g., € or $)
    expect(el.textContent).not.toBe('-');
  });

  const priceEl = container.querySelector('.stock-card__price-value');
  expect(priceEl.textContent).toMatch(/€/);

  const sparklineRequest = global.fetch.mock.calls.find(([url]) => String(url).includes('/stocks/1/price-history'));
  expect(String(sparklineRequest[0])).toContain('start_date=2024-01-01');

  await waitFor(() => {
    const watchlistMetric = Array.from(container.querySelectorAll('.performance-metric'))
      .find((metric) => metric.querySelector('.performance-metric__label')?.textContent === 'Watchlist');
    expect(watchlistMetric.querySelector('.performance-metric__value').textContent).toBe('+10,00 %');
    expect(watchlistMetric.querySelector('.performance-metric__hint').textContent).toBe('2 Tage');
  });

  // Subtitle should contain the localized label (default fallback is 'Aktie') and the ticker
  const subtitleRegex = /Aktie\s*·\s*Ticker\s*BMW\.DE/;
  const subtitleEl = screen.getByText(subtitleRegex);
  expect(subtitleEl).toBeTruthy();
});

test('falls back to recent prices when watchlist start date has no stored prices', async () => {
  global.fetch = vi.fn((url) => {
    const urlString = String(url);
    if (urlString.includes('/stocks/2/price-history') && urlString.includes('start_date=')) {
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ data: [] }) });
    }
    if (urlString.includes('/stocks/2/price-history')) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({
          data: [
            { close: 100, date: '2024-01-01' },
            { close: 110, date: '2024-01-02' },
          ],
        }),
      });
    }
    if (urlString.includes('/stocks/2/detailed')) {
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ extended_data: null }) });
    }
    return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
  });

  const stock = {
    id: 2,
    name: 'NVIDIA Corporation',
    ticker_symbol: 'NVDA',
    exchange: 'NASDAQ',
    created_at: '2020-01-01T00:00:00',
    watchlist_added_at: '2024-01-03T12:00:00',
  };

  const queryClient = new QueryClient();
  const { container } = render(
    <QueryClientProvider client={queryClient}>
      <StockTable
        stocks={[stock]}
        watchlists={[]}
        currentWatchlistId={null}
        onStockClick={() => {}}
        onDeleteStock={() => {}}
        onMoveStock={() => {}}
        onCopyStock={() => {}}
        onUpdateMarketData={() => {}}
        onShowChart={() => {}}
        onShowToast={() => {}}
      />
    </QueryClientProvider>
  );

  await waitFor(() => {
    const watchlistMetric = Array.from(container.querySelectorAll('.performance-metric'))
      .find((metric) => metric.querySelector('.performance-metric__label')?.textContent === 'Watchlist');
    expect(watchlistMetric.querySelector('.performance-metric__value').textContent).toBe('+10,00 %');
  });

  expect(container.querySelector('.sparkline--empty')).toBeNull();
});
