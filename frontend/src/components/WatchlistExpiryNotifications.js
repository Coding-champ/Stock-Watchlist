import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiJson } from '../hooks/useApiQuery';
import { queryKeys } from '../utils/queryKeys';

function WatchlistExpiryNotifications({ onResolved }) {
  const [rescheduleId, setRescheduleId] = useState(null);
  const [newDate, setNewDate] = useState('');
  const [error, setError] = useState('');
  const queryClient = useQueryClient();

  const notificationsQuery = useQuery({
    queryKey: queryKeys.expiry.notifications(),
    queryFn: ({ signal }) => apiJson('/watchlist-expiry/notifications', { signal }),

    staleTime: 30 * 1000,
    refetchInterval: 60 * 60 * 1000, // 60 Min
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (notificationsQuery.error) {
      console.error('Error loading watchlist expiry notifications:', notificationsQuery.error);
    }
  }, [notificationsQuery.error]);

  const resolveMutation = useMutation({
    mutationFn: ({ notificationId, action, expiryDate }) =>
      apiJson(`/watchlist-expiry/notifications/${notificationId}/resolve`, {
        method: 'POST',
        body: {
          action,
          expiry_date: expiryDate ? new Date(`${expiryDate}T23:59:59`).toISOString() : null,
        },
      }),

    onSuccess: (_, { notificationId }) => {
      queryClient.setQueryData(queryKeys.expiry.notifications(), (current) =>
        Array.isArray(current) ? current.filter((item) => item.id !== notificationId) : current
      );
      setRescheduleId(null);
      setNewDate('');
      setError('');
      onResolved?.();
    },

    onError: (resolveError) => {
      console.error('Error resolving watchlist expiry notification:', resolveError);
      setError('Die Entscheidung konnte nicht gespeichert werden.');
    }
  });

  const notifications = Array.isArray(notificationsQuery.data) ? notificationsQuery.data : [];
  if (notifications.length === 0) return null;

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="expiry-notification-title">
      <div className="modal-content">
        <h2 id="expiry-notification-title">Zeitsteuerung abgelaufen</h2>
        {notifications.map((notification) => {
          const label = notification.target_type === 'watchlist'
            ? `Watchlist „${notification.watchlist_name || 'Unbekannt'}“`
            : `${notification.ticker_symbol || notification.stock_name || 'Aktie'} in „${notification.watchlist_name || 'Watchlist'}“`;
          return (
            <div key={notification.id} className="form-group">
              <p>{label} hat das festgelegte Datum erreicht. Was möchtest du tun?</p>
              <div className="button-group">
                <button
                  type="button"
                  className="btn btn-danger"
                  disabled={resolveMutation.isPending}
                  onClick={() => resolveMutation.mutate({ notificationId: notification.id, action: 'remove', expiryDate: null })}
                >
                  Entfernen
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={resolveMutation.isPending}
                  onClick={() => resolveMutation.mutate({ notificationId: notification.id, action: 'disable', expiryDate: null })}
                >
                  Behalten und deaktivieren
                </button>
                {rescheduleId === notification.id ? (
                  <>
                    <input
                      type="date"
                      required
                      min={new Date().toISOString().slice(0, 10)}
                      value={newDate}
                      onChange={(event) => setNewDate(event.target.value)}
                    />
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={!newDate || resolveMutation.isPending}
                      onClick={() => resolveMutation.mutate({ notificationId: notification.id, action: 'reschedule', expiryDate: newDate })}
                    >
                      Neues Datum speichern
                    </button>
                  </>
                ) : (
                  <button type="button" className="btn" onClick={() => setRescheduleId(notification.id)}>
                    Neues Datum wählen
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {error && <p role="alert" className="error-message">{error}</p>}
      </div>
    </div>
  );
}

export default WatchlistExpiryNotifications;
