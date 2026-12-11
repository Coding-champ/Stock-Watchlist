import { useCallback, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiJson } from './useApiQuery';
import { queryKeys } from '../utils/queryKeys';
import { useUI } from '../context/UIContext';

/**
 * Custom Hook for managing alerts using declarative React Query
 * @param {number|null} stockId - Optional stock ID to filter alerts
 * @param {function} showToast - Optional toast notification function
 */
export function useAlerts(stockId = null, showToast = null, options = {}) {
  const ui = useUI();
  const notify = showToast || ui.showToast;
  const queryClient = useQueryClient();
  const enabled = options.enabled ?? true;

  const endpoint = stockId ? `/alerts/?stock_id=${stockId}` : '/alerts/';

  const alertsQuery = useQuery({
    queryKey: queryKeys.alerts.list(stockId),
    queryFn: ({ signal }) => apiJson(endpoint, { signal }),

    enabled,
    staleTime: 30 * 1000,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (alertsQuery.error) {
      notify('Fehler beim Laden der Alarme', 'error');
    }
  }, [alertsQuery.error, notify]);

  const invalidateAlerts = useCallback(
    () => queryClient.invalidateQueries({ queryKey: queryKeys.alerts.root() }),
    [queryClient]
  );

  const loadAlerts = useCallback(async () => {
    const result = await alertsQuery.refetch();
    if (result.error) throw result.error;
    return result.data || [];
  }, [alertsQuery]);

  const toggleMutation = useMutation({
    mutationFn: (alert) =>
      apiJson(`/alerts/${alert.id}`, {
        method: 'PUT',
        body: { is_active: !alert.is_active },
      }),

    onSuccess: (_, alert) => {
      invalidateAlerts();
      notify(`Alarm ${alert.is_active ? 'deaktiviert' : 'aktiviert'}`, 'success');
    },

    onError: () => notify('Fehler beim Aktualisieren des Alarms', 'error')
  });

  const deleteMutation = useMutation({
    mutationFn: (alertId) => apiJson(`/alerts/${alertId}`, { method: 'DELETE' }),

    onSuccess: () => {
      invalidateAlerts();
      notify('Alarm gelöscht', 'success');
    },

    onError: () => notify('Fehler beim Löschen des Alarms', 'error')
  });

  const createMutation = useMutation({
    mutationFn: (alertData) =>
      apiJson('/alerts/', {
        method: 'POST',
        body: alertData,
      }),

    onSuccess: () => {
      invalidateAlerts();
      notify('Alarm erstellt', 'success');
    },

    onError: () => notify('Fehler beim Erstellen des Alarms', 'error')
  });

  const updateMutation = useMutation({
    mutationFn: ({ alertId, alertData }) =>
      apiJson(`/alerts/${alertId}`, {
        method: 'PUT',
        body: alertData,
      }),

    onSuccess: () => {
      invalidateAlerts();
      notify('Alarm aktualisiert', 'success');
    },

    onError: () => notify('Fehler beim Aktualisieren des Alarms', 'error')
  });

  const checkAllMutation = useMutation({
    mutationFn: () => apiJson('/alerts/check-all', { method: 'POST' }),
    onSuccess: () => invalidateAlerts(),
    onError: () => notify('Fehler beim Prüfen der Alarme', 'error')
  });

  const checkSingleMutation = useMutation({
    mutationFn: (alertId) => apiJson(`/alerts/check/${alertId}`, { method: 'POST' }),
    onSuccess: () => invalidateAlerts(),
    onError: () => notify('Fehler beim Prüfen des Alarms', 'error')
  });

  const toggleAlert = useCallback(async (alert) => {
    try {
      await toggleMutation.mutateAsync(alert);
      return true;
    } catch (_) {
      return false;
    }
  }, [toggleMutation]);

  const deleteAlert = useCallback(async (alertId) => {
    try {
      await deleteMutation.mutateAsync(alertId);
      return true;
    } catch (_) {
      return false;
    }
  }, [deleteMutation]);

  const createAlert = useCallback(async (alertData) => {
    try {
      return await createMutation.mutateAsync(alertData);
    } catch (_) {
      return null;
    }
  }, [createMutation]);

  const updateAlert = useCallback(async (alertId, alertData) => {
    try {
      return await updateMutation.mutateAsync({ alertId, alertData });
    } catch (_) {
      return null;
    }
  }, [updateMutation]);

  const checkAllAlerts = useCallback(
    () => checkAllMutation.mutateAsync(),
    [checkAllMutation]
  );

  const checkAlert = useCallback(
    (alertId) => checkSingleMutation.mutateAsync(alertId),
    [checkSingleMutation]
  );

  return {
    alerts: Array.isArray(alertsQuery.data) ? alertsQuery.data : [],
    loading: alertsQuery.isLoading,
    loadAlerts,
    toggleAlert,
    deleteAlert,
    createAlert,
    updateAlert,
    checkAllAlerts,
    checkAlert,
  };
}
