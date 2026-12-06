import React, { useEffect, useRef, useState } from 'react';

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

  return (
    <div className="chart-controls">
      <div className="control-group">
        <label>Zeitraum:</label>
        <div className="period-buttons">
          {periods.map(p => (
            <button
              key={p.value}
              className={`period-button ${period === p.value ? 'active' : ''}`}
              onClick={() => {
                setPeriod(p.value);
                if (p.value === 'custom') {
                  setShowCustomDatePicker(true);
                } else {
                  setShowCustomDatePicker(false);
                }
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
        {showCustomDatePicker && period === 'custom' && (
          <div className="custom-date-picker">
            <div className="date-input-group">
              <label>Von:</label>
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                max={customEndDate || new Date().toISOString().split('T')[0]}
              />
            </div>
            <div className="date-input-group">
              <label>Bis:</label>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                min={customStartDate}
                max={new Date().toISOString().split('T')[0]}
              />
            </div>
            <button
              className="apply-custom-date"
              onClick={onApplyCustomRange}
              disabled={!customStartDate || !customEndDate}
            >
              Anwenden
            </button>
          </div>
        )}
      </div>

      <div className="control-group">
        <label>Chart-Typ:</label>
        <div className="chart-type-buttons">
          <button
            className={`type-button ${chartType === CHART_TYPES.LINE ? 'active' : ''}`}
            onClick={() => setChartType(CHART_TYPES.LINE)}
          >
            📈 Line
          </button>
          <button
            className={`type-button ${chartType === CHART_TYPES.CANDLESTICK ? 'active' : ''}`}
            onClick={() => setChartType(CHART_TYPES.CANDLESTICK)}
          >
            📊 Candlestick
          </button>
        </div>
      </div>

      <div className="control-group">
        <label>Skalierung:</label>
        <div className="indicator-toggles">
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={isLogScale}
              onChange={(e) => setIsLogScale(e.target.checked)}
            />
            <span>Logarithmisch</span>
          </label>
          {chartType === CHART_TYPES.CANDLESTICK ? (
            <label className="checkbox-label disabled">
              <input type="checkbox" checked={false} disabled />
              <span>Prozent (nur Line)</span>
            </label>
          ) : (
            <label className="checkbox-label">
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

      <div className="control-group">
        <label>Export:</label>
        <div className="export-menu" ref={exportMenuRef}>
          <button
            ref={exportButtonRef}
            type="button"
            className="export-trigger"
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
            <div className="export-dropdown" role="menu" aria-label="Exportformat wählen">
              <button
                type="button"
                className="export-option"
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
                className="export-option"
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
                className="export-option"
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
