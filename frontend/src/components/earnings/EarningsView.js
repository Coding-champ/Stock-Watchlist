import React, { useMemo, useState } from 'react';
import '../../styles/skeletons.css';
import { useQueries, useQuery } from '@tanstack/react-query';
import { apiJson } from '../../hooks/useApiQuery';
import { queryKeys } from '../../utils/queryKeys';
import styles from './EarningsView.module.css';

function extractEarningsItems(data) {
  if (!data) return [];

  if (Array.isArray(data.earnings_dates) && data.earnings_dates.length > 0) {
    return data.earnings_dates.map((ed) => ({
      raw: ed,
      date: ed.date,
      eps_estimate: ed.eps_estimate ?? ed['EPS Estimate'] ?? ed.EPS ?? null,
      reported_eps: ed.reported_eps ?? ed['Reported EPS'] ?? null,
      surprise: ed.surprise ?? ed['Surprise(%)'] ?? null,
    }));
  }

  if (data.calendar && data.calendar['Earnings Date']) {
    const list = data.calendar['Earnings Date'];
    if (Array.isArray(list)) {
      return list.map((d) => ({ raw: d, date: d }));
    }
    if (list) {
      return [{ raw: list, date: list }];
    }
  }

  if (data.next_earnings_date) {
    const epoch = Number(data.next_earnings_date);
    if (!Number.isNaN(epoch) && epoch > 0) {
      const maybeMs = epoch > 1e12 ? epoch : epoch * 1000;
      return [{
        raw: data,
        date: new Date(maybeMs).toISOString(),
        eps_estimate: data.forward_eps ?? null,
      }];
    }
  }

  return [];
}

function getTimingIndicator(entry) {
  const raw = entry.raw || {};
  let ts =
    raw.earningsCallTimestampStart ||
    raw.earningsCallTimestampEnd ||
    raw.earnings_call_timestamp ||
    raw.call ||
    raw.time ||
    null;

  if (!ts && entry.date && typeof entry.date === 'string' && entry.date.includes('T')) {
    ts = entry.date;
  }

  let dateObj = null;
  if (ts) {
    const n = Number(ts);
    if (!Number.isNaN(n)) {
      const maybeMs = n > 1e12 ? n : n * 1000;
      dateObj = new Date(maybeMs);
    } else {
      dateObj = new Date(ts);
    }
  } else if (entry.parsed_date) {
    dateObj = entry.parsed_date;
  }

  if (!dateObj || Number.isNaN(dateObj.getTime())) {
    return { label: 'Unknown', icon: '❓', title: 'Zeitpunkt unbekannt' };
  }

  const tz = entry.timezone || null;
  let localHour = null;
  let localMinute = null;
  if (tz) {
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: tz,
      }).formatToParts(dateObj);
      const hourPart = parts.find((p) => p.type === 'hour');
      const minutePart = parts.find((p) => p.type === 'minute');
      if (hourPart && minutePart) {
        localHour = Number(hourPart.value);
        localMinute = Number(minutePart.value);
      }
    } catch (_) {
      localHour = dateObj.getHours();
      localMinute = dateObj.getMinutes();
    }
  } else {
    localHour = dateObj.getHours();
    localMinute = dateObj.getMinutes();
  }

  if (localHour === null) {
    return { label: 'Unknown', icon: '❓', title: 'Zeitpunkt unbekannt' };
  }

  const before = localHour < 9 || (localHour === 9 && localMinute < 30);
  const after = localHour > 16 || (localHour === 16 && localMinute >= 0);

  if (before) {
    return { label: 'Before Market', icon: '🌅', title: `Before Market — ${dateObj.toLocaleString('sv-SE')} (${tz || 'local'})` };
  }
  if (after) {
    return { label: 'After Market', icon: '🌇', title: `After Market — ${dateObj.toLocaleString('sv-SE')} (${tz || 'local'})` };
  }
  return { label: 'During Market', icon: '⚡', title: `During Market — ${dateObj.toLocaleString('sv-SE')} (${tz || 'local'})` };
}

const formatDateShort = (d) => new Date(d).toLocaleDateString();

const EarningsView = () => {
  const [groupByDate, setGroupByDate] = useState(false);

  const stocksQuery = useQuery({
    queryKey: queryKeys.stocks.list({ limit: 100 }),
    queryFn: ({ signal }) => apiJson('/stocks?limit=100', { signal }),
    staleTime: 60 * 1000,
    refetchOnWindowFocus: false
  });

  const stocks = useMemo(
    () => (Array.isArray(stocksQuery.data) ? stocksQuery.data : []),
    [stocksQuery.data]
  );

  const calendarQueries = useQueries({
    queries: stocks.map((stock) => ({
      queryKey: queryKeys.stocks.calendar(stock.id),
      queryFn: ({ signal }) => apiJson(`/stocks/${stock.id}/calendar`, { signal }),
      staleTime: 60 * 1000,
      refetchOnWindowFocus: false,
      retry: false,
    })),
  });

  const baseEarnings = useMemo(() => {
    if (!stocks.length) return [];
    const collected = [];
    const today = new Date();

    stocks.forEach((stock, idx) => {
      const data = calendarQueries[idx]?.data;
      if (!data) return;

      const items = extractEarningsItems(data);
      for (const ed of items) {
        if (!ed || !ed.date) continue;
        const parsed = typeof ed.date === 'number'
          ? new Date(ed.date > 1e12 ? ed.date : ed.date * 1000)
          : new Date(ed.date);
        if (Number.isNaN(parsed.getTime())) continue;

        const diffDays = (parsed - today) / (1000 * 60 * 60 * 24);
        if (diffDays < -1) continue;

        collected.push({
          stock_id: stock.id,
          ticker: stock.ticker_symbol || stock.ticker || stock.symbol || '',
          name: stock.name || '',
          date: ed.date,
          parsed_date: parsed,
          eps_estimate: ed.eps_estimate ?? ed.EPS ?? ed['EPS Estimate'] ?? null,
          reported_eps: ed.reported_eps ?? ed['Reported EPS'] ?? null,
          surprise: ed.surprise ?? ed['Surprise(%)'] ?? null,
          timezone: null,
          exchange: stock.exchange || null,
          raw: ed.raw || ed,
        });
      }
    });

    collected.sort((a, b) => a.parsed_date - b.parsed_date);
    return collected;
  }, [stocks, calendarQueries]);

  const idsWithEarnings = useMemo(
    () => Array.from(new Set(baseEarnings.map((item) => item.stock_id))),
    [baseEarnings]
  );

  const extendedQueries = useQueries({
    queries: idsWithEarnings.map((stockId) => ({
      queryKey: queryKeys.stocks.extended(stockId),
      queryFn: ({ signal }) => apiJson(`/stocks/${stockId}/extended-data`, { signal }),
      staleTime: 5 * 60 * 1000,
      refetchOnWindowFocus: false,
      retry: false,
    })),
  });

  const { tzById, loadingExtendedIds } = useMemo(() => {
    const map = {};
    const loadingIds = new Set();
    idsWithEarnings.forEach((stockId, idx) => {
      const q = extendedQueries[idx];
      if (!q) return;
      if (q.isLoading) {
        loadingIds.add(stockId);
      }
      const ext = q.data;
      const tz =
        ext?.price_data?.market_data?.timezone ||
        ext?.price_data?.timezone ||
        null;
      if (tz) {
        map[stockId] = tz;
      }
    });
    return { tzById: map, loadingExtendedIds: loadingIds };
  }, [idsWithEarnings, extendedQueries]);

  const earnings = useMemo(
    () =>
      baseEarnings.map((entry) => ({
        ...entry,
        timezone: tzById[entry.stock_id] || entry.timezone,
      })),
    [baseEarnings, tzById]
  );

  const grouped = useMemo(() => {
    if (!groupByDate) return null;
    const map = new Map();
    for (const entry of earnings) {
      const day = entry.parsed_date.toISOString().slice(0, 10);
      if (!map.has(day)) map.set(day, []);
      map.get(day).push(entry);
    }
    return Array.from(map.entries()).map(([day, items]) => ({
      day,
      items,
      isDayLoading: items.some((item) => loadingExtendedIds.has(item.stock_id)),
    }));
  }, [earnings, groupByDate, loadingExtendedIds]);

  const loading = stocksQuery.isLoading || (stocks.length > 0 && calendarQueries.some((q) => q.isLoading) && baseEarnings.length === 0);
  const error = stocksQuery.error ? 'Earnings konnten nicht geladen werden.' : null;

  return (
    <div className="panel">
      <div className="panel__title-group">
        <div className="panel__eyebrow">Earnings</div>
        <div className="panel__title">Earnings-Kalender</div>
        <div className="panel__subtitle">Ticker-Info und Earnings-Datum</div>
        <div className={styles.groupByWrapper}>
          <label className={styles.groupByLabel}>
            <input type="checkbox" checked={groupByDate} onChange={(e) => setGroupByDate(e.target.checked)} />
            <span className={styles.groupByText}>Group by date</span>
          </label>
        </div>
      </div>

      {loading && <div className="loading">Lade Earnings…</div>}
      {error && <div className="error">{error}</div>}

      {!loading && !error && (
        <div className="earnings-table-wrapper">
          {groupByDate && grouped ? (
            <table className="table">
              <thead>
                <tr>
                  <th className={styles.dateColumn}>Datum</th>
                  <th>Ticker</th>
                  <th>Name</th>
                  <th className={styles.epsColumn}>EPS Schätzung</th>
                  <th className={styles.epsColumn}>Berichtete EPS</th>
                  <th className={styles.epsColumn}>Surprise %</th>
                </tr>
              </thead>
              {grouped.map(({ day, items, isDayLoading }) => (
                <tbody key={day}>
                  <tr className="earnings-date-header-row">
                    <td colSpan={6} className="earnings-date-header">
                      {formatDateShort(day)} — {items.length} item(s)
                      {isDayLoading ? <span className="day-spinner" aria-hidden="true" /> : null}
                    </td>
                  </tr>
                  {items.map((e, idx) => {
                    const timing = getTimingIndicator(e);
                    return (
                      <tr key={`${e.ticker}-${e.date}-${idx}`}>
                        <td className={styles.dateCell} title={timing.title}>
                          {new Date(e.parsed_date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} {timing.icon}
                        </td>
                        <td className="ticker">{e.ticker}</td>
                        <td className={styles.nameColumn}>{e.name}</td>
                        <td className={styles.numericCell}>{e.eps_estimate ?? '-'}</td>
                        <td className={styles.numericCell}>{e.reported_eps ?? '-'}</td>
                        <td className={styles.numericCell}>{(e.surprise !== null && e.surprise !== undefined) ? String(e.surprise) : '-'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              ))}
            </table>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Datum</th>
                  <th>Ticker</th>
                  <th>Name</th>
                  <th>EPS Schätzung</th>
                  <th>Berichtete EPS</th>
                  <th>Surprise %</th>
                </tr>
              </thead>
              <tbody>
                {earnings.length === 0 && (
                  <tr>
                    <td colSpan={6} className="earnings-empty">Keine bevorstehenden Earnings gefunden.</td>
                  </tr>
                )}
                {earnings.map((e, idx) => {
                  const timing = getTimingIndicator(e);
                  return (
                    <tr key={`${e.ticker}-${e.date}-${idx}`}>
                      <td className={styles.dateCell} title={timing.title}>
                        {new Date(e.parsed_date).toLocaleDateString()} {new Date(e.parsed_date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} <span className={styles.timingIcon}>{timing.icon}</span>
                      </td>
                      <td className="ticker">{e.ticker}</td>
                      <td className={styles.nameColumn}>{e.name}</td>
                      <td className={styles.numericCell}>{e.eps_estimate ?? '-'}</td>
                      <td className={styles.numericCell}>{e.reported_eps ?? '-'}</td>
                      <td className={styles.numericCell}>{(e.surprise !== null && e.surprise !== undefined) ? String(e.surprise) : '-'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
};

export default EarningsView;
