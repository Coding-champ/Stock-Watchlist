import { useRef, useCallback } from 'react';

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const SVG_STYLE_PROPERTIES = [
  'color',
  'display',
  'dominant-baseline',
  'fill',
  'fill-opacity',
  'font-family',
  'font-size',
  'font-style',
  'font-weight',
  'opacity',
  'shape-rendering',
  'stroke',
  'stroke-dasharray',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-opacity',
  'stroke-width',
  'text-anchor',
  'visibility'
];

const copySvgComputedStyles = (sourceSvg, clonedSvg) => {
  const sourceElements = [sourceSvg, ...sourceSvg.querySelectorAll('*')];
  const clonedElements = [clonedSvg, ...clonedSvg.querySelectorAll('*')];
  sourceElements.forEach((sourceElement, index) => {
    const computedStyle = window.getComputedStyle(sourceElement);
    SVG_STYLE_PROPERTIES.forEach((property) => {
      const value = computedStyle.getPropertyValue(property);
      if (value) {
        clonedElements[index].style.setProperty(property, value);
      }
    });
  });
};

const appendLegend = (chartRoot, chartSvg, exportSvg, titleHeight) => {
  const legend = chartRoot.querySelector('.recharts-wrapper .recharts-legend-wrapper');
  if (!legend) {
    return;
  }

  const chartBounds = chartSvg.getBoundingClientRect();
  legend.querySelectorAll('.recharts-legend-item').forEach((item) => {
    const icon = item.querySelector('svg');
    if (icon) {
      const iconBounds = icon.getBoundingClientRect();
      const iconClone = icon.cloneNode(true);
      iconClone.setAttribute('x', String(iconBounds.left - chartBounds.left));
      iconClone.setAttribute('y', String(iconBounds.top - chartBounds.top + titleHeight));
      iconClone.setAttribute('width', String(iconBounds.width));
      iconClone.setAttribute('height', String(iconBounds.height));
      copySvgComputedStyles(icon, iconClone);
      exportSvg.appendChild(iconClone);
    }

    const label = item.querySelector('.recharts-legend-item-text');
    if (label) {
      const labelBounds = label.getBoundingClientRect();
      const labelStyle = window.getComputedStyle(label);
      const labelClone = document.createElementNS(SVG_NAMESPACE, 'text');
      labelClone.setAttribute('x', String(labelBounds.left - chartBounds.left));
      labelClone.setAttribute('y', String(labelBounds.top - chartBounds.top + titleHeight + labelBounds.height / 2));
      labelClone.setAttribute('dominant-baseline', 'middle');
      labelClone.textContent = label.textContent.trim();
      labelClone.style.fontFamily = labelStyle.fontFamily;
      labelClone.style.fontSize = labelStyle.fontSize;
      labelClone.style.fontWeight = labelStyle.fontWeight;
      labelClone.style.fill = labelStyle.color;
      exportSvg.appendChild(labelClone);
    }
  });
};

const createExportSvg = (chartRoot) => {
  const chartSvg = chartRoot.querySelector('.recharts-wrapper > svg.recharts-surface');
  if (!chartSvg) {
    throw new Error('Chart SVG not found');
  }

  const bounds = chartSvg.getBoundingClientRect();
  const width = Math.ceil(bounds.width);
  const height = Math.ceil(bounds.height);
  if (!width || !height) {
    throw new Error('Chart SVG has no visible dimensions');
  }

  const title = chartRoot.querySelector('.chart-title')?.textContent.trim() || '';
  const titleHeight = title ? 40 : 0;
  const rightPadding = 56;
  const exportWidth = width + rightPadding;
  const exportSvg = document.createElementNS(SVG_NAMESPACE, 'svg');
  exportSvg.setAttribute('xmlns', SVG_NAMESPACE);
  exportSvg.setAttribute('width', String(exportWidth));
  exportSvg.setAttribute('height', String(height + titleHeight));
  exportSvg.setAttribute('viewBox', `0 0 ${exportWidth} ${height + titleHeight}`);

  const background = document.createElementNS(SVG_NAMESPACE, 'rect');
  background.setAttribute('width', '100%');
  background.setAttribute('height', '100%');
  background.setAttribute('fill', '#ffffff');
  exportSvg.appendChild(background);

  if (title) {
    const titleElement = document.createElementNS(SVG_NAMESPACE, 'text');
    const titleStyle = window.getComputedStyle(chartRoot.querySelector('.chart-title'));
    titleElement.setAttribute('x', '15');
    titleElement.setAttribute('y', '25');
    titleElement.textContent = title;
    titleElement.style.fontFamily = titleStyle.fontFamily;
    titleElement.style.fontSize = titleStyle.fontSize;
    titleElement.style.fontWeight = titleStyle.fontWeight;
    titleElement.style.fill = titleStyle.color;
    exportSvg.appendChild(titleElement);
  }

  const chartSvgClone = chartSvg.cloneNode(true);
  chartSvgClone.setAttribute('x', '0');
  chartSvgClone.setAttribute('y', String(titleHeight));
  chartSvgClone.setAttribute('width', String(exportWidth));
  const viewBox = chartSvg.viewBox.baseVal;
  const viewBoxPadding = rightPadding * (viewBox.width / width);
  chartSvgClone.setAttribute(
    'viewBox',
    `${viewBox.x} ${viewBox.y} ${viewBox.width + viewBoxPadding} ${viewBox.height}`
  );
  copySvgComputedStyles(chartSvg, chartSvgClone);
  exportSvg.appendChild(chartSvgClone);
  appendLegend(chartRoot, chartSvg, exportSvg, titleHeight);

  return {
    markup: new XMLSerializer().serializeToString(exportSvg),
    width: exportWidth,
    height: height + titleHeight
  };
};

/**
 * Custom hook for chart export functionality
 * Provides PNG and CSV export capabilities
 * 
 * @param {Object} stock - Stock object with ticker_symbol
 * @param {string} period - Current time period
 * @param {Array} chartData - Chart data array
 * @returns {Object} Export functions and ref
 */
export const useChartExport = (stock, period, chartData) => {
  const chartCaptureRef = useRef(null);

  /**
   * Export the Recharts SVG as a PNG image.
   */
  const exportToPNG = useCallback(async () => {
    let svgUrl;
    try {
      if (!chartCaptureRef.current) {
        throw new Error('Chart element not found');
      }

      const { markup, width, height } = createExportSvg(chartCaptureRef.current);
      svgUrl = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml;charset=utf-8' }));

      const image = new Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = () => reject(new Error('Failed to render chart SVG'));
        image.src = svgUrl;
      });

      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = width * scale;
      canvas.height = height * scale;
      const context = canvas.getContext('2d');
      if (!context) {
        throw new Error('Could not create PNG canvas context');
      }
      context.scale(scale, scale);
      context.drawImage(image, 0, 0, width, height);

      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${stock.ticker_symbol}_${period}_chart.png`;
      a.click();
    } catch (e) {
      console.error('PNG export failed', e);
      alert('PNG-Export fehlgeschlagen. Bitte erneut versuchen.');
    } finally {
      if (svgUrl) {
        URL.revokeObjectURL(svgUrl);
      }
    }
  }, [stock.ticker_symbol, period]);

  /**
   * Export chart data as CSV file
   */
  const exportToCSV = useCallback(() => {
    if (!chartData) return;

    // TODO: Considering localization for CSV formatting (e.g., decimal separator, date format)
    // TODO: Considering to include headers and data formatting based on user preferences or locale settings
    const headers = ['Date', 'Open', 'High', 'Low', 'Close', 'Volume'];
    const csvContent = [
      headers.join(','),
      ...chartData.map(row => [
        row.fullDate,
        row.open,
        row.high,
        row.low,
        row.close,
        row.volume || ''
      ].join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${stock.ticker_symbol}_${period}_chart_data.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  }, [chartData, stock.ticker_symbol, period]);

  return {
    chartCaptureRef,
    exportToPNG,
    exportToCSV
  };
};

export default useChartExport;
