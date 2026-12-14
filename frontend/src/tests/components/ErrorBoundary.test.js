import React, { Suspense } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import ErrorBoundary from '../../components/ErrorBoundary';

function Boom({ shouldThrow }) {
  if (shouldThrow) {
    throw new Error('render exploded');
  }
  return <div>Inhalt OK</div>;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

test('shows fallback with retry instead of a white screen and recovers', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});

  const { rerender } = render(
    <ErrorBoundary resetKey="route-a">
      <Boom shouldThrow />
    </ErrorBoundary>
  );

  expect(screen.getByText('Etwas ist schiefgelaufen')).toBeTruthy();
  expect(screen.queryByText('Inhalt OK')).toBeNull();

  rerender(
    <ErrorBoundary resetKey="route-a">
      <Boom shouldThrow={false} />
    </ErrorBoundary>
  );
  fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));

  expect(screen.getByText('Inhalt OK')).toBeTruthy();
});

test('resets when resetKey changes (route change)', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});

  const { rerender } = render(
    <ErrorBoundary resetKey="route-a">
      <Boom shouldThrow />
    </ErrorBoundary>
  );
  expect(screen.getByText('Etwas ist schiefgelaufen')).toBeTruthy();

  rerender(
    <ErrorBoundary resetKey="route-b">
      <Boom shouldThrow={false} />
    </ErrorBoundary>
  );

  expect(screen.getByText('Inhalt OK')).toBeTruthy();
});

test('renders a lazy fallback inside Suspense', async () => {
  const LazyBoom = React.lazy(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
    return { default: () => <div>Lazy Inhalt</div> };
  });

  render(
    <ErrorBoundary resetKey="lazy">
      <Suspense fallback={<div role="status">Lade Bereich…</div>}>
        <LazyBoom />
      </Suspense>
    </ErrorBoundary>
  );

  expect(screen.getByRole('status')).toBeTruthy();
  expect(await screen.findByText('Lazy Inhalt')).toBeTruthy();
});
