import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { UIProvider } from '../context/UIContext';
import { apiJson } from '../hooks/useApiQuery';
import { useIndices } from '../hooks/useIndices';
import IndexOverview from './IndexOverview';

jest.mock('../hooks/useIndices', () => ({
  useIndices: jest.fn(),
}));

jest.mock('../hooks/useApiQuery', () => ({
  apiJson: jest.fn(),
  resolveApiUrl: (path) => `http://localhost${path}`,
}));

const indices = [
  { id: 1, name: 'S&P 500', ticker_symbol: '^GSPC', region: 'USA' },
  { id: 2, name: 'NASDAQ 100', ticker_symbol: '^NDX', region: 'USA' },
];

function renderOverview(onIndexClick = jest.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <UIProvider>
        <IndexOverview onIndexClick={onIndexClick} />
      </UIProvider>
    </QueryClientProvider>
  );
  return { onIndexClick, queryClient };
}

describe('IndexOverview price refresh', () => {
  beforeEach(() => {
    useIndices.mockReturnValue({ data: indices, isLoading: false, error: null });
    apiJson.mockResolvedValue({ success: true, count: 10 });
  });

  afterEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
  });

  it('refreshes one index without opening its card', async () => {
    const { onIndexClick } = renderOverview();

    fireEvent.click(screen.getByRole('button', { name: 'Kursdaten für S&P 500 aktualisieren' }));

    await waitFor(() => expect(apiJson).toHaveBeenCalledWith(
      '/indices/%5EGSPC/load-prices?period=max&interval=1d',
      { method: 'POST' }
    ));
    expect(onIndexClick).not.toHaveBeenCalled();
    await screen.findByText(/Kursdaten für S&P 500 aktualisiert/);
  });

  it('continues refreshing the remaining indices after one request fails', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    apiJson.mockImplementation((path) => (
      path.includes('%5EGSPC')
        ? Promise.reject(new Error('Provider nicht erreichbar'))
        : Promise.resolve({ success: true, count: 5 })
    ));
    renderOverview();

    fireEvent.click(screen.getByRole('button', { name: /Alle aktualisieren/ }));

    await waitFor(() => expect(apiJson).toHaveBeenCalledTimes(2), { timeout: 5000 });
    expect(apiJson).toHaveBeenNthCalledWith(
      2,
      '/indices/%5ENDX/load-prices?period=max&interval=1d',
      { method: 'POST' }
    );
    await screen.findByText(/1 von 2 Indizes aktualisiert, 1 fehlgeschlagen: \^GSPC/);
  });
});
