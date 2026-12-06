import { fireEvent, render, screen } from '@testing-library/react';
import { ChartControls } from '../../components/chart/ChartControls';

const renderChartControls = (props = {}) => render(
  <ChartControls
    periods={[]}
    period="1y"
    setPeriod={jest.fn()}
    showCustomDatePicker={false}
    setShowCustomDatePicker={jest.fn()}
    customStartDate=""
    setCustomStartDate={jest.fn()}
    customEndDate=""
    setCustomEndDate={jest.fn()}
    chartType="line"
    setChartType={jest.fn()}
    CHART_TYPES={{ LINE: 'line', CANDLESTICK: 'candlestick' }}
    isLogScale={false}
    setIsLogScale={jest.fn()}
    isPercentageView={false}
    setIsPercentageView={jest.fn()}
    onApplyCustomRange={jest.fn()}
    exportToPNG={jest.fn()}
    exportToCSV={jest.fn()}
    {...props}
  />
);

test('opens the export menu and runs the selected export', () => {
  const exportToCSV = jest.fn();
  renderChartControls({ exportToCSV });

  fireEvent.click(screen.getByRole('button', { name: 'Exportoptionen öffnen' }));
  expect(screen.getByRole('menu')).toBeTruthy();

  fireEvent.click(screen.getByRole('menuitem', { name: 'CSV' }));

  expect(exportToCSV).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('menu')).toBeNull();
});

test('runs the PNG export when selected', () => {
  const exportToPNG = jest.fn();
  renderChartControls({ exportToPNG });

  fireEvent.click(screen.getByRole('button', { name: 'Exportoptionen öffnen' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'PNG' }));

  expect(exportToPNG).toHaveBeenCalledTimes(1);
});

test('marks PDF export as unavailable', () => {
  renderChartControls();

  fireEvent.click(screen.getByRole('button', { name: 'Exportoptionen öffnen' }));

  expect(screen.getByRole('menuitem', { name: 'PDF' }).disabled).toBe(true);
});

test('closes the export menu when Escape is pressed', () => {
  renderChartControls();
  const exportButton = screen.getByRole('button', { name: 'Exportoptionen öffnen' });

  fireEvent.click(exportButton);
  fireEvent.keyDown(document, { key: 'Escape' });

  expect(screen.queryByRole('menu')).toBeNull();
  expect(document.activeElement).toBe(exportButton);
});
