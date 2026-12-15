"""Fast and extended stock data loading (facade kept in price_data.py)."""

import logging
from typing import Any, Dict, Optional

from backend.app.models import AssetType
from backend.app.services.market_data.orchestrator import get_market_data_orchestrator

logger = logging.getLogger(__name__)

_market_data = get_market_data_orchestrator()

def get_fast_stock_data(ticker_symbol: str) -> Optional[Dict[str, Any]]:
    """
    Get fast stock data using fast_info (optimized for speed)
    Returns basic price, volume, and market data
    
    Args:
        ticker_symbol: Stock ticker symbol
        
    Returns:
        Dictionary with fast stock data or None
    """
    try:
        fast_info = _market_data.get_fast_info(ticker_symbol, asset_type=AssetType.STOCK)
        
        return {
            # Price Data (from fast_info - much faster)
            'price_data': {
                'current_price': fast_info.get('last_price'),
                'day_high': fast_info.get('day_high'),
                'day_low': fast_info.get('day_low'),
                'fifty_two_week_high': fast_info.get('year_high'),
                'fifty_two_week_low': fast_info.get('year_low'),
            },
            
            # Volume Data (from fast_info)
            'volume_data': {
                'volume': fast_info.get('last_volume'),
                'average_volume': fast_info.get('average_volume'),
                'average_volume_10days': fast_info.get('average_volume_10days')
            },
            
            # Basic Market Data (from fast_info)
            'market_data': {
                'market_cap': fast_info.get('market_cap'),
                'currency': fast_info.get('currency'),
                'timezone': fast_info.get('timezone')
            }
        }
        
    except Exception as e:
        logger.error(f"Error fetching fast stock data for {ticker_symbol}: {e}")
        return None


def get_extended_stock_data(ticker_symbol: str) -> Optional[Dict[str, Any]]:
    """
    Get extended stock data including financial ratios, cashflow, dividends, and risk metrics
    Optimized: Uses fast_info for basic data, info only for detailed financials
    
    Args:
        ticker_symbol: Stock ticker symbol
        
    Returns:
        Dictionary with extended stock data or None
    """
    try:
        # Get fast data first (much faster)
        fast_data = get_fast_stock_data(ticker_symbol)
        if not fast_data:
            return None
        
        # Get detailed info only for financial data (slower but necessary)
        info = _market_data.get_info(ticker_symbol, asset_type=AssetType.STOCK)
        
        # Get historical data for volatility calculation
        hist = _market_data.get_history(
            ticker_symbol,
            asset_type=AssetType.STOCK,
            period="1y",
        ).frame
        volatility_30d = None
        if not hist.empty and len(hist) >= 30:
            # Calculate 30-day annualized volatility
            returns = hist['Close'].pct_change().dropna()
            if len(returns) >= 30:
                volatility_30d = returns.tail(30).std() * (252 ** 0.5)  # Annualized
        
        def _safe_int(v):
            try:
                if v is None:
                    return None
                return int(v)
            except Exception:
                try:
                    return int(float(v))
                except Exception:
                    return None

        def _safe_float(v):
            try:
                if v is None:
                    return None
                return float(v)
            except Exception:
                return None

        def _parse_percent(v):
            """Normalize percent-like inputs to fractional float (e.g. '12%' or '12' -> 0.12)."""
            if v is None:
                return None
            if isinstance(v, str):
                s = v.strip()
                if s.endswith('%'):
                    try:
                        return float(s[:-1].strip()) / 100.0
                    except Exception:
                        return None
                try:
                    f = float(s)
                except Exception:
                    return None
                if f > 1 and f <= 100:
                    return f / 100.0
                return f
            try:
                f = float(v)
            except Exception:
                return None
            if f > 1 and f <= 100:
                return f / 100.0
            return f

        return {
            # Business Summary
            'business_summary': info.get('longBusinessSummary', ''),
            # Website / IR website
            'website': info.get('website') or (info.get('info_full') or {}).get('website') if isinstance(info, dict) else None,
            # Book value per share (may be present under different keys)
            'book_value': info.get('bookValue') or info.get('bookValuePerShare') or None,
            # Enterprise value (top-level convenience key)
            'enterprise_value': info.get('enterpriseValue') or info.get('enterprise_value') or None,
            
            # Financial Ratios (info only - detailed financials)
            'financial_ratios': {
                'pe_ratio': info.get('trailingPE', info.get('forwardPE')),
                'peg_ratio': info.get('pegRatio'),
                'price_to_book': info.get('priceToBook'),
                'price_to_sales': info.get('priceToSalesTrailing12Months'),
                'profit_margins': info.get('profitMargins'),
                'gross_margins': info.get('grossMargins'),
                'operating_margins': info.get('operatingMargins'),
                'ebitda_margins': info.get('ebitdaMargins'),
                'return_on_equity': info.get('returnOnEquity'),
                'return_on_assets': info.get('returnOnAssets'),
                # Growth metrics
                'earnings_growth': info.get('earningsGrowth'),
                'earnings_quarterly_growth': info.get('earningsQuarterlyGrowth'),
                'revenue_growth': info.get('revenueGrowth'),
                # EPS: yfinance can expose this under different keys depending on version/provider
                # Try common keys: 'epsTrailingTwelveMonths', 'trailingEps', 'eps'
                'eps': info.get('epsTrailingTwelveMonths') or info.get('trailingEps') or info.get('eps'),
                'market_cap': fast_data['market_data']['market_cap']  # Use fast_info version
            },
            
            # Cashflow Data (info only)
            'cashflow_data': {
                'operating_cashflow': info.get('operatingCashflow'),
                'free_cashflow': info.get('freeCashflow'),
                'total_cash': info.get('totalCash'),
                'total_debt': info.get('totalDebt'),
                'debt_to_equity': info.get('debtToEquity')
            },
            
            # Dividend Info (info only)
            'dividend_info': {
                'dividend_rate': info.get('dividendRate'),
                'dividend_yield': info.get('dividendYield'),
                'payout_ratio': info.get('payoutRatio'),
                'five_year_avg_dividend_yield': info.get('fiveYearAvgDividendYield'),
                'ex_dividend_date': info.get('exDividendDate'),
                'last_dividend_value': info.get('lastDividendValue') or None,
                'last_dividend_date': info.get('lastDividendDate') or None
            },
            
            # Price Data (use fast_info version - much faster)
            # include fast_info price data and, when available, upstream all-time high/low
            'price_data': {
                **(fast_data.get('price_data') or {}),
                # normalized all-time fields from yfinance info (if present)
                'all_time_high': _safe_float(info.get('allTimeHigh') or info.get('all_time_high')),
                'all_time_low': _safe_float(info.get('allTimeLow') or info.get('all_time_low'))
            },
            
            # Volume Data (use fast_info version - much faster)
            'volume_data': fast_data['volume_data'],
            
            # Volatility & Risk (mix of info and calculated)
            'risk_metrics': {
                'beta': _safe_float(info.get('beta')),
                'volatility_30d': _safe_float(volatility_30d),
                'shares_outstanding': _safe_int(info.get('sharesOutstanding')),
                'float_shares': _safe_int(info.get('floatShares')),
                'short_interest': _safe_int(info.get('sharesShort') or info.get('sharesShortPriorMonth')),
                'short_ratio': _safe_float(info.get('shortRatio')),
                # short percent can be provided under different keys across yfinance versions
                'short_percent': _parse_percent(
                    info.get('shortPercent') or info.get('shortPercentOfFloat') or info.get('shortPercentFloat')
                ),
                'held_percent_insiders': _safe_float(info.get('heldPercentInsiders')),
                'held_percent_institutions': _safe_float(info.get('heldPercentInstitutions'))
                },
    
                # Fiscal Year Data (from yfinance info)
                'fiscal_year_data': {
                    'last_fiscal_year_end': info.get('lastFiscalYearEnd'),
                    'next_fiscal_year_end': info.get('nextFiscalYearEnd'),
                    'most_recent_quarter': info.get('mostRecentQuarter'),
                    'eps_current_year': _safe_float(info.get('epsCurrentYear')),
                    'price_eps_current_year': _safe_float(info.get('priceEpsCurrentYear')),
                    'forward_eps': _safe_float(info.get('forwardEps')),
                    'trailing_eps': _safe_float(info.get('trailingEps')),
            }
        }
        
    except Exception as e:
        logger.error(f"Error fetching extended stock data for {ticker_symbol}: {e}")
        return None


