import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import { UIProvider } from '../../context/UIContext';
import AlertsView from '../../components/alerts/AlertsView';
import PortfolioView from '../../components/portfolio/PortfolioView';
import ScreenerView from '../../components/screener/ScreenerView';
import StocksSection from '../../components/StocksSection';
import InvestmentCheckView from '../../components/investment-check/InvestmentCheckView';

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

function mockApi(handler) {
  global.fetch = vi.fn((url, options = {}) => handler(String(url), options));
}

function renderWithProviders(component) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, refetchOnWindowFocus: false },
      mutations: { retry: false },
    },
  });

  render(
    <QueryClientProvider client={queryClient}>
      <UIProvider>{component}</UIProvider>
    </QueryClientProvider>
  );
  return queryClient;
}

afterEach(() => {
  cleanup();
  global.fetch = originalFetch;
  vi.restoreAllMocks();
});

test('adds a stock to the selected watchlist and refreshes the stock list', async () => {
  let stocks = [];
  mockApi((url, options) => {
    if (url.includes('/stocks/?watchlist_id=1')) return jsonResponse(stocks);
    if (url.includes('/stocks/') && options.method === 'POST') {
      const payload = JSON.parse(options.body);
      expect(payload.watchlist_id).toBe(1);
      stocks = [{
        id: 11,
        name: payload.name,
        ticker_symbol: payload.ticker_symbol,
        created_at: '2024-01-01T00:00:00',
        watchlist_added_at: '2024-01-01T00:00:00',
      }];
      return jsonResponse(stocks[0]);
    }
    if (url.includes('/price-history')) return jsonResponse([]);
    if (url.includes('/detailed')) return jsonResponse({ extended_data: null });
    throw new Error(`Unexpected API request: ${options.method || 'GET'} ${url}`);
  });

  renderWithProviders(
    <StocksSection
      watchlist={{ id: 1, name: 'Favoriten' }}
      watchlists={[{ id: 1, name: 'Favoriten' }]}
      onShowToast={vi.fn()}
      onOpenStock={vi.fn()}
    />
  );

  fireEvent.click(await screen.findByRole('button', { name: /Aktie hinzufügen/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Manuell eingeben' }));
  fireEvent.change(screen.getByPlaceholderText('US0378331005'), { target: { value: 'US0378331005' } });
  fireEvent.change(screen.getByPlaceholderText('AAPL'), { target: { value: 'AAPL' } });
  fireEvent.change(screen.getByPlaceholderText('Apple Inc.'), { target: { value: 'Apple Inc.' } });
  fireEvent.click(screen.getByRole('button', { name: /Hinzufügen/ }));

  expect(await screen.findByText('AAPL')).toBeTruthy();
  await waitFor(() => expect(global.fetch).toHaveBeenCalledWith(
    '/api/stocks/',
    expect.objectContaining({ method: 'POST' })
  ));
});

test('applies screener filters and renders the filtered response', async () => {
  mockApi((url) => {
    if (url.includes('/screener/filters')) {
      return jsonResponse({ countries: [], sectors: [], industries: [], observation_reasons: [] });
    }
    if (url.includes('/screener/run')) {
      const params = new URL(url, 'http://localhost').searchParams;
      return jsonResponse({
        results: params.get('q') === 'AAPL'
          ? [{ id: 1, ticker_symbol: 'AAPL', name: 'Apple Inc.', country: 'US' }]
          : [],
        total: params.get('q') === 'AAPL' ? 1 : 0,
      });
    }
    throw new Error(`Unexpected API request: ${url}`);
  });

  renderWithProviders(<ScreenerView />);
  const search = screen.getByPlaceholderText('Suche Ticker oder Name');
  fireEvent.change(search, { target: { value: 'AAPL' } });

  expect(await screen.findByText('Apple Inc.')).toBeTruthy();
  expect(global.fetch.mock.calls.some(([url]) => String(url).includes('q=AAPL'))).toBe(true);
});

test('creates a portfolio holding and displays the refreshed position', async () => {
  let portfolio = { holdings: [], total_value: 0 };
  mockApi((url, options) => {
    if (url.endsWith('/portfolio') && (!options.method || options.method === 'GET')) {
      return jsonResponse(portfolio);
    }
    if (url.endsWith('/portfolio/holdings') && options.method === 'POST') {
      const payload = JSON.parse(options.body);
      portfolio = {
        holdings: [{
          id: 4,
          stock_id: 9,
          ticker_symbol: payload.identifier,
          name: 'Apple Inc.',
          quantity: payload.quantity,
          purchase_price: payload.purchase_price,
          currency: 'USD',
          current_price: 190,
          market_value: payload.quantity * 190,
          profit_loss: 0,
          profit_loss_percent: 0,
        }],
        total_value: payload.quantity * 190,
      };
      return jsonResponse(portfolio.holdings[0]);
    }
    throw new Error(`Unexpected API request: ${options.method || 'GET'} ${url}`);
  });

  renderWithProviders(<PortfolioView />);
  fireEvent.change(await screen.findByLabelText('Ticker oder ISIN'), { target: { value: 'AAPL' } });
  fireEvent.change(screen.getByLabelText('Stückzahl'), { target: { value: '2' } });
  fireEvent.change(screen.getByLabelText('Kaufkurs'), { target: { value: '180' } });
  fireEvent.click(screen.getByRole('button', { name: 'Position anlegen' }));

  expect(await screen.findByText('AAPL')).toBeTruthy();
  expect(global.fetch.mock.calls.some(([url, options]) => (
    String(url).endsWith('/portfolio/holdings')
    && options.method === 'POST'
    && JSON.parse(options.body).quantity === 2
  ))).toBe(true);
});

test('shows a portfolio load error when the query fails', async () => {
  mockApi(() => ({
    ok: false,
    status: 503,
    text: async () => JSON.stringify({ detail: 'Backend nicht erreichbar' }),
    json: async () => ({ detail: 'Backend nicht erreichbar' }),
  }));

  renderWithProviders(<PortfolioView />);

  expect(await screen.findByText('Portfolio konnte nicht geladen werden')).toBeTruthy();
});

test('toggles an alert and refreshes its active state', async () => {
  const alert = {
    id: 3,
    stock_id: 11,
    alert_type: 'price',
    condition: 'above',
    threshold_value: 200,
    is_active: true,
    trigger_count: 0,
    created_at: '2024-01-01T00:00:00',
  };

  mockApi((url, options) => {
    if (url.includes('/alerts/') && options.method === 'PUT') {
      alert.is_active = JSON.parse(options.body).is_active;
      return jsonResponse(alert);
    }
    if (url.includes('/alerts/')) return jsonResponse([alert]);
    if (url.includes('/watchlists/')) {
      return jsonResponse([{
        id: 1,
        stocks: [{ id: 11, name: 'Apple Inc.', ticker_symbol: 'AAPL' }],
      }]);
    }
    throw new Error(`Unexpected API request: ${options.method || 'GET'} ${url}`);
  });

  renderWithProviders(<AlertsView />);
  fireEvent.click(await screen.findByRole('button', { name: /Pause/ }));

  expect(await screen.findByRole('button', { name: /Start/ })).toBeTruthy();
  expect(screen.getByText('Alarm deaktiviert')).toBeTruthy();
});

test('runs an investment check and advances the stepper', async () => {
  mockApi((url, options) => {
    if (url.endsWith('/portfolio')) {
      return jsonResponse({ holdings: [{ id: 1, ticker_symbol: 'MSFT' }] });
    }
    if (url.endsWith('/investment-check') && options.method === 'POST') {
      return jsonResponse({
        input: { ticker_symbol: 'AAPL' },
        steps: { chart: { status: 'Bewertet', data: { trend: 'Aufwärts' } } },
      });
    }
    throw new Error(`Unexpected API request: ${options.method || 'GET'} ${url}`);
  });

  renderWithProviders(<InvestmentCheckView />);
  fireEvent.change(await screen.findByPlaceholderText('z. B. AAPL oder US0378331005'), {
    target: { value: 'AAPL' },
  });
  fireEvent.change(screen.getByLabelText('Zu kaufende Stückzahl'), { target: { value: '2' } });
  fireEvent.click(screen.getByRole('button', { name: 'Check starten' }));

  expect(await screen.findByRole('heading', { name: 'Chart / Muster' })).toBeTruthy();
  expect(global.fetch.mock.calls.some(([url, options]) => (
    String(url).endsWith('/investment-check')
    && options.method === 'POST'
    && JSON.parse(options.body).identifier === 'AAPL'
  ))).toBe(true);
});
