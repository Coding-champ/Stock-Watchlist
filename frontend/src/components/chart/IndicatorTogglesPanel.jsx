import React from 'react';
import styles from './IndicatorTogglesPanel.module.css';
import FibonacciLevels from './FibonacciLevels';
import SupportResistanceLevels from './SupportResistanceLevels';
import { BollingerSignal } from './BollingerSignal';
import VolumeProfileLevels from './VolumeProfileLevels';

/**
 * IndicatorTogglesPanel
 * Houses indicator, event marker, Fibonacci, Support/Resistance, Bollinger, and Volume Profile controls.
 */
export function IndicatorTogglesPanel({
  stock,
  state,
  actions,
  fibonacciData,
  supportResistanceData,
  bollingerSignal,
  volumeProfileLevels
}) {
  return (
    <div className={styles.controlsCard}>
      <div className={styles.controlGroup}>
        <label className={styles.groupLabel}>Indikatoren:</label>
        <div className={styles.indicatorToggles}>
          <label className={styles.checkboxLabel}>
            <input
              type="checkbox"
              checked={state.showSMA50}
              onChange={(e) => actions.setShowSMA50(e.target.checked)}
            />
            <span>SMA 50</span>
          </label>
          <label className={styles.checkboxLabel}>
            <input
              type="checkbox"
              checked={state.showSMA200}
              onChange={(e) => actions.setShowSMA200(e.target.checked)}
            />
            <span>SMA 200</span>
          </label>
          <label className={styles.checkboxLabel}>
            <input
              type="checkbox"
              checked={state.showVolume}
              onChange={(e) => actions.setShowVolume(e.target.checked)}
            />
            <span>Volume</span>
          </label>
          <label className={styles.checkboxLabel}>
            <input
              type="checkbox"
              checked={state.showRSI}
              onChange={(e) => actions.setShowRSI(e.target.checked)}
            />
            <span>RSI</span>
          </label>
          <label className={styles.checkboxLabel}>
            <input
              type="checkbox"
              checked={state.showStochastic}
              onChange={(e) => actions.setShowStochastic(e.target.checked)}
            />
            <span>Stochastic</span>
          </label>
          <label className={styles.checkboxLabel}>
            <input
              type="checkbox"
              checked={state.showMACD}
              onChange={(e) => actions.setShowMACD(e.target.checked)}
            />
            <span>MACD</span>
          </label>
          <label className={styles.checkboxLabel}>
            <input
              type="checkbox"
              checked={state.showBollinger}
              onChange={(e) => actions.setShowBollinger(e.target.checked)}
            />
            <span>Bollinger Bands</span>
          </label>
          <label className={styles.checkboxLabel}>
            <input
              type="checkbox"
              checked={state.showIchimoku}
              onChange={(e) => actions.setShowIchimoku(e.target.checked)}
            />
            <span>Ichimoku Cloud</span>
          </label>
          <label className={styles.checkboxLabel}>
            <input
              type="checkbox"
              checked={state.showATR}
              onChange={(e) => actions.setShowATR(e.target.checked)}
            />
            <span>ATR</span>
          </label>
          <label className={styles.checkboxLabel}>
            <input
              type="checkbox"
              checked={state.showVWAP}
              onChange={(e) => actions.setShowVWAP(e.target.checked)}
            />
            <span>VWAP</span>
          </label>
          <label className={styles.checkboxLabel}>
            <input
              type="checkbox"
              checked={state.showCrossovers}
              onChange={(e) => actions.setShowCrossovers(e.target.checked)}
            />
            <span>Golden/Death Cross</span>
          </label>
          <label className={styles.checkboxLabel}>
            <input
              type="checkbox"
              checked={state.showDivergences}
              onChange={(e) => actions.setShowDivergences(e.target.checked)}
            />
            <span>🔺RSI/MACD Divergenzen</span>
          </label>
          <label className={`${styles.checkboxLabel} ${styles.dividendLabel}`}>
            <input
              type="checkbox"
              checked={state.showDividends}
              onChange={(e) => actions.setShowDividends(e.target.checked)}
            />
            <span>Dividenden</span>
          </label>
          <label className={`${styles.checkboxLabel} ${styles.splitLabel}`}>
            <input
              type="checkbox"
              checked={state.showSplits}
              onChange={(e) => actions.setShowSplits(e.target.checked)}
            />
            <span>Aktiensplits</span>
          </label>
          <label className={`${styles.checkboxLabel} ${styles.earningsLabel}`}>
            <input
              type="checkbox"
              checked={state.showEarnings}
              onChange={(e) => actions.setShowEarnings(e.target.checked)}
            />
            <span>Earnings</span>
          </label>

          <FibonacciLevels
            showFibonacci={state.showFibonacci}
            setShowFibonacci={actions.setShowFibonacci}
            fibonacciData={fibonacciData}
            fibonacciType={state.fibonacciType}
            setFibonacciType={actions.setFibonacciType}
            selectedFibLevels={state.selectedFibLevels}
            setSelectedFibLevels={actions.setSelectedFibLevels}
            selectedExtensionLevels={state.selectedExtensionLevels}
            setSelectedExtensionLevels={actions.setSelectedExtensionLevels}
            isExpanded={state.fibonacciPanelExpanded}
            onToggle={actions.toggleFibonacciPanel}
          />

          <SupportResistanceLevels
            showSupportResistance={state.showSupportResistance}
            setShowSupportResistance={actions.setShowSupportResistance}
            supportResistanceData={supportResistanceData}
            isExpanded={state.supportResistancePanelExpanded}
            onToggle={actions.toggleSupportResistancePanel}
          />

          {state.showBollinger && (
            <BollingerSignal
              bollingerSignal={bollingerSignal}
              isExpanded={state.bollingerSignalPanelExpanded}
              onToggle={actions.toggleBollingerSignalPanel}
            />
          )}

          <VolumeProfileLevels
            showVolumeProfile={state.showVolumeProfile}
            setShowVolumeProfile={actions.setShowVolumeProfile}
            showVolumeProfileOverlay={state.showVolumeProfileOverlay}
            setShowVolumeProfileOverlay={actions.setShowVolumeProfileOverlay}
            volumeProfileLevels={volumeProfileLevels}
            stock={stock}
            isExpanded={state.volumeProfilePanelExpanded}
            onToggle={actions.toggleVolumeProfilePanel}
          />
        </div>
      </div>
    </div>
  );
}

export default IndicatorTogglesPanel;
