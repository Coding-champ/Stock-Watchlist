import { useMutation, useQuery } from '@tanstack/react-query';
import API_BASE from '../config';

export async function extractApiError(response) {
  let text = '';
  try {
    text = await response.text();
  } catch (_) {
    return `HTTP ${response.status}`;
  }
  if (!text) {
    return `HTTP ${response.status}`;
  }
  try {
    const json = JSON.parse(text);
    if (json && typeof json.detail === 'string') {
      return json.detail;
    }
    if (json && typeof json.message === 'string') {
      return json.message;
    }
  } catch (_) {
    // plain text fallback
  }
  return `HTTP ${response.status}: ${text}`;
}

export function resolveApiUrl(pathOrUrl) {
  if (!pathOrUrl) return '';
  const str = String(pathOrUrl);
  return str.startsWith('http') ? str : `${API_BASE}${str}`;
}

export async function apiJson(pathOrUrl, options = {}) {
  const {
    method = 'GET',
    body = undefined,
    headers = {},
    signal = undefined,
  } = options;

  const url = resolveApiUrl(pathOrUrl);
  const fetchOptions = {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    ...(signal ? { signal } : {}),
  };

  if (body !== undefined) {
    fetchOptions.body = typeof body === 'string' ? body : JSON.stringify(body);
  }

  const response = await fetch(url, fetchOptions);
  if (!response.ok) {
    const message = await extractApiError(response);
    throw new Error(message);
  }

  if (response.status === 204) {
    return null;
  }

  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

/**
 * Simple wrapper to fetch and cache API responses by URL using React Query.
 */
export function useApiQuery(pathOrUrl, options = {}) {
  const { queryKey, ...queryOptions } = options;
  const url = resolveApiUrl(pathOrUrl);
  return useQuery(
    queryKey || ['api', url],
    ({ signal }) => apiJson(pathOrUrl, { signal }),
    {
      staleTime: 60 * 1000,
      refetchOnWindowFocus: false,
      ...queryOptions,
      enabled: Boolean(pathOrUrl) && (queryOptions.enabled ?? true),
    }
  );
}

export function useApiMutation(mutationFn, options = {}) {
  return useMutation(mutationFn, options);
}

export default useApiQuery;
