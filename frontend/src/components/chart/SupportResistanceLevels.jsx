import React from 'react';
import styles from './SupportResistanceLevels.module.css';

const SupportResistanceLevels = ({
  showSupportResistance,
  setShowSupportResistance,
  supportResistanceData,
  isExpanded,
  onToggle
}) => {
  return (
    <div className="collapsible-panel">
      <div 
        className="collapsible-header"
        onClick={onToggle}
      >
        <span className={`collapsible-toggle-icon ${isExpanded ? 'expanded' : ''}`}></span>
        <label className="checkbox-label" onClick={(e) => e.stopPropagation()}>
          <input
            type="checkbox"
            checked={showSupportResistance}
            onChange={(e) => setShowSupportResistance(e.target.checked)}
          />
          <span className={styles.title}>Support & Resistance</span>
        </label>
      </div>
      
      <div className={`collapsible-content ${isExpanded && showSupportResistance && supportResistanceData ? 'expanded' : ''}`}>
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
