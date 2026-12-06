import { chartReducer, createInitialChartState } from './useChartReducer';
import { CHART_TYPES } from '../../utils/chart/chartConfig';

describe('chartReducer', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test('saves overlay snapshot when enabling percentage view and restores exact overlays when disabling', () => {
    let state = {
      ...createInitialChartState(),
      chartType: CHART_TYPES.LINE,
      isPercentageView: false,
      showSMA50: true,
      showSMA200: false,
      showBollinger: true,
      showIchimoku: true,
      showVWAP: false,
      showVolumeProfileOverlay: true
    };

    state = chartReducer(state, { type: 'SET_PERCENTAGE_VIEW', payload: true });

    expect(state.isPercentageView).toBe(true);
    expect(state.showSMA50).toBe(false);
    expect(state.showSMA200).toBe(false);
    expect(state.showBollinger).toBe(false);
    expect(state.showIchimoku).toBe(false);
    expect(state.showVWAP).toBe(false);
    expect(state.showVolumeProfileOverlay).toBe(false);
    expect(state.overlaysSnapshot).toEqual({
      sma50: true,
      sma200: false,
      bollinger: true,
      ichimoku: true,
      vwap: false,
      volumeProfileOverlay: true
    });

    state = chartReducer(state, { type: 'SET_PERCENTAGE_VIEW', payload: false });

    expect(state.isPercentageView).toBe(false);
    expect(state.overlaysSnapshot).toBeNull();
    expect(state.showSMA50).toBe(true);
    expect(state.showSMA200).toBe(false);
    expect(state.showBollinger).toBe(true);
    expect(state.showIchimoku).toBe(true);
    expect(state.showVWAP).toBe(false);
    expect(state.showVolumeProfileOverlay).toBe(true);
  });

  test('switching to candlestick disables percentage view and restores overlay snapshot atomically', () => {
    let state = {
      ...createInitialChartState(),
      chartType: CHART_TYPES.LINE,
      showSMA50: true,
      showBollinger: true
    };

    state = chartReducer(state, { type: 'SET_PERCENTAGE_VIEW', payload: true });
    expect(state.isPercentageView).toBe(true);
    expect(state.showBollinger).toBe(false);

    state = chartReducer(state, { type: 'SET_CHART_TYPE', payload: CHART_TYPES.CANDLESTICK });

    expect(state.chartType).toBe(CHART_TYPES.CANDLESTICK);
    expect(state.isPercentageView).toBe(false);
    expect(state.overlaysSnapshot).toBeNull();
    expect(state.showSMA50).toBe(true);
    expect(state.showBollinger).toBe(true);
  });

  test('SET_PERIOD toggles custom date picker visibility and UPDATE_FIB_LEVELS supports updater functions', () => {
    let state = createInitialChartState();

    state = chartReducer(state, { type: 'SET_PERIOD', payload: 'custom' });
    expect(state.period).toBe('custom');
    expect(state.showCustomDatePicker).toBe(true);

    state = chartReducer(state, { type: 'SET_PERIOD', payload: '6mo' });
    expect(state.period).toBe('6mo');
    expect(state.showCustomDatePicker).toBe(false);

    state = chartReducer(state, {
      type: 'UPDATE_FIB_LEVELS',
      value: (prev) => ({ ...prev, '38.2': true })
    });
    expect(state.selectedFibLevels['38.2']).toBe(true);
    expect(state.selectedFibLevels['50.0']).toBe(true);
  });
});
