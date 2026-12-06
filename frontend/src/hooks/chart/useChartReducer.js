import { useReducer, useEffect, useMemo } from 'react';
import { CHART_TYPES } from '../../utils/chart/chartConfig';

function readBooleanStorage(key, fallback = false) {
  try {
    return Boolean(JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback)));
  } catch {
    return fallback;
  }
}

export function createInitialChartState() {
  return {
    period: '1y',
    chartType: CHART_TYPES.LINE,
    showCustomDatePicker: false,
    customStartDate: '',
    customEndDate: '',
    isLogScale: readBooleanStorage('chart:isLogScale', false),
    isPercentageView: readBooleanStorage('chart:isPercentageView', false),
    overlaysSnapshot: null,
    showSMA50: true,
    showSMA200: true,
    showVolume: true,
    showIchimoku: false,
    showRSI: false,
    showMACD: false,
    showStochastic: false,
    showBollinger: false,
    showATR: false,
    showVWAP: false,
    showCrossovers: false,
    showDivergences: false,
    showDividends: false,
    showSplits: false,
    showEarnings: false,
    showFibonacci: false,
    fibonacciType: 'retracement',
    selectedFibLevels: {
      '38.2': false,
      '50.0': true,
      '61.8': true,
      '78.6': false
    },
    selectedExtensionLevels: {
      '127.2': true,
      '161.8': true,
      '200.0': false,
      '261.8': false
    },
    showSupportResistance: false,
    showVolumeProfile: false,
    showVolumeProfileOverlay: false,
    fibonacciPanelExpanded: true,
    supportResistancePanelExpanded: true,
    volumeProfilePanelExpanded: true,
    bollingerSignalPanelExpanded: true
  };
}

function disablePercentageWithRestore(state) {
  if (!state.overlaysSnapshot) {
    return {
      ...state,
      isPercentageView: false
    };
  }

  const snap = state.overlaysSnapshot;
  return {
    ...state,
    isPercentageView: false,
    overlaysSnapshot: null,
    showSMA50: Boolean(snap.sma50),
    showSMA200: Boolean(snap.sma200),
    showBollinger: Boolean(snap.bollinger),
    showIchimoku: Boolean(snap.ichimoku),
    showVWAP: Boolean(snap.vwap),
    showVolumeProfileOverlay: Boolean(snap.volumeProfileOverlay)
  };
}

function enablePercentageWithSnapshot(state) {
  if (state.chartType === CHART_TYPES.CANDLESTICK) {
    return state;
  }

  const snapshot = state.overlaysSnapshot || {
    sma50: state.showSMA50,
    sma200: state.showSMA200,
    bollinger: state.showBollinger,
    ichimoku: state.showIchimoku,
    vwap: state.showVWAP,
    volumeProfileOverlay: state.showVolumeProfileOverlay
  };

  return {
    ...state,
    isPercentageView: true,
    overlaysSnapshot: snapshot,
    showSMA50: false,
    showSMA200: false,
    showBollinger: false,
    showIchimoku: false,
    showVWAP: false,
    showVolumeProfileOverlay: false
  };
}

export function chartReducer(state, action) {
  switch (action.type) {
    case 'SET_PERIOD': {
      const nextPeriod = action.payload;
      return {
        ...state,
        period: nextPeriod,
        showCustomDatePicker: nextPeriod === 'custom'
      };
    }
    case 'SET_CHART_TYPE': {
      const nextType = action.payload;
      if (nextType === CHART_TYPES.CANDLESTICK && state.isPercentageView) {
        return {
          ...disablePercentageWithRestore(state),
          chartType: nextType
        };
      }
      return {
        ...state,
        chartType: nextType
      };
    }
    case 'SET_PERCENTAGE_VIEW': {
      return action.payload
        ? enablePercentageWithSnapshot(state)
        : disablePercentageWithRestore(state);
    }
    case 'SET_FIELD': {
      return {
        ...state,
        [action.field]: action.value
      };
    }
    case 'TOGGLE_FIELD': {
      return {
        ...state,
        [action.field]: !state[action.field]
      };
    }
    case 'UPDATE_FIB_LEVELS': {
      const nextValue = typeof action.value === 'function'
        ? action.value(state.selectedFibLevels)
        : action.value;
      return {
        ...state,
        selectedFibLevels: nextValue
      };
    }
    case 'UPDATE_EXTENSION_LEVELS': {
      const nextValue = typeof action.value === 'function'
        ? action.value(state.selectedExtensionLevels)
        : action.value;
      return {
        ...state,
        selectedExtensionLevels: nextValue
      };
    }
    default:
      return state;
  }
}

export function useChartReducer() {
  const [state, dispatch] = useReducer(chartReducer, undefined, () => {
    const initial = createInitialChartState();
    if (initial.isPercentageView && initial.chartType === CHART_TYPES.LINE) {
      return enablePercentageWithSnapshot(initial);
    }
    return initial;
  });

  useEffect(() => {
    try {
      localStorage.setItem('chart:isLogScale', JSON.stringify(Boolean(state.isLogScale)));
    } catch {
      // ignore storage quota errors
    }
  }, [state.isLogScale]);

  useEffect(() => {
    try {
      localStorage.setItem('chart:isPercentageView', JSON.stringify(Boolean(state.isPercentageView)));
    } catch {
      // ignore storage quota errors
    }
  }, [state.isPercentageView]);

  const actions = useMemo(() => {
    const setField = (field) => (value) => dispatch({ type: 'SET_FIELD', field, value });
    const toggleField = (field) => () => dispatch({ type: 'TOGGLE_FIELD', field });

    return {
      setPeriod: (value) => dispatch({ type: 'SET_PERIOD', payload: value }),
      setChartType: (value) => dispatch({ type: 'SET_CHART_TYPE', payload: value }),
      setIsPercentageView: (value) => dispatch({ type: 'SET_PERCENTAGE_VIEW', payload: Boolean(value) }),
      setIsLogScale: setField('isLogScale'),
      setShowCustomDatePicker: setField('showCustomDatePicker'),
      setCustomStartDate: setField('customStartDate'),
      setCustomEndDate: setField('customEndDate'),
      setShowSMA50: setField('showSMA50'),
      setShowSMA200: setField('showSMA200'),
      setShowVolume: setField('showVolume'),
      setShowIchimoku: setField('showIchimoku'),
      setShowRSI: setField('showRSI'),
      setShowMACD: setField('showMACD'),
      setShowStochastic: setField('showStochastic'),
      setShowBollinger: setField('showBollinger'),
      setShowATR: setField('showATR'),
      setShowVWAP: setField('showVWAP'),
      setShowCrossovers: setField('showCrossovers'),
      setShowDivergences: setField('showDivergences'),
      setShowDividends: setField('showDividends'),
      setShowSplits: setField('showSplits'),
      setShowEarnings: setField('showEarnings'),
      setShowFibonacci: setField('showFibonacci'),
      setFibonacciType: setField('fibonacciType'),
      setSelectedFibLevels: (value) => dispatch({ type: 'UPDATE_FIB_LEVELS', value }),
      setSelectedExtensionLevels: (value) => dispatch({ type: 'UPDATE_EXTENSION_LEVELS', value }),
      setShowSupportResistance: setField('showSupportResistance'),
      setShowVolumeProfile: setField('showVolumeProfile'),
      setShowVolumeProfileOverlay: setField('showVolumeProfileOverlay'),
      toggleFibonacciPanel: toggleField('fibonacciPanelExpanded'),
      toggleSupportResistancePanel: toggleField('supportResistancePanelExpanded'),
      toggleVolumeProfilePanel: toggleField('volumeProfilePanelExpanded'),
      toggleBollingerSignalPanel: toggleField('bollingerSignalPanelExpanded')
    };
  }, []);

  return { state, dispatch, actions };
}

export default useChartReducer;
