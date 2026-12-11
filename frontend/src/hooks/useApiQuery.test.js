import { vi } from 'vitest';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import API_BASE from '../config';
import { useApiQuery } from './useApiQuery';

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
});
test('applies the API base only once when fetching a query', async () => {
  global.fetch = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    text: () => Promise.resolve('[]'),
  });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = ({ children }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  const { result } = renderHook(() => useApiQuery('/indices'), { wrapper });

  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  expect(global.fetch).toHaveBeenCalledWith(`${API_BASE}/indices`, expect.any(Object));
});
