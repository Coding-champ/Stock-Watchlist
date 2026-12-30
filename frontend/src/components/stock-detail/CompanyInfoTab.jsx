import React from 'react';
import { formatNumber } from '../../contracts/formatting';
import { formatDetailDate } from './FundamentalsOverviewTab';

export function CompanyInfoTab({ stock, extendedData, irWebsite }) {
  return (
    <div className="tab-panel">
      {extendedData?.business_summary && (
        <div className="data-section">
          <h3>📄 Unternehmensbeschreibung</h3>
          <div className="business-summary">
            <p>{extendedData.business_summary}</p>
          </div>
        </div>
      )}

      <div className="data-section">
        <h3>🏢 Unternehmensdaten</h3>
        <div className="detail-grid">
          <div className="detail-item">
            <strong>Ticker-Symbol</strong>
            {stock.ticker_symbol}
          </div>
          <div className="detail-item">
            <strong>ISIN</strong>
            {stock.isin || '-'}
          </div>
          <div className="detail-item">
            <strong>Name</strong>
            {stock.name}
          </div>
          <div className="detail-item">
            <strong>Land</strong>
            {stock.country || '-'}
          </div>
          <div className="detail-item">
            <strong>Sektor</strong>
            {stock.sector || '-'}
          </div>
          <div className="detail-item">
            <strong>Branche</strong>
            {stock.industry || '-'}
          </div>
          <div className="detail-item">
            <strong>Investor Relations</strong>
            {typeof irWebsite === 'string' && /^https?:\/\//i.test(irWebsite.trim()) ? (
              <a href={irWebsite.trim()} target="_blank" rel="noopener noreferrer">
                {irWebsite.trim()}
              </a>
            ) : (
              '-'
            )}
          </div>
        </div>
      </div>

      {extendedData?.fiscal_year_data && (
        <div className="data-section">
          <h3>📅 Geschäftsjahr (Fiscal Year)</h3>
          <div className="detail-grid">
            {extendedData.fiscal_year_data.last_fiscal_year_end && (
              <div className="detail-item">
                <strong>Letztes Geschäftsjahresende</strong>
                {formatDetailDate(extendedData.fiscal_year_data.last_fiscal_year_end)}
              </div>
            )}
            {extendedData.fiscal_year_data.next_fiscal_year_end && (
              <div className="detail-item">
                <strong>Nächstes Geschäftsjahresende</strong>
                {formatDetailDate(extendedData.fiscal_year_data.next_fiscal_year_end)}
              </div>
            )}
            {extendedData.fiscal_year_data.most_recent_quarter && (
              <div className="detail-item">
                <strong>Letztes Quartalsende</strong>
                {formatDetailDate(extendedData.fiscal_year_data.most_recent_quarter)}
              </div>
            )}
            {extendedData.fiscal_year_data.eps_current_year && (
              <div className="detail-item">
                <strong>EPS (laufendes Geschäftsjahr)</strong>
                {formatNumber(extendedData.fiscal_year_data.eps_current_year, 2)}
              </div>
            )}
            {extendedData.fiscal_year_data.forward_eps && (
              <div className="detail-item">
                <strong>Forward EPS</strong>
                {formatNumber(extendedData.fiscal_year_data.forward_eps, 2)}
              </div>
            )}
            {extendedData.fiscal_year_data.trailing_eps && (
              <div className="detail-item">
                <strong>Trailing EPS</strong>
                {formatNumber(extendedData.fiscal_year_data.trailing_eps, 2)}
              </div>
            )}
            {extendedData.fiscal_year_data.price_eps_current_year && (
              <div className="detail-item">
                <strong>P/E (laufendes Geschäftsjahr)</strong>
                {formatNumber(extendedData.fiscal_year_data.price_eps_current_year, 2)}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default CompanyInfoTab;
