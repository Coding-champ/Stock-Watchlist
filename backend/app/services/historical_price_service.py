"""
Historical Price Data Service
Handles loading, storing, and retrieving historical stock price data
"""

import pandas as pd
from datetime import date, timedelta
from typing import Optional, List, Dict, Any, Tuple
from sqlalchemy.orm import Session
from sqlalchemy import select, and_, asc, desc, func
import logging

from backend.app.models import Stock, StockPriceData
from backend.app.services.stock_query_service import StockQueryService
from backend.app.models import AssetType
from backend.app.services.market_data.orchestrator import get_market_data_orchestrator

logger = logging.getLogger(__name__)

# Re-fetch a small overlap window so the latest stored bar (which may still be
# forming / corrected by the provider) and the bar right before the gap are
# refreshed via upsert instead of being trusted blindly.
_OVERLAP_DAYS = 7


class HistoricalPriceService:
    """Service for managing historical price data"""

    def __init__(self, db: Session):
        self.db = db
        self.market_data = get_market_data_orchestrator()

    def _stored_date_range(self, stock_id: int) -> Tuple[Optional[date], Optional[date]]:
        """Earliest/latest stored date for a stock, or (None, None) if empty."""
        row = self.db.execute(
            select(
                func.min(StockPriceData.date),
                func.max(StockPriceData.date),
            ).where(StockPriceData.stock_id == stock_id)
        ).one()
        return row[0], row[1]

    def load_and_save_historical_prices(
        self,
        stock_id: int,
        period: str = 'max',
        interval: str = '1d',
        force_refresh: bool = False,
    ) -> Dict[str, Any]:
        """
        Load historical price data from yfinance and save to database.

        Unless ``force_refresh`` is set, only the missing head/tail is fetched
        when the database already holds data for the stock: bars after the
        latest stored date (plus a small overlap so the last bar can be
        corrected) and, for bounded periods, bars before the earliest stored
        date. ``period="max"`` therefore only downloads new bars on refresh
        instead of the full history.

        Args:
            stock_id: Database ID of the stock
            period: Time period ("1d", "5d", "1mo", "3mo", "6mo", "1y", "2y", "5y", "10y", "ytd", "max")
            interval: Data interval ("1d", "1wk", "1mo")
            force_refresh: Fetch the full ``period`` window and upsert it,
                ignoring what is already stored.

        Returns:
            Dict with status and count of records saved
        """
        try:
            # Get stock from database
            stock = StockQueryService(self.db).get_stock_id_or_404(stock_id)

            logger.info(f'Loading historical data for {stock.ticker_symbol} (period={period})')

            stored_start, stored_end = (None, None)
            if not force_refresh:
                stored_start, stored_end = self._stored_date_range(stock_id)

            frames: List[pd.DataFrame] = []
            exchange = currency = None
            fetched_any = False

            def _fetch(**kwargs) -> pd.DataFrame:
                nonlocal exchange, currency, fetched_any
                history = self.market_data.get_history(
                    stock.ticker_symbol,
                    asset_type=AssetType.STOCK,
                    interval=interval,
                    **kwargs,
                )
                fetched_any = True
                if exchange is None:
                    exchange = history.metadata.get('exchange')
                if currency is None:
                    currency = history.metadata.get('currency')
                return history.frame

            if stored_end is None:
                # Nothing stored yet: fetch the requested window in full.
                frames.append(_fetch(period=period))
            else:
                # Tail: everything after the latest stored bar (minus overlap).
                tail_start = stored_end - timedelta(days=_OVERLAP_DAYS)
                frames.append(_fetch(start=tail_start.isoformat()))
                # Head: for bounded periods, bars before the earliest stored
                # date that fall inside the requested window. "max"/"ytd"
                # have no earlier bound to fill.
                if period not in ('max', 'ytd') and stored_start is not None:
                    from backend.app.services.yfinance.price_periods import (
                        period_to_days,
                    )

                    window_start = date.today() - timedelta(days=period_to_days(period))
                    if window_start < stored_start:
                        head_end = stored_start + timedelta(days=1)
                        frames.append(
                            _fetch(start=window_start.isoformat(), end=head_end.isoformat())
                        )

            hist_data = (
                pd.concat([f for f in frames if f is not None and not f.empty])
                if frames
                else pd.DataFrame()
            )
            if not hist_data.empty:
                hist_data = hist_data[~hist_data.index.duplicated(keep='last')].sort_index()

            if hist_data.empty:
                if stored_end is not None and fetched_any:
                    logger.info(
                        f'No new historical data for {stock.ticker_symbol} (stored up to {stored_end})'
                    )
                    return {
                        'success': True,
                        'count': 0,
                        'date_range': {
                            'start': stored_start.isoformat() if stored_start else None,
                            'end': stored_end.isoformat() if stored_end else None,
                        },
                    }
                logger.warning(f'No historical data available for {stock.ticker_symbol}')
                return {'success': False, 'error': 'No data available', 'count': 0}

            # Save data to database (pass exchange/currency metadata)
            records_saved = self._save_price_data(
                stock_id, hist_data, exchange=exchange, currency=currency
            )

            logger.info(f'Saved {records_saved} price records for {stock.ticker_symbol}')

            return {
                'success': True,
                'count': records_saved,
                'date_range': {
                    'start': hist_data.index.min().strftime('%Y-%m-%d')
                    if not hist_data.empty
                    else None,
                    'end': hist_data.index.max().strftime('%Y-%m-%d')
                    if not hist_data.empty
                    else None,
                },
            }

        except Exception as e:
            logger.exception(f'Error loading historical prices for stock {stock_id}: {e}')
            return {
                'success': False,
                'error': 'Failed to load historical prices',
                'count': 0,
            }

    def _save_price_data(
        self,
        stock_id: int,
        df: pd.DataFrame,
        exchange: Optional[str] = None,
        currency: Optional[str] = None,
    ) -> int:
        """
        Save price data from DataFrame to database
        Uses bulk insert for performance

        Args:
            stock_id: Database ID of the stock
            df: DataFrame with price data (from yfinance)

        Returns:
            Number of records saved
        """
        records_saved = 0

        try:
            # Prepare data for bulk insert
            price_records = []

            # Filter out rows with missing close price
            df_filtered = df[df['Close'].notna()]

            # Load existing rows for the fetched window in one query instead
            # of one SELECT per bar.
            fetched_dates = [d.date() if hasattr(d, 'date') else d for d in df_filtered.index]
            existing_by_date = {}
            if fetched_dates:
                existing_by_date = {
                    r.date: r
                    for r in self.db.execute(
                        select(StockPriceData).where(
                            and_(
                                StockPriceData.stock_id == stock_id,
                                StockPriceData.date.in_(fetched_dates),
                            )
                        )
                    )
                    .scalars()
                    .all()
                }

            for date_idx, row in df_filtered.iterrows():
                # Convert timestamp to date
                price_date = date_idx.date() if hasattr(date_idx, 'date') else date_idx

                existing = existing_by_date.get(price_date)

                if existing:
                    # Update existing record
                    existing.open = float(row.get('Open', 0)) if pd.notna(row.get('Open')) else None
                    existing.high = float(row.get('High', 0)) if pd.notna(row.get('High')) else None
                    existing.low = float(row.get('Low', 0)) if pd.notna(row.get('Low')) else None
                    existing.close = (
                        float(row.get('Close', 0)) if pd.notna(row.get('Close')) else None
                    )
                    existing.volume = (
                        int(row.get('Volume', 0)) if pd.notna(row.get('Volume')) else None
                    )
                    existing.adjusted_close = (
                        float(row.get('Close', 0)) if pd.notna(row.get('Close')) else None
                    )
                    existing.dividends = (
                        float(row.get('Dividends', 0)) if pd.notna(row.get('Dividends')) else 0.0
                    )
                    existing.stock_splits = (
                        float(row.get('Stock Splits', 0))
                        if pd.notna(row.get('Stock Splits'))
                        else None
                    )
                    # Update exchange/currency if available
                    if exchange is not None:
                        existing.exchange = exchange
                    if currency is not None:
                        existing.currency = currency
                    records_saved += 1
                else:
                    # Create new record
                    price_record = StockPriceData(
                        stock_id=stock_id,
                        date=price_date,
                        open=float(row.get('Open', 0)) if pd.notna(row.get('Open')) else None,
                        high=float(row.get('High', 0)) if pd.notna(row.get('High')) else None,
                        low=float(row.get('Low', 0)) if pd.notna(row.get('Low')) else None,
                        close=float(row.get('Close', 0)) if pd.notna(row.get('Close')) else None,
                        volume=int(row.get('Volume', 0)) if pd.notna(row.get('Volume')) else None,
                        adjusted_close=float(row.get('Close', 0))
                        if pd.notna(row.get('Close'))
                        else None,
                        dividends=float(row.get('Dividends', 0))
                        if pd.notna(row.get('Dividends'))
                        else 0.0,
                        stock_splits=float(row.get('Stock Splits', 0))
                        if pd.notna(row.get('Stock Splits'))
                        else None,
                    )
                    # Set exchange/currency on new record if known
                    if exchange is not None:
                        price_record.exchange = exchange
                    if currency is not None:
                        price_record.currency = currency
                    price_records.append(price_record)
                    records_saved += 1

            # Bulk insert new records
            if price_records:
                self.db.bulk_save_objects(price_records)

            self.db.commit()

            return records_saved

        except Exception as e:
            self.db.rollback()
            logger.error(f'Error saving price data: {e}')
            raise

    def get_historical_prices(
        self,
        stock_id: int,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
        limit: Optional[int] = None,
    ) -> List[StockPriceData]:
        """
        Retrieve historical price data from database

        Args:
            stock_id: Database ID of the stock
            start_date: Optional start date
            end_date: Optional end date
            limit: Optional limit on number of records

        Returns:
            List of StockPriceData objects
        """
        try:
            query = select(StockPriceData).where(StockPriceData.stock_id == stock_id)

            if start_date:
                query = query.where(StockPriceData.date >= start_date)

            if end_date:
                query = query.where(StockPriceData.date <= end_date)

            if limit:
                latest = (
                    self.db.execute(query.order_by(desc(StockPriceData.date)).limit(limit))
                    .scalars()
                    .all()
                )
                return list(reversed(latest))

            return self.db.execute(query.order_by(asc(StockPriceData.date))).scalars().all()

        except Exception as e:
            logger.error(f'Error retrieving historical prices: {e}')
            return []

    def get_latest_price(self, stock_id: int) -> Optional[StockPriceData]:
        """
        Get the most recent price data for a stock

        Args:
            stock_id: Database ID of the stock

        Returns:
            Latest StockPriceData or None
        """
        try:
            return (
                self.db.execute(
                    select(StockPriceData)
                    .where(StockPriceData.stock_id == stock_id)
                    .order_by(desc(StockPriceData.date))
                )
                .scalars()
                .first()
            )

        except Exception as e:
            logger.error(f'Error getting latest price: {e}')
            return None

    def get_price_on_date(self, stock_id: int, target_date: date) -> Optional[StockPriceData]:
        """
        Get price data for a specific date

        Args:
            stock_id: Database ID of the stock
            target_date: The date to retrieve

        Returns:
            StockPriceData for that date or None
        """
        try:
            return (
                self.db.execute(
                    select(StockPriceData).where(
                        and_(
                            StockPriceData.stock_id == stock_id,
                            StockPriceData.date == target_date,
                        )
                    )
                )
                .scalars()
                .first()
            )

        except Exception as e:
            logger.error(f'Error getting price on date: {e}')
            return None

    def update_recent_prices(self, stock_id: int, days: int = 7) -> Dict[str, Any]:
        """
        Update only the most recent price data (for daily updates)

        Delegates to :meth:`load_and_save_historical_prices`, which fetches
        only bars after the latest stored date (plus a small overlap). The
        ``days`` argument is kept for backwards compatibility; the fetch
        window is derived from the stored data, so a longer outage is caught
        up in one call instead of being capped at ``days``.

        Args:
            stock_id: Database ID of the stock
            days: Legacy argument, kept for backwards compatibility

        Returns:
            Dict with status and count
        """
        try:
            stock = self.db.execute(select(Stock).where(Stock.id == stock_id)).scalars().first()
            if not stock:
                return {'success': False, 'error': 'Stock not found', 'count': 0}

            return self.load_and_save_historical_prices(stock_id, period='max', interval='1d')

        except Exception as e:
            logger.exception(f'Error updating recent prices: {e}')
            return {
                'success': False,
                'error': 'Failed to update recent prices',
                'count': 0,
            }

    def get_price_dataframe(
        self,
        stock_id: int,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
    ) -> pd.DataFrame:
        """
        Get historical prices as a pandas DataFrame (useful for calculations)

        Args:
            stock_id: Database ID of the stock
            start_date: Optional start date
            end_date: Optional end date

        Returns:
            DataFrame with date as index
        """
        try:
            prices = self.get_historical_prices(stock_id, start_date, end_date)

            if not prices:
                return pd.DataFrame()

            # Convert to DataFrame
            data = []
            for price in prices:
                data.append(
                    {
                        'date': price.date,
                        'open': price.open,
                        'high': price.high,
                        'low': price.low,
                        'close': price.close,
                        'volume': price.volume,
                        'adjusted_close': price.adjusted_close,
                        'dividends': price.dividends,
                        'stock_splits': price.stock_splits,
                    }
                )

            df = pd.DataFrame(data)
            if not df.empty:
                df['date'] = pd.to_datetime(df['date'])
                df.set_index('date', inplace=True)
                df.sort_index(inplace=True)

            return df

        except Exception as e:
            logger.error(f'Error creating price DataFrame: {e}')
            return pd.DataFrame()

    def get_data_quality_report(self, stock_id: int) -> Dict[str, Any]:
        """
        Get a report on the quality and completeness of historical data

        Returns:
            Dict with data quality metrics
        """
        try:
            prices = self.get_historical_prices(stock_id)

            if not prices:
                return {'has_data': False, 'record_count': 0}

            dates = [p.date for p in prices]
            closes = [p.close for p in prices if p.close is not None]

            return {
                'has_data': True,
                'record_count': len(prices),
                'date_range': {
                    'start': min(dates).strftime('%Y-%m-%d'),
                    'end': max(dates).strftime('%Y-%m-%d'),
                },
                'missing_closes': len(prices) - len(closes),
                'has_dividends': any(p.dividends and p.dividends > 0 for p in prices),
                'has_splits': any(p.stock_splits and p.stock_splits > 0 for p in prices),
                'completeness': len(closes) / len(prices) * 100 if prices else 0,
            }

        except Exception as e:
            logger.exception(f'Error generating data quality report: {e}')
            return {
                'has_data': False,
                'error': 'Failed to generate data quality report',
            }
