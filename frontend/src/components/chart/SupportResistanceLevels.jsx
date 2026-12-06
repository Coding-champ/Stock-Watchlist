import React from 'react';
import styles from './SupportResistanceLevels.module.css';
import panelStyles from './IndicatorTogglesPanel.module.css';

const SupportResistanceLevels = ({
  showSupportResistance,
  setShowSupportResistance,
  supportResistanceData,
  isExpanded,
  onToggle
}) => {
  return (
    <div className={panelStyles.collapsiblePanel}>
      <div className={panelStyles.collapsibleHeader} onClick={onToggle}>
        <span
          className={`${panelStyles.collapsibleToggleIcon} ${isExpanded ? panelStyles.collapsibleToggleIconExpanded : ''}`}
        />
        <label className={panelStyles.checkboxLabel} onClick={(e) => e.stopPropagation()}>
          <input
            type="checkbox"
            checked={showSupportResistance}
            onChange={(e) => setShowSupportResistance(e.target.checked)}
          />
          <span className={styles.title}>Support & Resistance</span>
        </label>
      </div>

      <div
        className={`${panelStyles.collapsibleContent} ${isExpanded && showSupportResistance && supportResistanceData ? panelStyles.collapsibleContentExpanded : ''}`}
      >
        {showSupportResistance && supportResistanceData && (
          <div className={styles.details}>
            <div className={styles.levelCounts}>
              <span>🟢 Support: {supportResistanceData.support.length}</span>
              <span>🔴 Resistance: {supportResistanceData.resistance.length}</span>
            </div>
            <div className={styles.note}>
              Linienstärke = Anzahl Tests
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SupportResistanceLevels;
