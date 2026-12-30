"""
Fundamental Data Service
Handles loading, storing, and retrieving quarterly fundamental financial data
"""

import pandas as pd
from datetime import datetime, date, timedelta, timezone
from typing import Optional, List, Dict, Any
from sqlalchemy.orm import Session
from sqlalchemy import select, and_, desc
import logging

from backend.app.models import StockFundamentalData
from backend.app.services.stock_query_service import StockQueryService

# Import unified time series utilities
from backend.app.utils.time_series_utils import (
    format_period_string as util_format_period,
)
from backend.app.models import AssetType
from backend.app.services.market_data.orchestrator import get_market_data_orchestrator

logger = logging.getLogger(__name__)


class FundamentalDataService:
    """Service for managing fundamental financial data"""

    def __init__(self, db: Session):
        self.db = db
        self.market_data = get_market_data_orchestrator()

    def needs_refresh(self, stock_id: int, max_age: timedelta = timedelta(days=7)) -> bool:
        """Return whether stored fundamentals are missing or older than max_age."""
        latest = (
            self.db.execute(
                select(StockFundamentalData)
                .where(StockFundamentalData.stock_id == stock_id)
                .order_by(desc(StockFundamentalData.updated_at))
            )
            .scalars()
            .first()
        )
        if latest is None or latest.updated_at is None:
            return True
        if latest.revenue is None or latest.ebitda is None:
            return True
        return datetime.now(timezone.utc) - latest.updated_at >= max_age

    def load_and_save_fundamental_data(self, stock_id: int) -> Dict[str, Any]:
        """
        Load quarterly and annual fundamental data from yfinance and save it.

        Args:
            stock_id: Database ID of the stock

        Returns:
            Dict with status and count of records saved
        """
        try:
            # Get stock from database
            stock = StockQueryService(self.db).get_stock_id_or_404(stock_id)

            logger.info(f'Loading fundamental data for {stock.ticker_symbol}')

            # Fetch data from yfinance
            fundamentals = self.market_data.get_fundamentals(
                stock.ticker_symbol,
                asset_type=AssetType.STOCK,
            )
            quarterly_income = fundamentals['quarterly_income']
            quarterly_balance = fundamentals['quarterly_balance']
            quarterly_cashflow = fundamentals['quarterly_cashflow']
            annual_income = fundamentals['annual_income']
            annual_balance = fundamentals['annual_balance']
            annual_cashflow = fundamentals['annual_cashflow']

            if (
                quarterly_income.empty
                and quarterly_balance.empty
                and quarterly_cashflow.empty
                and annual_income.empty
                and annual_balance.empty
                and annual_cashflow.empty
            ):
                logger.warning(f'No fundamental data available for {stock.ticker_symbol}')
                return {'success': False, 'error': 'No data available', 'count': 0}

            quarterly_records = self._save_fundamental_data(
                stock_id,
                quarterly_income,
                quarterly_balance,
                quarterly_cashflow,
                frequency='quarterly',
            )
            annual_records = self._save_fundamental_data(
                stock_id,
                annual_income,
                annual_balance,
                annual_cashflow,
                frequency='annual',
            )
            records_saved = quarterly_records + annual_records

            logger.info(f'Saved {records_saved} fundamental records for {stock.ticker_symbol}')

            return {'success': True, 'count': records_saved}

        except Exception as e:
            logger.exception(f'Error loading fundamental data for stock {stock_id}: {e}')
            return {
                'success': False,
                'error': 'Failed to load fundamental data',
                'count': 0,
            }

    def _save_fundamental_data(
        self,
        stock_id: int,
        income_df: pd.DataFrame,
        balance_df: pd.DataFrame,
        cashflow_df: pd.DataFrame,
        frequency: str = 'quarterly',
    ) -> int:
        """
        Save fundamental data from DataFrames to database

        Args:
            stock_id: Database ID of the stock
            income_df: Income statement DataFrame
            balance_df: Balance sheet DataFrame
            cashflow_df: Cash flow DataFrame

        Returns:
            Number of records saved
        """
        records_saved = 0

        try:
            # Get all unique periods (column headers are dates)
            all_periods = set()

            if not income_df.empty:
                all_periods.update(income_df.columns)
            if not balance_df.empty:
                all_periods.update(balance_df.columns)
            if not cashflow_df.empty:
                all_periods.update(cashflow_df.columns)

            # Process each period
            for period_date in sorted(all_periods, reverse=True):
                try:
                    # Extract data for this period (direct util call after removing deprecated wrapper)
                    if frequency == 'annual':
                        period_str = f'FY{period_date.year}'
                    else:
                        period_str = util_format_period(period_date)
                    period_end = period_date.date() if hasattr(period_date, 'date') else period_date

                    # Check if record already exists
                    existing = (
                        self.db.execute(
                            select(StockFundamentalData).where(
                                and_(
                                    StockFundamentalData.stock_id == stock_id,
                                    StockFundamentalData.period == period_str,
                                )
                            )
                        )
                        .scalars()
                        .first()
                    )

                    # Extract values from dataframes
                    fundamental_data = self._extract_fundamental_values(
                        period_date, income_df, balance_df, cashflow_df
                    )

                    if existing:
                        # Update existing record
                        self._update_fundamental_record(existing, fundamental_data, period_end)
                    else:
                        # Create new record
                        new_record = StockFundamentalData(
                            stock_id=stock_id,
                            period=period_str,
                            period_end_date=period_end,
                            **fundamental_data,
                        )
                        self.db.add(new_record)

                    records_saved += 1

                except Exception as e:
                    logger.warning(f'Error processing period {period_date}: {e}')
                    continue

            self.db.commit()
            return records_saved

        except Exception as e:
            self.db.rollback()
            logger.error(f'Error saving fundamental data: {e}')
            raise

    def _extract_fundamental_values(
        self,
        period_date,
        income_df: pd.DataFrame,
        balance_df: pd.DataFrame,
        cashflow_df: pd.DataFrame,
    ) -> Dict[str, Optional[float]]:
        """Extract fundamental values for a specific period"""

        def safe_get(df: pd.DataFrame, key: str, period) -> Optional[float]:
            """Safely get a value from DataFrame"""
            try:
                if df.empty or period not in df.columns:
                    return None
                if key in df.index:
                    value = df.loc[key, period]
                    if pd.notna(value):
                        return float(value)
            except Exception:
                logger.debug('Konnte Wert für Schlüssel %s nicht aus DataFrame lesen', key)
            return None

        def safe_get_any(df: pd.DataFrame, keys: List[str], period) -> Optional[float]:
            for key in keys:
                value = safe_get(df, key, period)
                if value is not None:
                    return value
            return None

        # Income Statement data
        revenue = safe_get_any(
            income_df,
            ['Total Revenue', 'Operating Revenue', 'Revenue'],
            period_date,
        )
        earnings = safe_get(income_df, 'Net Income', period_date)
        eps_basic = safe_get_any(
            income_df,
            ['Basic EPS', 'Basic EPS Continuing Operations'],
            period_date,
        )
        eps_diluted = safe_get_any(
            income_df,
            ['Diluted EPS', 'Diluted EPS Continuing Operations'],
            period_date,
        )
        shares_outstanding = safe_get_any(
            income_df,
            ['Basic Average Shares', 'Diluted Average Shares'],
            period_date,
        )
        operating_income = safe_get(income_df, 'Operating Income', period_date)
        gross_profit = safe_get(income_df, 'Gross Profit', period_date)
        ebitda = safe_get_any(
            income_df,
            ['EBITDA', 'Normalized EBITDA'],
            period_date,
        )

        # Balance Sheet data
        total_assets = safe_get(balance_df, 'Total Assets', period_date)
        total_liabilities = safe_get(
            balance_df, 'Total Liabilities Net Minority Interest', period_date
        )
        shareholders_equity = safe_get(balance_df, 'Stockholders Equity', period_date)
        total_debt = safe_get_any(
            balance_df,
            ['Total Debt', 'Total Debt And Capital Lease Obligation'],
            period_date,
        )
        total_cash = safe_get_any(
            balance_df,
            [
                'Cash Cash Equivalents And Short Term Investments',
                'Cash And Cash Equivalents',
            ],
            period_date,
        )

        # Cash Flow data
        operating_cashflow = safe_get(cashflow_df, 'Operating Cash Flow', period_date)
        free_cashflow = safe_get(cashflow_df, 'Free Cash Flow', period_date)

        # Calculate ratios
        profit_margin = None
        if revenue and revenue != 0 and earnings:
            profit_margin = earnings / revenue

        operating_margin = None
        if revenue and revenue != 0 and operating_income:
            operating_margin = operating_income / revenue

        return_on_equity = None
        if shareholders_equity and shareholders_equity != 0 and earnings:
            return_on_equity = earnings / shareholders_equity

        return_on_assets = None
        if total_assets and total_assets != 0 and earnings:
            return_on_assets = earnings / total_assets

        debt_to_equity = None
        if shareholders_equity and shareholders_equity != 0 and total_liabilities:
            debt_to_equity = total_liabilities / shareholders_equity

        return {
            'revenue': revenue,
            'earnings': earnings,
            'eps_basic': eps_basic,
            'eps_diluted': eps_diluted,
            'shares_outstanding': shares_outstanding,
            'operating_income': operating_income,
            'gross_profit': gross_profit,
            'ebitda': ebitda,
            'total_assets': total_assets,
            'total_liabilities': total_liabilities,
            'shareholders_equity': shareholders_equity,
            'total_debt': total_debt,
            'total_cash': total_cash,
            'operating_cashflow': operating_cashflow,
            'free_cashflow': free_cashflow,
            'profit_margin': profit_margin,
            'operating_margin': operating_margin,
            'return_on_equity': return_on_equity,
            'return_on_assets': return_on_assets,
            'debt_to_equity': debt_to_equity,
        }

    def _update_fundamental_record(
        self,
        record: StockFundamentalData,
        data: Dict[str, Optional[float]],
        period_end: date,
    ):
        """Update an existing fundamental data record"""
        record.period_end_date = period_end
        for key, value in data.items():
            if hasattr(record, key) and value is not None:
                setattr(record, key, value)
        record.updated_at = datetime.now(timezone.utc)

    def get_fundamental_data(
        self, stock_id: int, periods: Optional[int] = None
    ) -> List[StockFundamentalData]:
        """
        Retrieve fundamental data from database

        Args:
            stock_id: Database ID of the stock
            periods: Number of periods to retrieve (None = all)

        Returns:
            List of StockFundamentalData objects (newest first)
        """
        try:
            query = (
                select(StockFundamentalData)
                .where(StockFundamentalData.stock_id == stock_id)
                .order_by(desc(StockFundamentalData.period_end_date))
            )

            if periods:
                query = query.limit(periods)

            return self.db.execute(query).scalars().all()

        except Exception as e:
            logger.error(f'Error retrieving fundamental data: {e}')
            return []

    def get_latest_fundamental_data(self, stock_id: int) -> Optional[StockFundamentalData]:
        """
        Get the most recent fundamental data for a stock

        Args:
            stock_id: Database ID of the stock

        Returns:
            Latest StockFundamentalData or None
        """
        try:
            return (
                self.db.execute(
                    select(StockFundamentalData)
                    .where(StockFundamentalData.stock_id == stock_id)
                    .order_by(desc(StockFundamentalData.period_end_date))
                )
                .scalars()
                .first()
            )

        except Exception as e:
            logger.error(f'Error getting latest fundamental data: {e}')
            return None

    def get_fundamental_dataframe(
        self, stock_id: int, periods: Optional[int] = None
    ) -> pd.DataFrame:
        """
        Get fundamental data as pandas DataFrame

        Args:
            stock_id: Database ID of the stock
            periods: Number of periods to retrieve

        Returns:
            DataFrame with period as index
        """
        try:
            data_list = self.get_fundamental_data(stock_id, periods)

            if not data_list:
                return pd.DataFrame()

            # Convert to DataFrame
            data = []
            for item in data_list:
                data.append(
                    {
                        'period': item.period,
                        'period_end_date': item.period_end_date,
                        'revenue': item.revenue,
                        'earnings': item.earnings,
                        'eps_basic': item.eps_basic,
                        'eps_diluted': item.eps_diluted,
                        'shares_outstanding': item.shares_outstanding,
                        'operating_income': item.operating_income,
                        'gross_profit': item.gross_profit,
                        'ebitda': item.ebitda,
                        'total_assets': item.total_assets,
                        'total_liabilities': item.total_liabilities,
                        'shareholders_equity': item.shareholders_equity,
                        'total_debt': item.total_debt,
                        'total_cash': item.total_cash,
                        'operating_cashflow': item.operating_cashflow,
                        'free_cashflow': item.free_cashflow,
                        'profit_margin': item.profit_margin,
                        'operating_margin': item.operating_margin,
                        'return_on_equity': item.return_on_equity,
                        'return_on_assets': item.return_on_assets,
                        'debt_to_equity': item.debt_to_equity,
                    }
                )

            df = pd.DataFrame(data)
            if not df.empty:
                df.set_index('period', inplace=True)

            return df

        except Exception as e:
            logger.error(f'Error creating fundamental DataFrame: {e}')
            return pd.DataFrame()

    def get_data_summary(self, stock_id: int) -> Dict[str, Any]:
        """
        Get a summary of available fundamental data

        Returns:
            Dict with summary information
        """
        try:
            data_list = self.get_fundamental_data(stock_id)

            if not data_list:
                return {'has_data': False, 'record_count': 0}

            latest = data_list[0] if data_list else None

            return {
                'has_data': True,
                'record_count': len(data_list),
                'periods': [d.period for d in data_list],
                'latest_period': latest.period if latest else None,
                'latest_date': latest.period_end_date.strftime('%Y-%m-%d')
                if latest and latest.period_end_date
                else None,
                'has_revenue': any(d.revenue for d in data_list),
                'has_earnings': any(d.earnings for d in data_list),
                'has_cashflow': any(d.operating_cashflow for d in data_list),
            }

        except Exception as e:
            logger.exception(f'Error generating fundamental data summary: {e}')
            return {
                'has_data': False,
                'error': 'Failed to generate fundamental data summary',
            }
