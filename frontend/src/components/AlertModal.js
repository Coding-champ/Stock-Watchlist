import React, { useState } from 'react';
import '../styles/skeletons.css';
import { useAlerts } from '../hooks/useAlerts';
import API_BASE from '../config';
import ModalPortal from './ModalPortal';
import styles from './AlertModal.module.css';
import {
  getAlertTypesForStock,
  getAlertTypeDefinition,
  getConditionsForAlertType,
  getDefaultCondition,
  getDefaultThreshold,
  alertTypeNeedsTimeframe,
  alertTypeHasSpecialConditions,
  alertTypeIsEarnings,
  alertTypeIsDivergence,
  alertTypeIsRsiFallsBelow,
  alertTypeIsComposite,
  getSpecialDescription,
  getSpecialInfo,
  getEarningsInfo,
  getCompositeInfo,
  getTimeframeOptions
} from '../contracts/alertTypes';

function AlertModal({ stock, existingAlert = null, onClose, onAlertSaved }) {
  const isEditMode = !!existingAlert;
  const { createAlert, updateAlert } = useAlerts(stock.id);

  const [formData, setFormData] = useState({
    alert_type: existingAlert?.alert_type || 'price',
    condition: existingAlert?.condition || 'above',
    threshold_value: existingAlert?.threshold_value || '',
    timeframe_days: existingAlert?.timeframe_days || 1,
    expiry_date: existingAlert?.expiry_date ? formatDateForInput(existingAlert.expiry_date) : '',
    notes: existingAlert?.notes || '',
    is_active: existingAlert?.is_active ?? true
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  function formatDateForInput(dateString) {
    if (!dateString) return '';
    const date = new Date(dateString);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  const ALERT_TYPES = getAlertTypesForStock(stock);
  const currentAlertTypeDef = getAlertTypeDefinition(formData.alert_type);
  const needsTimeframe = alertTypeNeedsTimeframe(formData.alert_type);
  const hasSpecialConditions = alertTypeHasSpecialConditions(formData.alert_type);
  const isEarningsAlert = alertTypeIsEarnings(formData.alert_type);
  const isComposite = alertTypeIsComposite(formData.alert_type);
  const isDivergenceAlert = alertTypeIsDivergence(formData.alert_type);
  const isRsiFallsBelowAlert = alertTypeIsRsiFallsBelow(formData.alert_type);

  // Bestimme verfügbare Bedingungen
  const availableConditions = getConditionsForAlertType(formData.alert_type);

  // Bestimme Timeframe-Optionen
  const timeframeOptions = getTimeframeOptions(formData.alert_type);

  // Handler für Alarm-Typ-Änderung - setze passende Standardwerte
  const handleAlertTypeChange = (newType) => {
    const defaultCondition = getDefaultCondition(newType);
    const defaultThreshold = getDefaultThreshold(newType);
    const needsEarningsCondition = alertTypeIsEarnings(newType);
    const isDivergence = alertTypeIsDivergence(newType);
    const isRsiFalls = alertTypeIsRsiFallsBelow(newType);
    const needsSpecialConditions = alertTypeHasSpecialConditions(newType);

    setFormData({
      ...formData,
      alert_type: newType,
      condition: defaultCondition,
      threshold_value: (needsSpecialConditions || isDivergence) ? 0 : (isRsiFalls ? 70 : (defaultThreshold !== null ? defaultThreshold : formData.threshold_value)),
      timeframe_days: needsEarningsCondition ? 7 : formData.timeframe_days
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    const hasSpecialConditions = alertTypeHasSpecialConditions(formData.alert_type);
    const isEarningsAlert = alertTypeIsEarnings(formData.alert_type);
    const isComposite = alertTypeIsComposite(formData.alert_type);
    const isDivergenceAlert = alertTypeIsDivergence(formData.alert_type);
    const needsTimeframe = alertTypeNeedsTimeframe(formData.alert_type);

    // Validierung - Schwellenwert nur für bestimmte Alarm-Typen
    if (!hasSpecialConditions && !isEarningsAlert && !isComposite && !isDivergenceAlert) {
      if (!formData.threshold_value || isNaN(formData.threshold_value)) {
        setError('Bitte geben Sie einen gültigen Schwellenwert ein.');
        return;
      }
    }

    try {
      setLoading(true);

      const payload = {
        stock_id: stock.id,
        alert_type: formData.alert_type,
        condition: formData.condition,
        threshold_value: (hasSpecialConditions || isEarningsAlert || isComposite || isDivergenceAlert) ? 0 : parseFloat(formData.threshold_value),
        timeframe_days: (needsTimeframe || isEarningsAlert) ? parseInt(formData.timeframe_days) : null,
        composite_conditions: isComposite ? formData.composite_conditions : null,
        is_active: formData.is_active,
        notes: formData.notes || null,
        expiry_date: formData.expiry_date ? new Date(formData.expiry_date).toISOString() : null
      };

      let savedAlert;
      if (isEditMode) {
        // Update existing alert
        savedAlert = await updateAlert(existingAlert.id, payload);
      } else {
        // Create new alert
        savedAlert = await createAlert(payload);
      }

      if (!savedAlert) {
        throw new Error('Fehler beim Speichern des Alarms');
      }

      if (onAlertSaved) {
        onAlertSaved(savedAlert);
      }

      onClose();
    } catch (err) {
      console.error('Error saving alert:', err);
      console.error('Error details:', {
        message: err.message,
        stack: err.stack,
        apiBase: API_BASE,
        payload: {
          stock_id: stock.id,
          alert_type: formData.alert_type,
          condition: formData.condition,
          threshold_value: formData.threshold_value
        }
      });
      setError(err.message || 'Fehler beim Speichern des Alarms');
    } finally {
      setLoading(false);
    }
  };

  // currentAlertTypeDef is already declared above
  const currentUnit = currentAlertTypeDef ? (typeof currentAlertTypeDef.unit === 'function' ? currentAlertTypeDef.unit(stock) : currentAlertTypeDef.unit) : '';

  return (
    <ModalPortal>
      <div className="modal" onClick={onClose}>
        <div className="modal-content alert-modal" onClick={(e) => e.stopPropagation()}>
        <span className="close" onClick={onClose}>&times;</span>

        <h2>
          {isEditMode ? '✏️ Alarm bearbeiten' : '🔔 Neuer Alarm'}
        </h2>
        <p className="modal-subtitle">
          {stock.name} ({stock.ticker_symbol})
        </p>

        {error && (
          <div className="error-message">
            ⚠️ {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {/* Alarm-Typ Dropdown */}
          <div className="form-group">
            <label>Alarm-Typ *</label>
            <select
              required
              value={formData.alert_type}
              onChange={(e) => handleAlertTypeChange(e.target.value)}
              disabled={loading}
            >
              {ALERT_TYPES.map(type => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </div>

          {/* Spezielle Beschreibung für Divergenz-Alerts */}
                    {isDivergenceAlert && getSpecialDescription(formData.alert_type) && (
            <div className={`${styles.infoMessage} ${styles.divergenceInfo}`}>
                        ℹ️ {getSpecialDescription(formData.alert_type)}
            </div>
          )}

          {/* Spezielle Beschreibung für RSI fällt unter */}
                    {isRsiFallsBelowAlert && getSpecialDescription(formData.alert_type) && (
            <div className={`${styles.infoMessage} ${styles.rsiFallInfo}`}>
                        ℹ️ {getSpecialDescription(formData.alert_type)}
            </div>
          )}

          {/* Bedingung & Schwellenwert */}
          <div className="form-row">
            <div className="form-group">
              <label>Bedingung *</label>
              <select
                required
                value={formData.condition}
                onChange={(e) => setFormData({ ...formData, condition: e.target.value })}
                disabled={loading}
              >
                {availableConditions.map(cond => (
                  <option key={cond.value} value={cond.value}>
                    {cond.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Nur Schwellenwert anzeigen wenn nicht MA Cross, Earnings, Composite oder Divergence */}
            {!hasSpecialConditions && !isEarningsAlert && !isComposite && !isDivergenceAlert && (
              <div className="form-group">
                <label>Schwellenwert *</label>
                <div className={styles.thresholdInputWrapper}>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={formData.threshold_value}
                    onChange={(e) => setFormData({ ...formData, threshold_value: e.target.value })}
                    disabled={loading}
                    placeholder="z.B. 150.00"
                  />
                  {currentUnit && (
                    <span className={styles.unit}>
                      {currentUnit}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Timeframe für prozentuale Änderungen und Earnings */}
          {(needsTimeframe || isEarningsAlert) && (
            <div className="form-group">
              <label>{isEarningsAlert ? 'Wann warnen? *' : 'Zeitraum *'}</label>
              <select
                required
                value={formData.timeframe_days}
                onChange={(e) => setFormData({ ...formData, timeframe_days: e.target.value })}
                disabled={loading}
              >
                {timeframeOptions.map(opt => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* MA Cross braucht keinen Schwellenwert, zeige Info */}
                    {hasSpecialConditions && getSpecialInfo(formData.alert_type) && (
            <div className="form-group">
              <p className={styles.specialInfo}>
                          ℹ️ <strong>Moving Average Cross:</strong> {getSpecialInfo(formData.alert_type)}
              </p>
            </div>
          )}

          {/* Earnings Info */}
                    {isEarningsAlert && getEarningsInfo(formData.alert_type) && (
            <div className="form-group">
              <p className={styles.earningsInfo}>
                          📅 <strong>Earnings-Alarm:</strong> {getEarningsInfo(formData.alert_type)}
              </p>
            </div>
          )}

          {/* Composite Info - Vorerst nur Hinweis */}
                    {isComposite && getCompositeInfo(formData.alert_type) && (
            <div className="form-group">
              <p className={styles.compositeInfo}>
                          ⚠️ <strong>Composite Alarme:</strong> {getCompositeInfo(formData.alert_type)}
              </p>
            </div>
          )}

          {/* Ablaufdatum (optional) */}
          <div className="form-group">
            <label>
              Ablaufdatum (optional)
              <span className={styles.expiryNote}>
                - Alarm wird automatisch deaktiviert
              </span>
            </label>
            <input
              type="date"
              value={formData.expiry_date}
              onChange={(e) => setFormData({ ...formData, expiry_date: e.target.value })}
              disabled={loading}
              min={new Date().toISOString().split('T')[0]}
            />
          </div>

          {/* Notizen (optional) */}
          <div className="form-group">
            <label>Notizen (optional)</label>
            <textarea
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              disabled={loading}
              placeholder="z.B. Kaufsignal wenn RSI steigt..."
              rows={3}
            />
          </div>

          {/* Status (nur im Edit-Modus) */}
          {isEditMode && (
            <div className="form-group">
              <label className={styles.activeLabel}>
                <input
                  type="checkbox"
                  checked={formData.is_active}
                  onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                  disabled={loading}
                />
                Alarm ist aktiv
              </label>
            </div>
          )}

          {/* Buttons */}
          <div className="form-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={loading}
            >
              Abbrechen
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading}
            >
              {loading ? 'Speichert...' : (isEditMode ? 'Aktualisieren' : 'Alarm erstellen')}
            </button>
          </div>
        </form>

        {/* Info-Hinweis */}
        <div className="info-hint">
          💡 <strong>Hinweis:</strong> Der Alarm wird ausgelöst, wenn die Bedingung erfüllt ist.
          {!isEditMode && ' Sie können mehrere Alarme für eine Aktie erstellen.'}
        </div>
        </div>
      </div>
    </ModalPortal>
  );
}

export default AlertModal;
