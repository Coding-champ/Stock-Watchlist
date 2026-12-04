import React, { useState } from 'react';
import '../styles/skeletons.css';
import { useApi } from '../hooks/useApi';
import ModalPortal from './ModalPortal';

const getInitials = (name = '') => {
  const trimmed = (name || '').trim();
  if (!trimmed) {
    return 'WL';
  }

  const parts = trimmed.split(/\s+/).slice(0, 2);
  const initials = parts
    .map((part) => part.charAt(0).toUpperCase())
    .join('');

  return initials || trimmed.slice(0, 2).toUpperCase();
};

function WatchlistSection({ watchlists, currentWatchlist, onWatchlistSelect, onWatchlistsChange, onShowToast, collapsed = false, onToggleCollapsed = () => {} }) {
  const [showModal, setShowModal] = useState(false);
  const [formData, setFormData] = useState({ name: '', description: '', expiry_enabled: false, expiry_date: '' });
  const { fetchApi } = useApi();

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...formData,
        expiry_date: formData.expiry_enabled && formData.expiry_date
          ? new Date(`${formData.expiry_date}T23:59:59`).toISOString()
          : null
      };
      const created = await fetchApi(`/watchlists/`, {
        method: 'POST',
        body: payload,
        onError: (err) => {
          if (onShowToast) {
            onShowToast(`Erstellung fehlgeschlagen · ${err.message || 'Fehler'}`, 'error');
          } else {
            alert(err.message || 'Fehler beim Erstellen der Watchlist');
          }
        }
      });
      
      setShowModal(false);
      setFormData({ name: '', description: '', expiry_enabled: false, expiry_date: '' });
      onWatchlistsChange();
      if (onShowToast) {
        onShowToast(`Watchlist erstellt · ${created?.name || formData.name}`, 'success');
      }
    } catch (error) {
      console.error('Error creating watchlist:', error);
    }
  };

  return (
    <section className="panel panel--watchlists" aria-label="Watchlists">
      {collapsed && (
        <div className="sidebar-mini" aria-hidden={false}>
          <button
            type="button"
            className="watchlist-mini-toggle"
            onClick={onToggleCollapsed}
            title="Sidebar öffnen"
            aria-label="Sidebar öffnen"
          >
            ‹
          </button>

          <div className="watchlist-mini-list" role="list" aria-label="Watchlists">
            {watchlists.map((wl) => {
              const initials = getInitials(wl.name);
              const isActive = currentWatchlist?.id === wl.id;

              return (
                <button
                  key={wl.id}
                  type="button"
                  role="listitem"
                  title={wl.name}
                  aria-label={`Öffne Watchlist ${wl.name}`}
                  className={`watchlist-mini-card ${isActive ? 'active' : ''}`}
                  onClick={() => onWatchlistSelect(wl)}
                >
                  <span className="watchlist-mini-card__icon">{initials}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      <div className="panel__header">
        <div className="panel__title-group">
          <span className="panel__eyebrow">Listen</span>
          <h2 className="panel__title">Meine Watchlists</h2>
          <p className="panel__subtitle">
            Strukturiere deine Marktbeobachtung in fokussierten Sammlungen.
          </p>
        </div>
        <button type="button" className="btn" onClick={() => setShowModal(true)}>
          <span className="btn__icon" aria-hidden="true">＋</span>
          <span>Neue Watchlist</span>
        </button>
      </div>

      <div className="watchlist-container">
        {watchlists.length === 0 ? (
          <div className="empty-state empty-state--card">
            <h3>Leg direkt los</h3>
            <p>Erstelle deine erste Watchlist und sammle spannende Titel an einem Ort.</p>
            <button type="button" className="btn btn--ghost" onClick={() => setShowModal(true)}>
              <span className="btn__icon" aria-hidden="true">＋</span>
              <span>Watchlist anlegen</span>
            </button>
          </div>
        ) : (
          watchlists.map((wl) => {
            const initials = getInitials(wl.name);
            const isActive = currentWatchlist?.id === wl.id;

            return (
              <button
                key={wl.id}
                type="button"
                className={`watchlist-card ${isActive ? 'active' : ''}`}
                onClick={() => onWatchlistSelect(wl)}
                aria-pressed={isActive}
              >
                <span className="watchlist-card__icon" aria-hidden="true">{initials}</span>
                <div className="watchlist-card__body">
                  <span className="watchlist-card__badge">Watchlist</span>
                  <h3 className="watchlist-card__title">{wl.name}</h3>
                  <p className="watchlist-card__description">{wl.description || 'Keine Beschreibung hinterlegt.'}</p>
                </div>
                <span className="watchlist-card__chevron" aria-hidden="true">›</span>
              </button>
            );
          })
        )}
      </div>

      {showModal && (
        <ModalPortal>
          <div className="modal" onClick={() => setShowModal(false)}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
              <span className="close" onClick={() => setShowModal(false)}>&times;</span>
              <h2>Neue Watchlist erstellen</h2>
              <form onSubmit={handleSubmit}>
                <div className="form-group">
                  <label>Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>
                    <input
                      type="checkbox"
                      checked={formData.expiry_enabled}
                      onChange={(e) => setFormData({ ...formData, expiry_enabled: e.target.checked })}
                    /> Zeitgesteuerte Watchlist
                  </label>
                  {formData.expiry_enabled && (
                    <input
                      type="date"
                      required
                      value={formData.expiry_date}
                      min={new Date().toISOString().slice(0, 10)}
                      onChange={(e) => setFormData({ ...formData, expiry_date: e.target.value })}
                    />
                  )}
                </div>
                <div className="form-group">
                  <label>Beschreibung</label>
                  <textarea
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  />
                </div>
                <button type="submit" className="btn">Erstellen</button>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}
    </section>
  );
}

export default WatchlistSection;
