import React, { useEffect, useMemo, useRef, useState } from 'react';
import API_BASE from '../../config';
import styles from './ScreenerView.module.css';

const INITIAL_FILTERS = {
  q: '',
  country: '',
  sector: '',
  industry: '',
  observation_reason: '',
  // technical
  price_vs_sma50: '', // above|below
  price_vs_sma200: '', // above|below
  rsi_min: '',
  rsi_max: '',
  stochastic_status: '', // oversold|overbought|neutral
  // beta
  beta_min: '',
  beta_max: '',
  // extended fundamentals / valuation
  market_cap_min: '',
  market_cap_max: '',
  pe_ratio_min: '',
  pe_ratio_max: '',
  price_to_sales_min: '',
  price_to_sales_max: '',
  earnings_growth_min: '',
  earnings_growth_max: '',
  revenue_growth_min: '',
  revenue_growth_max: '',
  // fundamentals
  profit_margin_min: '',
  roe_min: '',
  current_ratio_min: '',
  quick_ratio_min: '',
  operating_cashflow_min: '',
  free_cashflow_min: '',
  shareholders_equity_min: '',
  total_assets_min: '',
  debt_to_equity_max: '',
  total_liabilities_max: '',
};

const ScreenerView = () => {
  const [facets, setFacets] = useState({ countries: [], sectors: [], industries: [], observation_reasons: [] });
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [results, setResults] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sort, setSort] = useState('ticker_symbol');
  const [order, setOrder] = useState('asc');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const scrollRef = useRef(null);
  const [hasLeftShadow, setHasLeftShadow] = useState(false);
  const [hasRightShadow, setHasRightShadow] = useState(false);

  // Load facets
  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/screener/filters`, { signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        setFacets({
          countries: Array.isArray(data?.countries) ? data.countries : [],
          sectors: Array.isArray(data?.sectors) ? data.sectors : [],
          industries: Array.isArray(data?.industries) ? data.industries : [],
          observation_reasons: Array.isArray(data?.observation_reasons) ? data.observation_reasons : [],
        });
      } catch (e) {
        if (e.name !== 'AbortError') {
          // ignore silently for facets
        }
      }
    })();
    return () => controller.abort();
  }, []);

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, val]) => {
      if (val !== '' && val !== null && val !== undefined) {
        params.set(key, String(val));
      }
    });
    params.set('page', String(page));
    params.set('page_size', String(pageSize));
    params.set('sort', sort);
    params.set('order', order);
    return params.toString();
  }, [filters, page, pageSize, sort, order]);

  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`${API_BASE}/screener/run?${queryString}`, { signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        setResults(Array.isArray(data?.results) ? data.results : []);
        setTotal(typeof data?.total === 'number' ? data.total : 0);
      } catch (e) {
        if (e.name !== 'AbortError') {
          setError('Screener konnte nicht geladen werden');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    })();
    return () => controller.abort();
  }, [queryString]);

  // Scroll shadow updater
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () => {
      const max = el.scrollWidth - el.clientWidth;
      const left = el.scrollLeft > 0;
      const right = el.scrollLeft < max - 1; // tolerance
      setHasLeftShadow(left);
      setHasRightShadow(right);
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      el.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [results, page, pageSize, filtersOpen, loading]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const updateFilter = (key, value) => {
    setPage(1);
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const toggleSort = (key) => {
    setPage(1);
    if (sort === key) {
      setOrder(order === 'asc' ? 'desc' : 'asc');
    } else {
      setSort(key);
      setOrder('asc');
    }
  };

  const clearFilters = () => {
    setFilters(INITIAL_FILTERS);
    setPage(1);
  };

  const toFiniteNumber = (v) => {
    if (v === null || v === undefined || (typeof v === 'string' && v.trim() === '')) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };

  const fmtNum = (v, digits = 2) => {
    const n = toFiniteNumber(v);
    return n !== null ? n.toFixed(digits) : '—';
  };

  const fmtPct = (v, digits = 2) => {
    const n = toFiniteNumber(v);
    return n !== null ? `${(n * 100).toFixed(digits)}%` : '—';
  };

  const fmtMarketCap = (v) => {
    const mc = toFiniteNumber(v);
    if (mc === null || mc === 0) return '—';
    return mc >= 1e9 ? `${(mc / 1e9).toFixed(2)}B` : `${(mc / 1e6).toFixed(2)}M`;
  };

  return (
    <div className="panel">
      <div className="panel__title-group">
        <div className="panel__eyebrow">Screener</div>
        <div className="panel__title">Aktien-Screener</div>
        <div className="panel__subtitle">Filtere nach Stammdaten, Technik (SMA) und Kennzahlen.</div>
      </div>
      <div className={`panel__body ${styles.body}`}>
        <div className="panel__toolbar">
          <div className="panel__toolbar-row">
            <div className={`search-field ${styles.searchField}`}>
              <span className="search-field__icon">🔎</span>
              <input
                className="search-field__input"
                placeholder="Suche Ticker oder Name"
                value={filters.q}
                onChange={(e) => updateFilter('q', e.target.value)}
              />
            </div>
            <select value={filters.country} onChange={(e) => updateFilter('country', e.target.value)}>
              <option value="">Land</option>
              {facets.countries.map((c) => (<option key={c} value={c}>{c}</option>))}
            </select>
            <select value={filters.sector} onChange={(e) => updateFilter('sector', e.target.value)}>
              <option value="">Sektor</option>
              {facets.sectors.map((s) => (<option key={s} value={s}>{s}</option>))}
            </select>
            <select value={filters.industry} onChange={(e) => updateFilter('industry', e.target.value)}>
              <option value="">Industrie</option>
              {facets.industries.map((i) => (<option key={i} value={i}>{i}</option>))}
            </select>
            <select value={filters.observation_reason} onChange={(e) => updateFilter('observation_reason', e.target.value)}>
              <option value="">Beobachtung (Reason)</option>
              {facets.observation_reasons.map((r) => (<option key={r} value={r}>{r}</option>))}
            </select>
          </div>
          <div className="panel__toolbar-row">
            <button className="btn btn--ghost" type="button" onClick={()=> setFiltersOpen(o => !o)}>
              {filtersOpen ? '▾ Filter ausblenden' : '▸ Filter anzeigen'}
            </button>
          </div>

          {filtersOpen && (
            <div className={`filter-collapse ${styles.filterCollapse}`}>
              <div className="panel__toolbar-row">
                <select value={filters.price_vs_sma50} onChange={(e) => updateFilter('price_vs_sma50', e.target.value)}>
                  <option value="">Preis vs SMA50</option>
                  <option value="above">Über SMA50</option>
                  <option value="below">Unter SMA50</option>
                </select>
                <select value={filters.price_vs_sma200} onChange={(e) => updateFilter('price_vs_sma200', e.target.value)}>
                  <option value="">Preis vs SMA200</option>
                  <option value="above">Über SMA200</option>
                  <option value="below">Unter SMA200</option>
                </select>
                <input title="Relative Strength Index: Werte <30 oft überverkauft" type="number" inputMode="decimal" step="1" placeholder="RSI ≥" value={filters.rsi_min}
                  onChange={(e) => updateFilter('rsi_min', e.target.value)} className={styles.inputSm} />
                <input title="RSI >70 oft überkauft" type="number" inputMode="decimal" step="1" placeholder="RSI ≤" value={filters.rsi_max}
                  onChange={(e) => updateFilter('rsi_max', e.target.value)} className={styles.inputSm} />
                <select value={filters.stochastic_status} onChange={(e) => updateFilter('stochastic_status', e.target.value)}>
                  <option value="">Stoch. Zustand</option>
                  <option value="oversold">Überverkauft (≤20)</option>
                  <option value="overbought">Überkauft (≥80)</option>
                  <option value="neutral">Neutral</option>
                </select>
                <input type="number" inputMode="decimal" step="0.1" placeholder="β min" value={filters.beta_min}
                  onChange={(e) => updateFilter('beta_min', e.target.value)} className={styles.inputSm} />
                <input type="number" inputMode="decimal" step="0.1" placeholder="β max" value={filters.beta_max}
                  onChange={(e) => updateFilter('beta_max', e.target.value)} className={styles.inputSm} />
              </div>

              <div className="panel__toolbar-row">
                <input type="number" inputMode="decimal" step="100000000" placeholder="Market Cap ≥" value={filters.market_cap_min}
                  onChange={(e) => updateFilter('market_cap_min', e.target.value)} className={styles.inputLg} />
                <input type="number" inputMode="decimal" step="100000000" placeholder="Market Cap ≤" value={filters.market_cap_max}
                  onChange={(e) => updateFilter('market_cap_max', e.target.value)} className={styles.inputLg} />
                <input type="number" inputMode="decimal" step="0.1" placeholder="KGV ≥" value={filters.pe_ratio_min}
                  onChange={(e) => updateFilter('pe_ratio_min', e.target.value)} className={styles.inputSm} />
                <input type="number" inputMode="decimal" step="0.1" placeholder="KGV ≤" value={filters.pe_ratio_max}
                  onChange={(e) => updateFilter('pe_ratio_max', e.target.value)} className={styles.inputSm} />
                <input type="number" inputMode="decimal" step="0.1" placeholder="KUV ≥" value={filters.price_to_sales_min}
                  onChange={(e) => updateFilter('price_to_sales_min', e.target.value)} className={styles.inputSm} />
                <input type="number" inputMode="decimal" step="0.1" placeholder="KUV ≤" value={filters.price_to_sales_max}
                  onChange={(e) => updateFilter('price_to_sales_max', e.target.value)} className={styles.inputSm} />
                <input title="Jahres-Wachstum Gewinn (Dezimal, 0.15 = 15%)" type="number" inputMode="decimal" step="0.01" placeholder="Earnings Growth ≥" value={filters.earnings_growth_min}
                  onChange={(e) => updateFilter('earnings_growth_min', e.target.value)} className={styles.inputLg} />
                <input title="Obergrenze Gewinnwachstum" type="number" inputMode="decimal" step="0.01" placeholder="Earnings Growth ≤" value={filters.earnings_growth_max}
                  onChange={(e) => updateFilter('earnings_growth_max', e.target.value)} className={styles.inputLg} />
                <input title="Jahres-Wachstum Umsatz (Dezimal)" type="number" inputMode="decimal" step="0.01" placeholder="Revenue Growth ≥" value={filters.revenue_growth_min}
                  onChange={(e) => updateFilter('revenue_growth_min', e.target.value)} className={styles.inputLg} />
                <input title="Obergrenze Umsatzwachstum" type="number" inputMode="decimal" step="0.01" placeholder="Revenue Growth ≤" value={filters.revenue_growth_max}
                  onChange={(e) => updateFilter('revenue_growth_max', e.target.value)} className={styles.inputLg} />
              </div>

              <div className="panel__toolbar-row">
                <input type="number" inputMode="decimal" step="0.1" placeholder="Profit Margin ≥" value={filters.profit_margin_min}
                  onChange={(e) => updateFilter('profit_margin_min', e.target.value)} className={styles.inputXl} />
                <input type="number" inputMode="decimal" step="0.1" placeholder="ROE ≥" value={filters.roe_min}
                  onChange={(e) => updateFilter('roe_min', e.target.value)} className={styles.inputMd} />
                <input type="number" inputMode="decimal" step="0.01" placeholder="Current Ratio ≥" value={filters.current_ratio_min}
                  onChange={(e) => updateFilter('current_ratio_min', e.target.value)} className={styles.inputXl} />
                <input type="number" inputMode="decimal" step="0.01" placeholder="Quick Ratio ≥" value={filters.quick_ratio_min}
                  onChange={(e) => updateFilter('quick_ratio_min', e.target.value)} className={styles.inputLg} />
              </div>

              <div className="panel__toolbar-row">
                <input type="number" inputMode="decimal" step="1000000" placeholder="Oper. Cashflow ≥" value={filters.operating_cashflow_min}
                  onChange={(e) => updateFilter('operating_cashflow_min', e.target.value)} className={styles.input2xl} />
                <input type="number" inputMode="decimal" step="1000000" placeholder="Free Cashflow ≥" value={filters.free_cashflow_min}
                  onChange={(e) => updateFilter('free_cashflow_min', e.target.value)} className={styles.input2xl} />
                <input type="number" inputMode="decimal" step="1000000" placeholder="Eigenkapital ≥" value={filters.shareholders_equity_min}
                  onChange={(e) => updateFilter('shareholders_equity_min', e.target.value)} className={styles.input2xl} />
                <input type="number" inputMode="decimal" step="1000000" placeholder="Vermögenswerte ≥" value={filters.total_assets_min}
                  onChange={(e) => updateFilter('total_assets_min', e.target.value)} className={styles.input2xl} />
                <input type="number" inputMode="decimal" step="0.01" placeholder="Debt/Equity ≤" value={filters.debt_to_equity_max}
                  onChange={(e) => updateFilter('debt_to_equity_max', e.target.value)} className={styles.inputLg} />
                <input type="number" inputMode="decimal" step="1000000" placeholder="Verbindlichkeiten ≤" value={filters.total_liabilities_max}
                  onChange={(e) => updateFilter('total_liabilities_max', e.target.value)} className={styles.input2xl} />
              </div>
            </div>
          )}
          <div className="panel__toolbar-row">
            <button className="btn btn--ghost" onClick={clearFilters}>Zurücksetzen</button>
          </div>
        </div>

        <div className={`panel ${styles.resultsPanel}`}>
          <div className="panel__title">Ergebnisse</div>
          {error && <div className={styles.errorMessage}>{error}</div>}
          {loading ? (
            <div className={styles.statusText}>Laden …</div>
          ) : (
            <div
              ref={scrollRef}
              className={`scroll-shadow ${styles.tableScroll}${hasLeftShadow ? ' has-left' : ''}${hasRightShadow ? ' has-right' : ''}`}
            >
              <table className="table">
                <thead>
                  <tr>
                    <th role="button" onClick={() => toggleSort('ticker_symbol')}>Ticker {sort==='ticker_symbol' ? (order==='asc'?'▲':'▼') : ''}</th>
                    <th role="button" onClick={() => toggleSort('name')}>Name {sort==='name' ? (order==='asc'?'▲':'▼') : ''}</th>
                    <th role="button" onClick={() => toggleSort('country')}>Land {sort==='country' ? (order==='asc'?'▲':'▼') : ''}</th>
                    <th role="button" onClick={() => toggleSort('sector')}>Sektor {sort==='sector' ? (order==='asc'?'▲':'▼') : ''}</th>
                    <th role="button" onClick={() => toggleSort('industry')}>Industrie {sort==='industry' ? (order==='asc'?'▲':'▼') : ''}</th>
                    <th role="button" onClick={() => toggleSort('e_market_cap')}>MCap {sort==='e_market_cap' ? (order==='asc'?'▲':'▼') : ''}</th>
                    <th role="button" onClick={() => toggleSort('e_pe_ratio')}>KGV {sort==='e_pe_ratio' ? (order==='asc'?'▲':'▼') : ''}</th>
                    <th role="button" onClick={() => toggleSort('e_price_to_sales')}>KUV {sort==='e_price_to_sales' ? (order==='asc'?'▲':'▼') : ''}</th>
                    <th role="button" onClick={() => toggleSort('e_earnings_growth')}>Earnings Gr. {sort==='e_earnings_growth' ? (order==='asc'?'▲':'▼') : ''}</th>
                    <th role="button" onClick={() => toggleSort('e_revenue_growth')}>Revenue Gr. {sort==='e_revenue_growth' ? (order==='asc'?'▲':'▼') : ''}</th>
                    <th role="button" onClick={() => toggleSort('e_beta')}>β {sort==='e_beta' ? (order==='asc'?'▲':'▼') : ''}</th>
                    <th role="button" onClick={() => toggleSort('lf_profit_margin')}>Profit Margin {sort==='lf_profit_margin' ? (order==='asc'?'▲':'▼') : ''}</th>
                    <th role="button" onClick={() => toggleSort('lf_return_on_equity')}>ROE {sort==='lf_return_on_equity' ? (order==='asc'?'▲':'▼') : ''}</th>
                    <th role="button" onClick={() => toggleSort('lf_current_ratio')}>Current Ratio {sort==='lf_current_ratio' ? (order==='asc'?'▲':'▼') : ''}</th>
                    <th role="button" onClick={() => toggleSort('ti_rsi')}>RSI {sort==='ti_rsi' ? (order==='asc'?'▲':'▼') : ''}</th>
                    <th role="button" onClick={() => toggleSort('ti_stoch_k')}>Stoch %K {sort==='ti_stoch_k' ? (order==='asc'?'▲':'▼') : ''}</th>
                  </tr>
                </thead>
                <tbody>
                  {results.length === 0 ? (
                    <tr><td colSpan={16} className={styles.statusText}>Keine Ergebnisse</td></tr>
                  ) : (
                    results.map(row => (
                      <tr key={row.id}>
                        <td>{row.ticker_symbol}</td>
                        <td>{row.name}</td>
                        <td>{row.country || '-'}</td>
                        <td>{row.sector || '-'}</td>
                        <td>{row.industry || '-'}</td>
                        <td>{fmtMarketCap(row.e_market_cap)}</td>
                        <td>{fmtNum(row.e_pe_ratio, 2)}</td>
                        <td>{fmtNum(row.e_price_to_sales, 2)}</td>
                        <td>{fmtPct(row.e_earnings_growth, 2)}</td>
                        <td>{fmtPct(row.e_revenue_growth, 2)}</td>
                        <td>{fmtNum(row.e_beta, 2)}</td>
                        <td>{fmtNum(row.lf_profit_margin, 2)}</td>
                        <td>{fmtNum(row.lf_return_on_equity, 2)}</td>
                        <td>{fmtNum(row.lf_current_ratio, 2)}</td>
                        <td>{fmtNum(row.ti_rsi, 0)}</td>
                        <td>{fmtNum(row.ti_stoch_k, 0)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
          {!loading && (
            <div className={styles.pagination}>
              <div className={styles.paginationControls}>
                <button className="btn btn--ghost" disabled={page<=1} onClick={() => setPage(1)}>«</button>
                <button className="btn btn--ghost" disabled={page<=1} onClick={() => setPage(p => Math.max(1, p-1))}>‹</button>
                <span className={styles.pageInfo}>Seite {page} / {totalPages}</span>
                <button className="btn btn--ghost" disabled={page>=totalPages} onClick={() => setPage(p => Math.min(totalPages, p+1))}>›</button>
                <button className="btn btn--ghost" disabled={page>=totalPages} onClick={() => setPage(totalPages)}>»</button>
              </div>
              <div>
                <select value={pageSize} onChange={(e)=>{ setPage(1); setPageSize(parseInt(e.target.value, 10)); }}>
                  {[10,25,50,100].map(ps => (<option key={ps} value={ps}>{ps} / Seite</option>))}
                </select>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ScreenerView;
