import React from 'react';
import { formatPrice } from '../../contracts/formatting';
import styles from './VolumeProfileLevels.module.css';
import panelStyles from './IndicatorTogglesPanel.module.css';

const VolumeProfileLevels = ({
  showVolumeProfile,
  setShowVolumeProfile,
  showVolumeProfileOverlay,
  setShowVolumeProfileOverlay,
  volumeProfileLevels,
  stock,
  isExpanded,
  onToggle
}) => {
  return (
    <div className={panelStyles.collapsiblePanel}>
      <div className={panelStyles.collapsibleHeader} onClick={onToggle}>
        <span
          className={`${panelStyles.collapsibleToggleIcon} ${isExpanded ? panelStyles.collapsibleToggleIconExpanded : ''}`}
        />
        <div className={styles.content}>
          <label className={panelStyles.checkboxLabel} onClick={(e) => e.stopPropagation()}>
            <input
              type="checkbox"
              checked={showVolumeProfile}
              onChange={(e) => setShowVolumeProfile(e.target.checked)}
            />
            <span className={styles.title}>Volume Profile (Standalone)</span>
          </label>

          <label className={`${panelStyles.checkboxLabel} ${styles.label}`} onClick={(e) => e.stopPropagation()}>
            <input
              type="checkbox"
              checked={showVolumeProfileOverlay}
              onChange={(e) => setShowVolumeProfileOverlay(e.target.checked)}
            />
            <span className={styles.title}>Volume Profile (Overlay)</span>
          </label>
        </div>
      </div>

      <div
        className={`${panelStyles.collapsibleContent} ${isExpanded && (showVolumeProfile || showVolumeProfileOverlay) && volumeProfileLevels ? panelStyles.collapsibleContentExpanded : ''}`}
      >
        {(showVolumeProfile || showVolumeProfileOverlay) && volumeProfileLevels && (
          <div className={styles.details}>
            <div className={styles.levelList}>
              <span>🟢 POC: {volumeProfileLevels.poc != null ? formatPrice(volumeProfileLevels.poc, stock) : 'N/A'}</span>
              <span>🔵 VAH: {volumeProfileLevels.vah != null ? formatPrice(volumeProfileLevels.vah, stock) : 'N/A'}</span>
              <span>🔴 VAL: {volumeProfileLevels.val != null ? formatPrice(volumeProfileLevels.val, stock) : 'N/A'}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default VolumeProfileLevels;
