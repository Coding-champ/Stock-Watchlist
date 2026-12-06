import {
  createNiceLinearScale,
  mergeIndicatorMaps,
  computePriceChartProjection
} from './dataTransforms';
import { CHART_TYPES } from './chartConfig';

describe('chart dataTransforms', () => {
  describe('createNiceLinearScale', () => {
    test('returns null for degenerate or inverted ranges', () => {
      expect(createNiceLinearScale(100, 100)).toBeNull();
      expect(createNiceLinearScale(120, 80)).toBeNull();
      expect(createNiceLinearScale(Number.NaN, 100)).toBeNull();
    });

    test('produces clean aligned domain and ascending ticks', () => {
      const scale = createNiceLinearScale(98, 214);
      expect(scale).not.toBeNull();
      expect(scale.domain[0]).toBeLessThanOrEqual(98);
      expect(scale.domain[1]).toBeGreaterThanOrEqual(214);
      expect(scale.ticks[0]).toBe(scale.domain[0]);
      expect(scale.ticks[scale.ticks.length - 1]).toBe(scale.domain[1]);
      for (let i = 1; i < scale.ticks.length; i += 1) {
        expect(scale.ticks[i]).toBeGreaterThan(scale.ticks[i - 1]);
      }
    });
  });

  describe('mergeIndicatorMaps', () => {
    test('merges sma, macd, bollinger, stochastic, ichimoku and rsi immutably', () => {
      const baseRows = [
        { date: '01.01.25', close: 100 },
        { date: '02.01.25', close: 110 }
      ];

      const merged = mergeIndicatorMaps(baseRows, {
        sma_50: [95, 96],
        sma_200: [88, 89],
        rsi: [52, 61],
        macd: { macd: [1.2, 1.5], signal: [1.0, 1.2], histogram: [0.2, 0.3] },
        bollinger: { upper: [115, 118], middle: [102, 104], lower: [89, 90], percent_b: [0.6, 0.75] },
        stochastic: { k_percent: [70, 82], d_percent: [65, 76] },
        ichimoku: { conversion: [101, 105], base: [99, 101], span_a: [97, 98], span_b: [94, 95], chikou: [100, 110] }
      });

      // Original rows are untouched
      expect(baseRows[0].sma50).toBeUndefined();
      expect(baseRows[0].macd).toBeUndefined();

      expect(merged[0]).toMatchObject({
        close: 100,
        sma50: 95,
        sma200: 88,
        rsi: 52,
        macd: 1.2,
        macdSignal: 1.0,
        macdHistogram: 0.2,
        bollingerUpper: 115,
        bollingerMiddle: 102,
        bollingerLower: 89,
        bollingerPercentB: 0.6,
        k_percent: 70,
        d_percent: 65,
        ichimoku_conversion: 101,
        ichimoku_base: 99,
        ichimoku_span_a: 97,
        ichimoku_span_b: 94,
        ichimoku_chikou: 100
      });

      expect(merged[1].sma50).toBe(96);
      expect(merged[1].rsi).toBe(61);
    });
  });

  describe('computePriceChartProjection', () => {
    test('handles empty input gracefully', () => {
      const empty = computePriceChartProjection([], {
        isPercentageView: false,
        chartType: CHART_TYPES.LINE
      });
      expect(empty.displayData).toEqual([]);
      expect(empty.displayDomain).toEqual([0, 1]);
      expect(empty.linearAxisScale).toBeNull();
    });

    test('computes price projection in absolute mode and baseline-normalized index in percentage mode', () => {
      const rows = [
        { date: '01.01.25', close: 100 },
        { date: '02.01.25', close: 125 },
        { date: '03.01.25', close: 80 }
      ];

      const abs = computePriceChartProjection(rows, {
        isPercentageView: false,
        chartType: CHART_TYPES.LINE
      });
      expect(abs.displayData.map((r) => r.displayClose)).toEqual([100, 125, 80]);
      expect(abs.minPrice).toBeCloseTo(80 * 0.98);
      expect(abs.maxPrice).toBeCloseTo(125 * 1.02);
      expect(abs.linearAxisScale).not.toBeNull();

      const pct = computePriceChartProjection(rows, {
        isPercentageView: true,
        chartType: CHART_TYPES.LINE
      });
      expect(pct.displayData[0].displayClose).toBeCloseTo(1.0);
      expect(pct.displayData[1].displayClose).toBeCloseTo(1.25);
      expect(pct.displayData[2].displayClose).toBeCloseTo(0.8);

      // Candlestick mode ignores isPercentageView
      const candle = computePriceChartProjection(rows, {
        isPercentageView: true,
        chartType: CHART_TYPES.CANDLESTICK
      });
      expect(candle.displayData.map((r) => r.displayClose)).toEqual([100, 125, 80]);
    });
  });
});
