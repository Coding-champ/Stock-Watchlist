import React from 'react';
import { formatNumber, formatPrice } from '../../utils/currencyUtils';
import { formatFundamentalQuarter } from '../../hooks/useStockDetailData';

export function formatLargeNumber(value) {
  if (value === null || value === undefined) return '-';
  const numVal = typeof value === 'number' ? value : Number(String(value).replace(/[,\s]/g, ''));
  if (typeof numVal === 'number' && !Number.isNaN(numVal)) {
    if (value >= 1e12) return `${(value / 1e12).toFixed(2)}T`;
    if (value >= 1e9) return `${(value / 1e9).toFixed(2)}B`;
    if (value >= 1e6) return `${(value / 1e6).toFixed(2)}M`;
    if (value >= 1e3) return `${(value / 1e3).toFixed(2)}K`;
    return numVal.toFixed(2);
  }
  return '-';
}

export function formatDetailDate(timestamp) {
  if (!timestamp) return '-';
  try {
    if (typeof timestamp === 'number') return new Date(timestamp * 1000).toLocaleDateString('de-DE');
    return new Date(timestamp).toLocaleDateString('de-DE');
  } catch {
    return '-';
  }
}

export function FundamentalsOverviewTab({ stock, extendedData, latestFundamentals }) {
  const formatPercentAsIs = (value) => formatNumber(value, 2, '%');
  const formatPercentFromDecimal = (value) => formatNumber(value * 100, 2, '%');
  const fundamentalQuarter = formatFundamentalQuarter(latestFundamentals);
  const earningsGrowth =
    latestFundamentals?.earnings_growth ??
    extendedData?.financial_ratios?.earnings_growth ??
    extendedData?.earnings_growth;
  const revenueGrowth =
    latestFundamentals?.revenue_growth ??
    extendedData?.financial_ratios?.revenue_growth ??
    extendedData?.revenue_growth;

  return (
    <div className="tab-panel">
      <div className="data-section">
        <h3>📈 Preisdaten</h3>
        <div className="detail-grid">
          <div className="detail-item">
            <strong>Aktueller Kurs</strong>
            {formatPrice(extendedData?.price_data?.current_price, stock)}
          </div>
          <div className="detail-item">
            <strong>Tageshoch</strong>
            {formatPrice(extendedData?.price_data?.day_high, stock)}
          </div>
          <div className="detail-item">
            <strong>Tagestief</strong>
            {formatPrice(extendedData?.price_data?.day_low, stock)}
          </div>
          <div className="detail-item">
            <strong>52-Wochen Hoch</strong>
            {formatPrice(extendedData?.price_data?.fifty_two_week_high, stock)}
          </div>
          <div className="detail-item">
            <strong>52-Wochen Tief</strong>
            {formatPrice(extendedData?.price_data?.fifty_two_week_low, stock)}
          </div>
          <div className="detail-item">
            <strong>All-Time High</strong>
            {formatPrice(extendedData?.price_data?.all_time_high, stock)}
          </div>
          <div className="detail-item">
            <strong>All-Time Low</strong>
            {formatPrice(extendedData?.price_data?.all_time_low, stock)}
          </div>
          <div className="detail-item">
            <strong>50-Tage SMA</strong>
            {formatPrice(extendedData?.price_data?.fifty_day_average, stock)}
          </div>
          <div className="detail-item">
            <strong>200-Tage SMA</strong>
            {formatPrice(extendedData?.price_data?.two_hundred_day_average, stock)}
          </div>
        </div>
      </div>

      <div className="data-section">
        <h3>Finanzielle Kennzahlen</h3>
        <div className="detail-grid">
          <div className="detail-item">
            <strong>Marktkapitalisierung</strong>
            {formatLargeNumber(extendedData?.financial_ratios?.market_cap)}
          </div>
          <div className="detail-item">
            <strong>Enterprise Value</strong>
            {formatLargeNumber(extendedData?.enterprise_value ?? extendedData?.financial_ratios?.enterprise_value)}
          </div>
          <div className="detail-item">
            <strong>PEG-Ratio</strong>
            {formatNumber(extendedData?.financial_ratios?.peg_ratio)}
          </div>
          <div className="detail-item">
            <strong>Kurs-Gewinn (P/E)</strong>
            {formatNumber(extendedData?.financial_ratios?.pe_ratio)}
          </div>
          <div className="detail-item">
            <strong>Kurs-Buchwert (P/B)</strong>
            {formatNumber(extendedData?.financial_ratios?.price_to_book)}
          </div>
          <div className="detail-item">
            <strong>Kurs-Umsatz (P/S)</strong>
            {formatNumber(extendedData?.financial_ratios?.price_to_sales)}
          </div>
          <div className="detail-item">
            <strong>EPS (TTM)</strong>
            {formatNumber(latestFundamentals?.eps_basic ?? extendedData?.financial_ratios?.eps)}
          </div>
          <div className="detail-item">
            <strong>Buchwert je Aktie</strong>
            {formatNumber(latestFundamentals?.book_value ?? extendedData?.book_value)}
          </div>
          <div className="detail-item">
            <strong>Gewinnwachstum</strong>
            {formatPercentFromDecimal(earningsGrowth)}
            {earningsGrowth != null && fundamentalQuarter && ` (${fundamentalQuarter})`}
          </div>
          <div className="detail-item">
            <strong>Umsatzwachstum</strong>
            {formatPercentFromDecimal(revenueGrowth)}
            {revenueGrowth != null && fundamentalQuarter && ` (${fundamentalQuarter})`}
          </div>
        </div>
      </div>

      <div className="data-section">
        <h3>📈 GuV (Ergebnisrechnung)</h3>
        <div className="detail-grid">
          <div className="detail-item">
            <strong>Umsatz</strong>
            {formatLargeNumber(latestFundamentals?.revenue ?? extendedData?.financial_ratios?.total_revenue ?? extendedData?.total_revenue)}
          </div>
          <div className="detail-item">
            <strong>Bruttogewinn</strong>
            {formatLargeNumber(latestFundamentals?.gross_profit ?? extendedData?.gross_profits ?? extendedData?.financial_ratios?.gross_profit)}
          </div>
          <div className="detail-item">
            <strong>EBITDA</strong>
            {formatLargeNumber(latestFundamentals?.ebitda ?? extendedData?.ebitda)}
          </div>
          <div className="detail-item">
            <strong>Nettogewinn</strong>
            {formatLargeNumber(latestFundamentals?.earnings ?? extendedData?.net_income_to_common)}
          </div>
        </div>
      </div>

      <div className="data-section">
        <h3>🏦 Bilanz</h3>
        <div className="detail-grid">
          <div className="detail-item">
            <strong>Gesamtkapital</strong>
            {formatLargeNumber(latestFundamentals?.total_assets ?? extendedData?.balance_sheet?.total_assets ?? extendedData?.total_assets)}
          </div>
          <div className="detail-item">
            <strong>Eigenkapital</strong>
            {formatLargeNumber(latestFundamentals?.shareholders_equity ?? extendedData?.balance_sheet?.shareholders_equity ?? extendedData?.shareholders_equity)}
          </div>
          <div className="detail-item">
            <strong>Gesamtverschuldung</strong>
            {formatLargeNumber(latestFundamentals?.total_liabilities ?? latestFundamentals?.total_debt ?? extendedData?.cashflow_data?.total_debt)}
          </div>
          <div className="detail-item">
            <strong>Liquide Mittel</strong>
            {formatLargeNumber(latestFundamentals?.total_cash ?? extendedData?.cashflow_data?.total_cash)}
          </div>
          <div className="detail-item">
            <strong>Gesamtkapitalrendite (ROA)</strong>
            {formatPercentFromDecimal(extendedData?.financial_ratios?.return_on_assets)}
          </div>
          <div className="detail-item">
            <strong>Eigenkapitalrendite (ROE)</strong>
            {formatPercentFromDecimal(extendedData?.financial_ratios?.return_on_equity)}
          </div>
          <div className="detail-item">
            <strong>Verschuldungsgrad</strong>
            {formatNumber(latestFundamentals?.debt_to_equity ?? extendedData?.cashflow_data?.debt_to_equity)}
          </div>
        </div>
      </div>

      <div className="data-section">
        <h3>💰 Cashflow</h3>
        <div className="detail-grid">
          <div className="detail-item">
            <strong>Operativer Cashflow</strong>
            {formatLargeNumber(latestFundamentals?.operating_cashflow ?? extendedData?.cashflow_data?.operating_cashflow)}
          </div>
          <div className="detail-item">
            <strong>Freier Cashflow</strong>
            {formatLargeNumber(latestFundamentals?.free_cashflow ?? extendedData?.cashflow_data?.free_cashflow)}
          </div>
        </div>
      </div>

      <div className="data-section">
        <h3>Margen (Rentabilität)</h3>
        <div className="detail-grid">
          <div className="detail-item">
            <strong>Gewinnmarge</strong>
            {formatPercentFromDecimal(extendedData?.financial_ratios?.profit_margins)}
          </div>
          <div className="detail-item">
            <strong>Operative Marge</strong>
            {formatPercentFromDecimal(extendedData?.financial_ratios?.operating_margins)}
          </div>
          <div className="detail-item">
            <strong>Bruttomarge</strong>
            {formatPercentFromDecimal(extendedData?.financial_ratios?.gross_margins ?? extendedData?.financial_ratios?.gross_margin)}
          </div>
          <div className="detail-item">
            <strong>EBITDA-Marge</strong>
            {formatPercentFromDecimal(extendedData?.financial_ratios?.ebitda_margins)}
          </div>
        </div>
      </div>

      {(extendedData?.dividend_info?.dividend_rate || extendedData?.dividend_info?.dividend_yield) && (
        <div className="data-section">
          <h3>💎 Dividenden</h3>
          <div className="detail-grid">
            <div className="detail-item">
              <strong>Dividende (jährlich)</strong>
              {formatPrice(extendedData?.dividend_info?.dividend_rate, stock)}
            </div>
            <div className="detail-item">
              <strong>Letzte Dividende</strong>
              {formatPrice(extendedData?.dividend_info?.last_dividend_value ?? latestFundamentals?.last_dividend_value, stock)}
            </div>
            <div className="detail-item">
              <strong>Letztes Dividenden-Datum</strong>
              {formatDetailDate(extendedData?.dividend_info?.last_dividend_date ?? latestFundamentals?.last_dividend_date)}
            </div>
            <div className="detail-item">
              <strong>Dividendenrendite</strong>
              {formatPercentAsIs(extendedData?.dividend_info?.dividend_yield)}
            </div>
            <div className="detail-item">
              <strong>Ausschüttungsquote</strong>
              {formatPercentFromDecimal(extendedData?.dividend_info?.payout_ratio)}
            </div>
            <div className="detail-item">
              <strong>5-Jahres Ø Rendite</strong>
              {formatPercentAsIs(extendedData?.dividend_info?.five_year_avg_dividend_yield)}
            </div>
            <div className="detail-item">
              <strong>Ex-Dividenden-Datum</strong>
              {formatDetailDate(extendedData?.dividend_info?.ex_dividend_date)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default FundamentalsOverviewTab;
