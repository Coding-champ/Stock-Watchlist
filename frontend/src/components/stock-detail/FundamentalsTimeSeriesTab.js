import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiJson } from '../../hooks/useApiQuery';
import { queryKeys } from '../../utils/queryKeys';
import { formatNumber } from '../../contracts/formatting';
import { metricLabel } from '../../utils/metricLabels';
import styles from './FundamentalsTimeSeriesTab.module.css';
import {
  Bar,
  BarChart,
  Legend,
  LabelList,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const FINANCIAL_GROUPS = [
  {
    key: 'income',
    label: 'GuV',
    metrics: ['revenue', 'operating_income', 'earnings', 'gross_profit', 'ebitda'],
  },
  {
    key: 'balance',
    label: 'Bilanz',
    metrics: ['total_assets', 'shareholders_equity', 'total_liabilities', 'total_debt', 'total_cash'],
  },
  {
    key: 'cashflow',
    label: 'Cashflow',
    metrics: ['operating_cashflow', 'free_cashflow'],
  },
];

const DEFAULT_FINANCIAL_METRICS = [
  'revenue',
  'operating_income',
  'earnings',
  'total_assets',
  'shareholders_equity',
  'total_liabilities',
  'operating_cashflow',
  'free_cashflow',
];

const BAR_COLORS = ['#2a6edb', '#e67e22', '#2ca02c', '#9467bd', '#d62728'];

function FundamentalsTimeSeriesTab({ stockId }) {
  const [valuationMetric, setValuationMetric] = useState('pe_ratio');
  const [valuationPeriod, setValuationPeriod] = useState('5y');
  const [financialFrequency, setFinancialFrequency] = useState('annual');
  const [financialPeriod, setFinancialPeriod] = useState('5y');
  const [selectedMetrics, setSelectedMetrics] = useState(DEFAULT_FINANCIAL_METRICS);

  const valuationQuery = useQuery({
    queryKey: queryKeys.stocks.timeseries(stockId, { metric: valuationMetric, period: valuationPeriod }),

    queryFn: ({ signal }) => {
      const params = new URLSearchParams({
        metric: valuationMetric,
        period: valuationPeriod,
      });
      return apiJson(`/stocks/${stockId}/fundamentals/timeseries?${params}`, { signal });
    },

    enabled: Boolean(stockId),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false
  });

  const sortedMetricsKey = useMemo(() => [...selectedMetrics].sort().join(','), [selectedMetrics]);

  const financialQuery = useQuery({
    queryKey: queryKeys.stocks.timeseries(stockId, {
      metrics: sortedMetricsKey,
      frequency: financialFrequency,
      period: financialPeriod,
    }),

    queryFn: ({ signal }) => {
      const params = new URLSearchParams({
        metrics: selectedMetrics.join(','),
        frequency: financialFrequency,
        period: financialPeriod,
      });
      return apiJson(`/stocks/${stockId}/fundamentals/timeseries?${params}`, { signal });
    },

    enabled: Boolean(stockId && selectedMetrics.length > 0),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false
  });

  const valuationData = useMemo(
    () =>
      (valuationQuery.data?.series || []).map((item) => ({
        date: item.date,
        value: item.value,
      })),
    [valuationQuery.data]
  );

  const financialSeries = useMemo(() => {
    if (!selectedMetrics.length) return [];
    return (financialQuery.data?.series || []).map((item) => ({
      ...item.values,
      date: item.date,
    }));
  }, [financialQuery.data, selectedMetrics.length]);

  const toggleMetric = (metric) => {
    setSelectedMetrics((current) => (
      current.includes(metric)
        ? current.filter((item) => item !== metric)
        : [...current, metric]
    ));
  };

  return (
    <div className={styles.tab}>
      <section className={styles.section}>
        <h3>Bewertungskennzahlen</h3>
        <div className={styles.controls}>
          <label>Kennzahl:</label>
          <select value={valuationMetric} onChange={(event) => setValuationMetric(event.target.value)}>
            <option value="pe_ratio">KGV (P/E)</option>
            <option value="price_to_sales">P/S</option>
            <option value="ev_ebit">EV/EBIT</option>
            <option value="price_to_book">P/B</option>
          </select>
          <label>Zeitraum:</label>
          <select value={valuationPeriod} onChange={(event) => setValuationPeriod(event.target.value)}>
            <option value="3y">3 Jahre</option>
            <option value="5y">5 Jahre</option>
            <option value="10y">10 Jahre</option>
          </select>
        </div>
        <ValuationChart
          data={valuationData}
          metric={valuationMetric}
          loading={valuationQuery.isLoading}
          error={valuationQuery.error ? 'Fehler beim Laden der Bewertungszeitreihe' : null}
        />
      </section>

      <section className={styles.section}>
        <h3>Finanzkennzahlen</h3>
        <div className={styles.controls}>
          <label>Darstellung:</label>
          <select value={financialFrequency} onChange={(event) => setFinancialFrequency(event.target.value)}>
            <option value="annual">Jährlich</option>
            <option value="quarterly">Quartal</option>
          </select>
          <label>Zeitraum:</label>
          <select
            value={financialPeriod}
            onChange={(event) => setFinancialPeriod(event.target.value)}
            disabled={financialFrequency === 'quarterly'}
          >
            <option value="3y">3 Jahre</option>
            <option value="5y">5 Jahre</option>
            <option value="10y">10 Jahre</option>
          </select>
          {financialFrequency === 'quarterly' && <span className={styles.controlHint}>letzte 5 Quartale</span>}
        </div>

        <div className={styles.metricSelection}>
          {FINANCIAL_GROUPS.map((group) => (
            <fieldset key={group.key}>
              <legend>{group.label}</legend>
              {group.metrics.map((metric) => (
                <label key={metric}>
                  <input
                    type="checkbox"
                    checked={selectedMetrics.includes(metric)}
                    onChange={() => toggleMetric(metric)}
                  />
                  {metricLabel(metric)}
                </label>
              ))}
            </fieldset>
          ))}
        </div>

        {selectedMetrics.length > 0 && financialQuery.isLoading && (
          <div className={styles.statusMessage}>Lade Finanzkennzahlen...</div>
        )}
        {selectedMetrics.length > 0 && financialQuery.error && (
          <div className={styles.statusMessage}>Fehler beim Laden der Finanzkennzahlen</div>
        )}
        {!financialQuery.isLoading && !financialQuery.error && !financialSeries.length && (
          <div className={styles.statusMessage}>
            Keine Finanzkennzahlen für die gewählte Darstellung verfügbar.
          </div>
        )}
        {!financialQuery.isLoading && !financialQuery.error && financialSeries.length > 0 && (
          <div className={styles.financialCharts}>
            {FINANCIAL_GROUPS.map((group) => {
              const metrics = group.metrics.filter((metric) => selectedMetrics.includes(metric));
              if (!metrics.length) return null;
              return (
                <FinancialChart
                  key={group.key}
                  title={group.label}
                  data={financialSeries}
                  metrics={metrics}
                />
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function ValuationChart({ data, metric, loading, error }) {
  if (loading) return <div className={styles.statusMessage}>Lade Daten...</div>;
  if (error) return <div className={styles.statusMessage}>{error}</div>;
  if (!data || !data.length) return <div className={styles.statusMessage}>Keine Bewertungsdaten verfügbar.</div>;
  return (
    <div className={styles.timeseriesChart}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <XAxis
            dataKey="date"
            tick={{ fontSize: 12 }}
            tickFormatter={formatAxisDate}
            axisLine={false}
            tickLine={false}
          />
          <YAxis />
          <Tooltip content={<ValueTooltip metrics={[metric]} />} />
          <Legend />
          <Line type="monotone" dataKey="value" name={metricLabel(metric)} stroke="#2a6edb" dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function FinancialChart({ title, data, metrics }) {
  return (
    <div className={styles.financialChart}>
      <h4>{title}</h4>
      <ResponsiveContainer width="100%" height={320}>
        <BarChart
          data={data}
          barGap={8}
          barCategoryGap="10%"
          barSize={55}
          margin={{ top: 28, right: 12, bottom: 8, left: 12 }}
        >
          <XAxis
            dataKey="date"
            tick={{ fontSize: 13 }}
            tickFormatter={formatAxisDate}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip content={<ValueTooltip metrics={metrics} />} />
          <Legend itemSorter={(item) => metrics.indexOf(item.dataKey)} />
          {metrics.map((metric, index) => (
            <Bar
              key={metric}
              dataKey={metric}
              name={metricLabel(metric)}
              fill={BAR_COLORS[index % BAR_COLORS.length]}
              radius={[6, 6, 0, 0]}
            >
              <LabelList
                dataKey={metric}
                position="top"
                formatter={formatCompactValue}
                style={{ fontSize: 12, fill: '#334155' }}
              />
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function ValueTooltip({ active, payload, label, metrics }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className={styles.chartTooltip}>
      <div className={styles.chartTooltipDate}>{formatTooltipDate(label)}</div>
      {metrics.map((metric) => {
        const item = payload.find((entry) => entry.dataKey === metric)
          || (metrics.length === 1 ? payload[0] : null);
        return item && item.value !== null && item.value !== undefined ? (
          <div key={metric}>{metricLabel(metric)}: {formatNumber(Number(item.value), 2)}</div>
        ) : null;
      })}
    </div>
  );
}

function formatAxisDate(dateString) {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return dateString;
  return date.toLocaleDateString('de-DE', {
    month: 'short',
    year: '2-digit',
  });
}

function formatTooltipDate(dateString) {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return dateString;
  return date.toLocaleDateString('de-DE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatCompactValue(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '';
  const absolute = Math.abs(number);
  if (absolute >= 1e9) return `${(number / 1e9).toFixed(1)} Mrd.`;
  if (absolute >= 1e6) return `${(number / 1e6).toFixed(1)} Mio.`;
  return number.toLocaleString('de-DE', { maximumFractionDigits: 0 });
}

export default FundamentalsTimeSeriesTab;
