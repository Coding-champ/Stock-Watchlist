import { CHART_TYPES } from './chartConfig';

export function mergeIndicators(primary = {}, secondary = {}) {
  return { ...secondary, ...primary };
}

export function extractBollingerSignal(bollingerData) {
  if (!bollingerData || typeof bollingerData !== 'object') {
    return null;
  }
  return {
    squeeze: bollingerData.squeeze,
    band_walking: bollingerData.band_walking,
    current_percent_b: bollingerData.current_percent_b,
    current_bandwidth: bollingerData.current_bandwidth,
    signal: bollingerData.signal,
    signal_reason: bollingerData.signal_reason,
    period: bollingerData.period || 20
  };
}

export function transformChartPayload(chartJson, sourceIndicators) {
  if (!chartJson || !Array.isArray(chartJson.dates)) return [];

  return chartJson.dates.map((date, index) => {
    const datePart = String(date).split('T')[0];
    const dateObj = new Date(`${datePart}T12:00:00Z`);

    return {
      date: dateObj.toLocaleDateString('de-DE', {
        month: 'short',
        day: 'numeric',
        year: '2-digit',
        timeZone: 'UTC'
      }),
      fullDate: date,
      from_cache: chartJson.from_cache,
      open: chartJson.open?.[index],
      high: chartJson.high?.[index],
      low: chartJson.low?.[index],
      close: chartJson.close?.[index],
      volume: chartJson.volume ? chartJson.volume[index] : null,
      sma50: sourceIndicators?.sma_50?.[index],
      sma200: sourceIndicators?.sma_200?.[index],
      rsi: sourceIndicators?.rsi?.[index],
      k_percent: sourceIndicators?.stochastic?.k_percent?.[index],
      d_percent: sourceIndicators?.stochastic?.d_percent?.[index],
      macd: sourceIndicators?.macd?.macd?.[index],
      macdSignal: sourceIndicators?.macd?.signal?.[index],
      macdHistogram: sourceIndicators?.macd?.histogram?.[index] ?? sourceIndicators?.macd?.hist?.[index],
      bollingerUpper: sourceIndicators?.bollinger?.upper?.[index],
      bollingerMiddle: sourceIndicators?.bollinger?.middle?.[index] ?? sourceIndicators?.bollinger?.sma?.[index],
      bollingerLower: sourceIndicators?.bollinger?.lower?.[index],
      bollingerPercentB: sourceIndicators?.bollinger?.percent_b?.[index],
      bollingerBandwidth: sourceIndicators?.bollinger?.bandwidth?.[index],
      atr: sourceIndicators?.atr?.[index],
      vwap: sourceIndicators?.vwap?.[index],
      volumeMA10: sourceIndicators?.volumeMA10?.[index],
      volumeMA20: sourceIndicators?.volumeMA20?.[index],
      ichimoku_conversion: sourceIndicators?.ichimoku?.conversion?.[index],
      ichimoku_base: sourceIndicators?.ichimoku?.base?.[index],
      ichimoku_span_a: sourceIndicators?.ichimoku?.span_a?.[index],
      ichimoku_span_b: sourceIndicators?.ichimoku?.span_b?.[index],
      ichimoku_chikou: sourceIndicators?.ichimoku?.chikou?.[index]
    };
  });
}

export function ensureVwap(transformed, sourceIndicators) {
  if (!Array.isArray(transformed) || transformed.length === 0) return [];
  const hasVwap = Boolean(
    sourceIndicators &&
      Array.isArray(sourceIndicators.vwap) &&
      sourceIndicators.vwap.some((value) => value !== null && value !== undefined)
  );
  if (hasVwap) return transformed;

  const windowSize = 20;
  return transformed.map((row, index) => {
    let volSum = 0;
    let pvSum = 0;
    for (let j = Math.max(0, index - (windowSize - 1)); j <= index; j++) {
      const rec = transformed[j];
      if (typeof rec?.close === 'number' && typeof rec?.volume === 'number' && rec.volume > 0) {
        pvSum += rec.close * rec.volume;
        volSum += rec.volume;
      }
    }
    return {
      ...row,
      vwap: volSum > 0 ? pvSum / volSum : row.vwap ?? null
    };
  });
}

export function ensureVolumeMovingAverages(transformed) {
  if (!Array.isArray(transformed) || transformed.length === 0) return [];
  const needVolMA10 = !transformed.some((d) => d.volumeMA10 !== undefined && d.volumeMA10 !== null);
  const needVolMA20 = !transformed.some((d) => d.volumeMA20 !== undefined && d.volumeMA20 !== null);

  if (!needVolMA10 && !needVolMA20) {
    return transformed;
  }

  return transformed.map((item, index) => {
    let volumeMA10 = item.volumeMA10;
    let volumeMA20 = item.volumeMA20;

    if (needVolMA10 && volumeMA10 == null && index >= 9) {
      let sum = 0;
      for (let i = 0; i < 10; i++) sum += transformed[index - i].volume || 0;
      volumeMA10 = sum / 10;
    }

    if (needVolMA20 && volumeMA20 == null && index >= 19) {
      let sum = 0;
      for (let i = 0; i < 20; i++) sum += transformed[index - i].volume || 0;
      volumeMA20 = sum / 20;
    }

    return {
      ...item,
      volumeMA10: volumeMA10 ?? null,
      volumeMA20: volumeMA20 ?? null
    };
  });
}

export function mergeIndicatorMaps(rows, indicatorsMap = {}) {
  if (!Array.isArray(rows) || rows.length === 0) return rows;
  const indicatorKeys = Object.keys(indicatorsMap || {});
  if (indicatorKeys.length === 0) return rows;

  return rows.map((row, idx) => {
    const copy = { ...row };

    for (const key of indicatorKeys) {
      const val = indicatorsMap[key];
      if (val === undefined || val === null) continue;

      if (key === 'macd') {
        copy.macd = val.macd?.[idx] ?? copy.macd;
        copy.macdSignal = val.signal?.[idx] ?? copy.macdSignal;
        copy.macdHistogram = val.histogram?.[idx] ?? val.hist?.[idx] ?? copy.macdHistogram;
      } else if (key === 'bollinger') {
        copy.bollingerUpper = val.upper?.[idx] ?? copy.bollingerUpper;
        copy.bollingerMiddle = val.middle?.[idx] ?? val.sma?.[idx] ?? copy.bollingerMiddle;
        copy.bollingerLower = val.lower?.[idx] ?? copy.bollingerLower;
        copy.bollingerPercentB = val.percent_b?.[idx] ?? copy.bollingerPercentB;
        copy.bollingerBandwidth = val.bandwidth?.[idx] ?? copy.bollingerBandwidth;
      } else if (key === 'stochastic') {
        copy.k_percent = val.k_percent?.[idx] ?? copy.k_percent;
        copy.d_percent = val.d_percent?.[idx] ?? copy.d_percent;
      } else if (key === 'ichimoku') {
        copy.ichimoku_conversion = val.conversion?.[idx] ?? copy.ichimoku_conversion;
        copy.ichimoku_base = val.base?.[idx] ?? copy.ichimoku_base;
        copy.ichimoku_span_a = val.span_a?.[idx] ?? copy.ichimoku_span_a;
        copy.ichimoku_span_b = val.span_b?.[idx] ?? copy.ichimoku_span_b;
        copy.ichimoku_chikou = val.chikou?.[idx] ?? copy.ichimoku_chikou;
      } else if (key === 'sma_50') {
        copy.sma50 = Array.isArray(val) ? val[idx] : val;
      } else if (key === 'sma_200') {
        copy.sma200 = Array.isArray(val) ? val[idx] : val;
      } else {
        copy[key] = Array.isArray(val) ? val[idx] : val;
      }
    }

    return copy;
  });
}

export function mergeEventMarkers(rows, eventsPayload, { showDividends, showSplits, showEarnings }) {
  if (!Array.isArray(rows) || rows.length === 0) return rows;

  const hasAnyToggle = Boolean(showDividends || showSplits || showEarnings);
  if (!hasAnyToggle || !eventsPayload) {
    return rows.map((row, index) => (
      index === 0
        ? { ...row, dividends: [], dividends_annual: [], splits: [], earnings: [] }
        : row
    ));
  }

  return rows.map((row, index) => {
    if (index !== 0) return row;
    return {
      ...row,
      dividends: showDividends ? (eventsPayload.dividends || []) : [],
      dividends_annual: showDividends ? (eventsPayload.dividends_annual || []) : [],
      splits: showSplits ? (eventsPayload.splits || []) : [],
      earnings: showEarnings ? (eventsPayload.earnings || []) : []
    };
  });
}

export function computeSharedTicks(data, targetCount = 6) {
  if (!data || data.length === 0) return null;
  if (data.length === 1) return [data[0].date];
  const n = Math.min(targetCount, data.length);
  const ticks = [];
  for (let i = 0; i < n; i++) {
    const idx = Math.round((i * (data.length - 1)) / (n - 1));
    ticks.push(data[idx].date);
  }
  return ticks;
}

export function createNiceLinearScale(minValue, maxValue) {
  const range = maxValue - minValue;
  if (!Number.isFinite(range) || range <= 0) {
    return null;
  }

  const roughStep = range / 5;
  if (!Number.isFinite(roughStep) || roughStep <= 0) {
    return null;
  }

  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const normalizedStep = roughStep / magnitude;
  const stepFactor = normalizedStep <= 1 ? 1 : normalizedStep <= 2 ? 2 : normalizedStep <= 5 ? 5 : 10;
  const step = Math.max(1, stepFactor * magnitude);
  const domainMin = Math.floor(minValue / step) * step;
  const domainMax = Math.ceil(maxValue / step) * step;
  const tickCount = Math.round((domainMax - domainMin) / step);
  const ticks = Array.from({ length: tickCount + 1 }, (_, index) => (
    Number((domainMin + index * step).toPrecision(12))
  ));

  return { domain: [domainMin, domainMax], ticks };
}

export function computePriceChartProjection(rows, { isPercentageView, chartType }) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return {
      minPrice: 0,
      maxPrice: 0,
      priceRange: { min: 0, max: 0 },
      displayData: rows || [],
      displayDomain: [0, 1],
      linearAxisScale: null
    };
  }

  const prices = rows
    .map((d) => d?.close)
    .filter((p) => typeof p === 'number' && Number.isFinite(p));

  if (prices.length === 0) {
    return {
      minPrice: 0,
      maxPrice: 0,
      priceRange: { min: 0, max: 0 },
      displayData: rows,
      displayDomain: [0, 1],
      linearAxisScale: null
    };
  }

  const minPrice = Math.min(...prices) * 0.98;
  const maxPrice = Math.max(...prices) * 1.02;
  const priceRange = { min: minPrice, max: maxPrice };
  const usePercentage = Boolean(isPercentageView && chartType === CHART_TYPES.LINE);

  let baseline = null;
  if (usePercentage) {
    for (let i = 0; i < rows.length; i++) {
      const c = rows[i]?.close;
      if (typeof c === 'number' && Number.isFinite(c) && c > 0) {
        baseline = c;
        break;
      }
    }
  }

  const displayData = (!usePercentage || !baseline)
    ? rows.map((d) => ({ ...d, displayClose: d.close }))
    : rows.map((d) => {
        const c = d?.close;
        const idx = typeof c === 'number' && Number.isFinite(c) && c > 0 ? c / baseline : null;
        return { ...d, displayClose: idx };
      });

  let displayDomain = [minPrice, maxPrice];
  if (usePercentage && baseline) {
    let minIdx = Infinity;
    let maxIdx = -Infinity;
    for (const row of rows) {
      const v = row?.close;
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        const idx = v / baseline;
        if (idx < minIdx) minIdx = idx;
        if (idx > maxIdx) maxIdx = idx;
      }
    }
    if (Number.isFinite(minIdx) && Number.isFinite(maxIdx)) {
      const pad = 0.02;
      displayDomain = [Math.max(0.01, minIdx * (1 - pad)), maxIdx * (1 + pad)];
    } else {
      displayDomain = [0.5, 1.5];
    }
  }

  let linearAxisScale = null;
  if (usePercentage) {
    const percentScale = createNiceLinearScale(
      (displayDomain[0] - 1) * 100,
      (displayDomain[1] - 1) * 100
    );
    if (percentScale) {
      linearAxisScale = {
        domain: percentScale.domain.map((value) => 1 + value / 100),
        ticks: percentScale.ticks.map((value) => 1 + value / 100)
      };
    }
  } else {
    linearAxisScale = createNiceLinearScale(minPrice, maxPrice);
  }

  return {
    minPrice,
    maxPrice,
    priceRange,
    displayData,
    displayDomain,
    linearAxisScale
  };
}
