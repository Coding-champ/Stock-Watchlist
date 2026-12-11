import { vi } from 'vitest';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import WatchlistSection from '../../components/WatchlistSection';

beforeEach(() => {
  global.fetch = vi.fn().mockResolvedValue({
    ok: true,
    json: () => Promise.resolve({ id: 1, name: 'Test Watchlist' })
  });
});
afterEach(() => {
  global.fetch = undefined;
});
test('creates a watchlist with no expiry date when expiry is disabled', async () => {
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <WatchlistSection
        watchlists={[]}
        currentWatchlist={null}
        onWatchlistSelect={vi.fn()}
        onWatchlistsChange={vi.fn()}
      />
    </QueryClientProvider>
  );

  fireEvent.click(screen.getByRole('button', { name: /Neue Watchlist/ }));
  fireEvent.change(screen.getAllByRole('textbox')[0], { target: { value: 'Test Watchlist' } });
  fireEvent.click(screen.getByRole('button', { name: 'Erstellen' }));

  await waitFor(() => expect(global.fetch).toHaveBeenCalled());

  const [, request] = global.fetch.mock.calls[0];
  expect(JSON.parse(request.body)).toMatchObject({
    name: 'Test Watchlist',
    expiry_enabled: false,
    expiry_date: null
  });
});
