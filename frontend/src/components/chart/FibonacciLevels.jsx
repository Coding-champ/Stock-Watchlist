import React from 'react';
import styles from './FibonacciLevels.module.css';

const FibonacciLevels = ({
  showFibonacci,
  setShowFibonacci,
  fibonacciData,
  fibonacciType,
  setFibonacciType,
  selectedFibLevels,
  setSelectedFibLevels,
  selectedExtensionLevels,
  setSelectedExtensionLevels,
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
            checked={showFibonacci}
            onChange={(e) => setShowFibonacci(e.target.checked)}
          />
          <span className={styles.title}>📐 Fibonacci Levels</span>
        </label>
      </div>
      
      <div className={`collapsible-content ${isExpanded && showFibonacci && fibonacciData ? 'expanded' : ''}`}>
        {showFibonacci && fibonacciData && (
          <div>
            {/* Type Selection */}
            <div className={styles.typeChoices}>
              <button
                onClick={() => setFibonacciType('retracement')}
                className={`${styles.typeButton} ${styles.retracementButton} ${fibonacciType === 'retracement' ? styles.retracementButtonActive : styles.retracementButtonInactive}`}
              >
                📉 Retracement
              </button>
              <button
                onClick={() => setFibonacciType('extension')}
                className={`${styles.typeButton} ${styles.extensionButton} ${fibonacciType === 'extension' ? styles.extensionButtonActive : styles.extensionButtonInactive}`}
              >
                📈 Extension
              </button>
            </div>
            
            {/* Level Selection */}
            <div className={styles.levelList}>
              <div className={styles.levelTitle}>
                {fibonacciType === 'retracement' ? 'Retracement Levels:' : 'Extension Levels:'}
              </div>
              <div className={styles.levelOptions}>
                {fibonacciType === 'retracement' ? (
                  Object.keys(selectedFibLevels).map(level => (
                    <label
                      key={level}
                      className={`${styles.levelOption} ${selectedFibLevels[level] ? styles.retracementLevelSelected : styles.retracementLevelUnselected}`}
                    >
                      <input
                        type="checkbox"
                        checked={selectedFibLevels[level]}
                        onChange={(e) => setSelectedFibLevels({
                          ...selectedFibLevels,
                          [level]: e.target.checked
                        })}
                        className={styles.levelCheckbox}
                      />
                      <span className={selectedFibLevels[level] ? styles.levelValueSelected : styles.levelValueUnselected}>
                        {level}%
                      </span>
                    </label>
                  ))
                ) : (
                  Object.keys(selectedExtensionLevels).map(level => (
                    <label
                      key={level}
                      className={`${styles.levelOption} ${selectedExtensionLevels[level] ? styles.extensionLevelSelected : styles.extensionLevelUnselected}`}
                    >
                      <input
                        type="checkbox"
                        checked={selectedExtensionLevels[level]}
                        onChange={(e) => setSelectedExtensionLevels({
                          ...selectedExtensionLevels,
                          [level]: e.target.checked
                        })}
                        className={styles.levelCheckbox}
                      />
                      <span className={selectedExtensionLevels[level] ? styles.levelValueSelected : styles.levelValueUnselected}>
                        {level}%
                      </span>
                    </label>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default FibonacciLevels;
