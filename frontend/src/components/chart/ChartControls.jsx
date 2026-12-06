import React, { useEffect, useRef, useState } from 'react';
import styles from './ChartControls.module.css';

export function ChartControls({
  periods,
  period,
  setPeriod,
  showCustomDatePicker,
  setShowCustomDatePicker,
  customStartDate,
  setCustomStartDate,
  customEndDate,
  setCustomEndDate,
  chartType,
  setChartType,
  CHART_TYPES,
  isLogScale,
  setIsLogScale,
  isPercentageView,
  setIsPercentageView,
  onApplyCustomRange,
  exportToPNG,
  exportToCSV
}) {
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const exportMenuRef = useRef(null);
  const exportButtonRef = useRef(null);

  useEffect(() => {
    if (!isExportMenuOpen) {
      return undefined;
    }

    const handleClickOutside = (event) => {
      if (!exportMenuRef.current?.contains(event.target)) {
        setIsExportMenuOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsExportMenuOpen(false);
        exportButtonRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isExportMenuOpen]);

  const todayIso = new Date().toISOString().split('T')[0];

  return (
    <div className={styles.controlsBar}>
      <div className={styles.controlGroup}>
        <label className={styles.groupLabel}>Zeitraum:</label>
        <div className={styles.buttonRow}>
          {periods.map((p) => (
            <button
              key={p.value}
              type="button"
              className={`${styles.controlButton} ${period === p.value ? styles.controlButtonActive : ''}`}
              onClick={() => {
                setPeriod(p.value);
                if (typeof setShowCustomDatePicker === 'function') {
                  setShowCustomDatePicker(p.value === 'custom');
                }
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
        {showCustomDatePicker && period === 'custom' && (
          <div className={styles.customDatePicker}>
            <div className={styles.dateInputGroup}>
              <label>Von:</label>
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                max={customEndDate || todayIso}
              />
            </div>
            <div className={styles.dateInputGroup}>
              <label>Bis:</label>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                min={customStartDate}
                max={todayIso}
              />
            </div>
            <button
              type="button"
              className={styles.applyCustomDate}
              onClick={onApplyCustomRange}
              disabled={!customStartDate || !customEndDate}
            >
              Anwenden
            </button>
          </div>
        )}
      </div>

      <div className={styles.controlGroup}>
        <label className={styles.groupLabel}>Chart-Typ:</label>
        <div className={styles.buttonRow}>
          <button
            type="button"
            className={`${styles.controlButton} ${chartType === CHART_TYPES.LINE ? styles.controlButtonActive : ''}`}
            onClick={() => setChartType(CHART_TYPES.LINE)}
          >
            📈 Line
          </button>
          <button
            type="button"
            className={`${styles.controlButton} ${chartType === CHART_TYPES.CANDLESTICK ? styles.controlButtonActive : ''}`}
            onClick={() => setChartType(CHART_TYPES.CANDLESTICK)}
          >
            📊 Candlestick
          </button>
        </div>
      </div>

      <div className={styles.controlGroup}>
        <label className={styles.groupLabel}>Skalierung:</label>
        <div className={styles.scaleToggles}>
          <label className={styles.checkboxLabel}>
            <input
              type="checkbox"
              checked={isLogScale}
              onChange={(e) => setIsLogScale(e.target.checked)}
            />
            <span>Logarithmisch</span>
          </label>
          {chartType === CHART_TYPES.CANDLESTICK ? (
            <label className={`${styles.checkboxLabel} ${styles.checkboxLabelDisabled}`}>
              <input type="checkbox" checked={false} disabled />
              <span>Prozent (nur Line)</span>
            </label>
          ) : (
            <label className={styles.checkboxLabel}>
              <input
                type="checkbox"
                checked={isPercentageView}
                onChange={(e) => setIsPercentageView(e.target.checked)}
              />
              <span>Prozent</span>
            </label>
          )}
        </div>
      </div>

      <div className={styles.controlGroup}>
        <label className={styles.groupLabel}>Export:</label>
        <div className={styles.exportMenu} ref={exportMenuRef}>
          <button
            ref={exportButtonRef}
            type="button"
            className={styles.exportTrigger}
            aria-label="Exportoptionen öffnen"
            aria-haspopup="menu"
            aria-expanded={isExportMenuOpen}
            onClick={() => setIsExportMenuOpen((isOpen) => !isOpen)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 3v11m0 0 4-4m-4 4-4-4M5 16v4h14v-4" />
            </svg>
          </button>
          {isExportMenuOpen && (
            <div className={styles.exportDropdown} role="menu" aria-label="Exportformat wählen">
              <button
                type="button"
                className={styles.exportOption}
                role="menuitem"
                onClick={() => {
                  setIsExportMenuOpen(false);
                  exportToPNG();
                }}
              >
                PNG
              </button>
              <button
                type="button"
                className={styles.exportOption}
                role="menuitem"
                onClick={() => {
                  setIsExportMenuOpen(false);
                  exportToCSV();
                }}
              >
                CSV
              </button>
              <button
                type="button"
                className={styles.exportOption}
                role="menuitem"
                disabled
                title="PDF-Export ist noch nicht verfügbar"
              >
                PDF
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default ChartControls;
