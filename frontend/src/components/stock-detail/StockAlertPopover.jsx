import React, { useEffect, useRef, useState } from 'react';
import { getUnitForAlertType, getAlertTypeLabel, getConditionLabel } from '../../contracts/alertTypes';
import { formatNumber } from '../../contracts/formatting';

export function StockAlertPopover({
  stock,
  alerts,
  onCreateAlert,
  onEditAlert,
  onToggleAlert,
  onDeleteAlert
}) {
  const [showAlertPopover, setShowAlertPopover] = useState(false);
  const alertPopoverRef = useRef(null);

  useEffect(() => {
    setShowAlertPopover(false);
  }, [stock?.ticker_symbol]);

  useEffect(() => {
    if (!showAlertPopover) return undefined;

    const handleOutsideClick = (event) => {
      if (alertPopoverRef.current && !alertPopoverRef.current.contains(event.target)) {
        setShowAlertPopover(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === 'Escape') setShowAlertPopover(false);
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [showAlertPopover]);

  return (
    <div className="stock-alert-control" ref={alertPopoverRef}>
      <button
        type="button"
        className={`stock-alert-btn${alerts.length > 0 ? ' has-alerts' : ''}`}
        onClick={() => setShowAlertPopover((visible) => !visible)}
        aria-label={`Alarme für ${stock.ticker_symbol} anzeigen`}
        aria-expanded={showAlertPopover}
        title="Alarme anzeigen"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path
            d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {alerts.length > 0 && <span className="stock-alert-count">{alerts.length}</span>}
      </button>
      {showAlertPopover && (
        <div className="stock-alert-popover" role="dialog" aria-label="Alarme">
          <div className="stock-alert-popover__header">
            <strong>Alarme</strong>
            <button
              type="button"
              className="stock-alert-popover__add"
              onClick={() => {
                setShowAlertPopover(false);
                onCreateAlert();
              }}
            >
              + Alarm hinzufügen
            </button>
          </div>
          {alerts.length > 0 ? (
            <div className="stock-alert-popover__list">
              {alerts.map((alert) => {
                const unit = getUnitForAlertType(alert.alert_type, stock);
                return (
                  <div
                    key={alert.id}
                    className={`stock-alert-popover__item ${alert.is_active ? 'active' : 'inactive'}`}
                  >
                    <div className="stock-alert-popover__item-main">
                      <span className="alert-type-badge">{getAlertTypeLabel(alert.alert_type)}</span>
                      <span className="stock-alert-popover__condition">
                        {getConditionLabel(alert.condition)}
                        {alert.alert_type !== 'ma_cross' && (
                          <> {formatNumber(alert.threshold_value, 2)}{unit && ` ${unit}`}</>
                        )}
                      </span>
                    </div>
                    <div className="stock-alert-popover__actions">
                      <button
                        type="button"
                        onClick={() => onToggleAlert(alert)}
                        title={alert.is_active ? 'Alarm deaktivieren' : 'Alarm aktivieren'}
                      >
                        {alert.is_active ? '⏸' : '▶'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowAlertPopover(false);
                          onEditAlert(alert);
                        }}
                        title="Alarm bearbeiten"
                      >
                        ✎
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAlert(alert.id)}
                        title="Alarm löschen"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="stock-alert-popover__empty">Keine Alarme gesetzt</p>
          )}
        </div>
      )}
    </div>
  );
}

export default StockAlertPopover;
