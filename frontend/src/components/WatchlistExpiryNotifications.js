import React, { useCallback, useEffect, useState } from 'react';
import API_BASE from '../config';

function WatchlistExpiryNotifications({ onResolved }) {
  const [notifications, setNotifications] = useState([]);
  const [rescheduleId, setRescheduleId] = useState(null);
  const [newDate, setNewDate] = useState('');
  const [error, setError] = useState('');

  const loadNotifications = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE}/watchlist-expiry/notifications`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      setNotifications(await response.json());
    } catch (loadError) {
      console.error('Error loading watchlist expiry notifications:', loadError);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
    const interval = setInterval(loadNotifications, 60 * 1000);
    return () => clearInterval(interval);
  }, [loadNotifications]);

  const resolve = async (notification, action, expiryDate = null) => {
    try {
      const response = await fetch(`${API_BASE}/watchlist-expiry/notifications/${notification.id}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          expiry_date: expiryDate ? new Date(`${expiryDate}T23:59:59`).toISOString() : null
        })
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      setNotifications((current) => current.filter((item) => item.id !== notification.id));
      setRescheduleId(null);
      setNewDate('');
      setError('');
      onResolved?.();
    } catch (resolveError) {
      console.error('Error resolving watchlist expiry notification:', resolveError);
      setError('Die Entscheidung konnte nicht gespeichert werden.');
    }
  };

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
                <button type="button" className="btn btn-danger" onClick={() => resolve(notification, 'remove')}>
                  Entfernen
                </button>
                <button type="button" className="btn" onClick={() => resolve(notification, 'disable')}>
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
                      disabled={!newDate}
                      onClick={() => resolve(notification, 'reschedule', newDate)}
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
