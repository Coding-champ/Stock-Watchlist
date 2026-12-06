import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import SectorComparisonTab from './SectorComparisonTab';

// Recharts uses ResizeObserver which isn't provided by jsdom in the test
// environment. Provide a minimal mock so ResponsiveContainer doesn't throw.
beforeAll(() => {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  class MockResizeObserver {
    constructor(callback) { this.callback = callback; }
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  // Attach to global/window
  global.ResizeObserver = MockResizeObserver;
});


beforeEach(() => {
  global.fetch = jest.fn((url) => {
    // Return a mocked peers response for any request
    return Promise.resolve({
      ok: true,
      text: () => Promise.resolve(JSON.stringify({
        peers: [
          { name: 'Tech Peer 1', ticker: 'TP1', value: 1500000000 },
          { name: 'Tech Peer 2', ticker: 'TP2', value: 800000000 }
        ]
      })),
      json: () => Promise.resolve({
        peers: [
          { name: 'Tech Peer 1', ticker: 'TP1', value: 1500000000 },
          { name: 'Tech Peer 2', ticker: 'TP2', value: 800000000 }
        ]
      })
    });
  });
});

afterEach(() => {
  global.fetch = undefined;
});

test('fetches peers for the stock', async () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <SectorComparisonTab stockId={1} />
    </QueryClientProvider>
  );

  await waitFor(() => expect(screen.queryByText('Lade Vergleichsdaten...')).toBeNull());
  expect(screen.queryByText('Mockdaten')).toBeNull();

  // Ensure the component performed the fetch for peers
  expect(global.fetch).toHaveBeenCalled();
  const firstCallUrl = global.fetch.mock.calls[0][0];
  expect(String(firstCallUrl)).toContain('/stocks/1/peers');
});
