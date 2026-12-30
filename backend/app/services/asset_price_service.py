"""
Asset Price Data Service
Base service for managing universal asset price data (stocks, indices, ETFs, bonds, crypto)
"""

import pandas as pd
from datetime import date, timedelta
from typing import Optional, List, Dict, Any, Tuple
from sqlalchemy.orm import Session
from sqlalchemy import select, delete, and_, desc, func
import logging
from backend.app.services.market_data.orchestrator import get_market_data_orchestrator

from backend.app.models import AssetPriceData, AssetType, Stock, StockPriceData

logger = logging.getLogger(__name__)

# Re-fetch a small overlap window so the latest stored bar (which may still be
# forming / corrected by the provider) and the bar right before the gap are
# refreshed via upsert instead of being trusted blindly.
_OVERLAP_DAYS = 7


class AssetPriceService:
    """Base service for managing asset price data across all asset types"""

    def __init__(self, db: Session):
        self.db = db
        self.market_data = get_market_data_orchestrator()

    def _stored_date_range(
        self, ticker_symbol: str, asset_type: AssetType
    ) -> Tuple[Optional[date], Optional[date]]:
        """Earliest/latest stored date for a ticker, or (None, None) if empty."""
        row = self.db.execute(
            select(
                func.min(AssetPriceData.date),
                func.max(AssetPriceData.date),
            ).where(
                and_(
                    AssetPriceData.asset_type == asset_type,
                    AssetPriceData.ticker_symbol == ticker_symbol,
                )
            )
        ).one()
        return row[0], row[1]

    def load_and_save_price_data(
        self,
        ticker_symbol: str,
        asset_type: AssetType,
        period: str = 'max',
        interval: str = '1d',
        force_refresh: bool = False,
    ) -> Dict[str, Any]:
        """
        Load price data from yfinance and save to asset_price_data table.

        Unless ``force_refresh`` is set, only the missing head/tail is fetched
        when the database already holds data for the ticker: bars after the
        latest stored date (plus a small overlap so the last bar can be
        corrected) and, for bounded periods, bars before the earliest stored
        date. ``period="max"`` therefore only downloads new bars on refresh
        instead of the full history.

        Args:
            ticker_symbol: Ticker symbol (e.g., "AAPL", "^GSPC", "BTC-USD")
            asset_type: AssetType enum (STOCK, INDEX, ETF, BOND, CRYPTO)
            period: Time period ("1d", "5d", "1mo", "3mo", "6mo", "1y", "2y", "5y", "10y", "ytd", "max")
            interval: Data interval ("1d", "1wk", "1mo")
            force_refresh: Fetch the full ``period`` window and upsert it,
                ignoring what is already stored.

        Returns:
            Dict with status and count of records saved
        """
        try:
            logger.info(
                f'Loading price data for {ticker_symbol} ({asset_type.value}, period={period})'
            )

            stored_start, stored_end = (None, None)
            if not force_refresh:
                stored_start, stored_end = self._stored_date_range(ticker_symbol, asset_type)

            frames: List[pd.DataFrame] = []
            exchange = currency = None
            fetched_any = False

            def _fetch(**kwargs) -> pd.DataFrame:
                nonlocal exchange, currency, fetched_any
                history = self.market_data.get_history(
                    ticker_symbol,
                    asset_type=asset_type,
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
                        f'No new price data for {ticker_symbol} (stored up to {stored_end})'
                    )
                    return {
                        'success': True,
                        'count': 0,
                        'date_range': {
                            'start': stored_start.isoformat() if stored_start else None,
                            'end': stored_end.isoformat() if stored_end else None,
                        },
                    }
                logger.warning(f'No price data available for {ticker_symbol}')
                return {'success': False, 'error': 'No data available', 'count': 0}

            # Save data to database
            records_saved = self._save_price_data(
                ticker_symbol=ticker_symbol,
                asset_type=asset_type,
                hist_data=hist_data,
                exchange=exchange,
                currency=currency,
            )

            logger.info(f'Saved {records_saved} price records for {ticker_symbol}')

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
            logger.exception(f'Error loading price data for {ticker_symbol}: {e}')
            return {'success': False, 'error': 'Failed to load price data', 'count': 0}

    def _save_price_data(
        self,
        ticker_symbol: str,
        asset_type: AssetType,
        hist_data: pd.DataFrame,
        exchange: Optional[str] = None,
        currency: Optional[str] = None,
    ) -> int:
        """
        Save price data to asset_price_data table (batch upsert)

        Args:
            ticker_symbol: Ticker symbol
            asset_type: AssetType enum
            hist_data: DataFrame from yfinance with OHLCV data
            exchange: Exchange name (optional)
            currency: Currency code (optional)

        Returns:
            Number of records saved
        """
        records_saved = 0

        # Load existing rows for the fetched window in one query instead of
        # one SELECT per bar.
        fetched_dates = [d.date() if isinstance(d, pd.Timestamp) else d for d in hist_data.index]
        existing_by_date = {}
        if fetched_dates:
            existing_by_date = {
                r.date: r
                for r in self.db.execute(
                    select(AssetPriceData).where(
                        and_(
                            AssetPriceData.asset_type == asset_type,
                            AssetPriceData.ticker_symbol == ticker_symbol,
                            AssetPriceData.date.in_(fetched_dates),
                        )
                    )
                )
                .scalars()
                .all()
            }

        for date_val, row in hist_data.iterrows():
            # Convert date
            if isinstance(date_val, pd.Timestamp):
                date_obj = date_val.date()
            else:
                date_obj = date_val

            existing = existing_by_date.get(date_obj)

            # Prepare data (handle NaN values)
            open_val = None if pd.isna(row.get('Open')) else float(row['Open'])
            high_val = None if pd.isna(row.get('High')) else float(row['High'])
            low_val = None if pd.isna(row.get('Low')) else float(row['Low'])
            close_val = float(row['Close']) if not pd.isna(row['Close']) else None
            volume_val = None if pd.isna(row.get('Volume')) else int(row['Volume'])
            adj_close_val = None if pd.isna(row.get('Adj Close')) else float(row['Adj Close'])
            dividends_val = None if pd.isna(row.get('Dividends')) else float(row['Dividends'])
            splits_val = None if pd.isna(row.get('Stock Splits')) else float(row['Stock Splits'])

            if close_val is None:
                continue  # Skip rows without close price

            if existing:
                # Update existing record
                existing.open = open_val
                existing.high = high_val
                existing.low = low_val
                existing.close = close_val
                existing.volume = volume_val
                existing.adjusted_close = adj_close_val
                existing.dividends = dividends_val or 0.0
                existing.stock_splits = splits_val
                existing.exchange = exchange
                existing.currency = currency
            else:
                # Create new record
                price_record = AssetPriceData(
                    asset_type=asset_type,
                    ticker_symbol=ticker_symbol,
                    date=date_obj,
                    open=open_val,
                    high=high_val,
                    low=low_val,
                    close=close_val,
                    volume=volume_val,
                    adjusted_close=adj_close_val,
                    dividends=dividends_val or 0.0,
                    stock_splits=splits_val,
                    exchange=exchange,
                    currency=currency,
                )
                self.db.add(price_record)

            records_saved += 1

        self.db.commit()
        return records_saved

    def get_price_data(
        self,
        ticker_symbol: str,
        asset_type: AssetType,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
        limit: Optional[int] = None,
    ) -> List[AssetPriceData]:
        """
        Retrieve price data from database

        Args:
            ticker_symbol: Ticker symbol
            asset_type: AssetType enum
            start_date: Start date (optional)
            end_date: End date (optional)
            limit: Maximum number of records (optional)

        Returns:
            List of AssetPriceData records
        """
        query = select(AssetPriceData).where(
            and_(
                AssetPriceData.asset_type == asset_type,
                AssetPriceData.ticker_symbol == ticker_symbol,
            )
        )

        if start_date:
            query = query.where(AssetPriceData.date >= start_date)
        if end_date:
            query = query.where(AssetPriceData.date <= end_date)

        query = query.order_by(desc(AssetPriceData.date))

        if limit:
            query = query.limit(limit)

        results = self.db.execute(query).scalars().all()

        # Fallback for legacy stock storage: if there is no data in the universal
        # asset_price_data table for stocks, read from stock_price_data.
        if results or asset_type != AssetType.STOCK:
            return results

        stock = (
            self.db.execute(select(Stock).where(Stock.ticker_symbol == ticker_symbol))
            .scalars()
            .first()
        )
        if not stock:
            return []

        sp_query = select(StockPriceData).where(StockPriceData.stock_id == stock.id)
        if start_date:
            sp_query = sp_query.where(StockPriceData.date >= start_date)
        if end_date:
            sp_query = sp_query.where(StockPriceData.date <= end_date)

        sp_query = sp_query.order_by(desc(StockPriceData.date))
        if limit:
            sp_query = sp_query.limit(limit)

        stock_rows = self.db.execute(sp_query).scalars().all()

        # Map legacy rows to transient AssetPriceData objects for a consistent API.
        return [
            AssetPriceData(
                asset_type=AssetType.STOCK,
                ticker_symbol=ticker_symbol,
                date=r.date,
                open=r.open,
                high=r.high,
                low=r.low,
                close=r.close,
                volume=r.volume,
                adjusted_close=r.adjusted_close,
                dividends=r.dividends or 0.0,
                stock_splits=r.stock_splits,
                exchange=r.exchange,
                currency=r.currency,
            )
            for r in stock_rows
        ]

    def get_latest_price(
        self, ticker_symbol: str, asset_type: AssetType
    ) -> Optional[AssetPriceData]:
        """
        Get the most recent price record

        Args:
            ticker_symbol: Ticker symbol
            asset_type: AssetType enum

        Returns:
            Most recent AssetPriceData record or None
        """
        record = (
            self.db.execute(
                select(AssetPriceData)
                .where(
                    and_(
                        AssetPriceData.asset_type == asset_type,
                        AssetPriceData.ticker_symbol == ticker_symbol,
                    )
                )
                .order_by(desc(AssetPriceData.date))
            )
            .scalars()
            .first()
        )

        if record or asset_type != AssetType.STOCK:
            return record

        # Fallback to legacy stock_price_data
        legacy = self.get_price_data(
            ticker_symbol=ticker_symbol, asset_type=AssetType.STOCK, limit=1
        )
        return legacy[0] if legacy else None

    def get_price_on_date(
        self, ticker_symbol: str, asset_type: AssetType, target_date: date
    ) -> Optional[AssetPriceData]:
        """
        Get price data for a specific date

        Args:
            ticker_symbol: Ticker symbol
            asset_type: AssetType enum
            target_date: Target date

        Returns:
            AssetPriceData record or None
        """
        record = (
            self.db.execute(
                select(AssetPriceData).where(
                    and_(
                        AssetPriceData.asset_type == asset_type,
                        AssetPriceData.ticker_symbol == ticker_symbol,
                        AssetPriceData.date == target_date,
                    )
                )
            )
            .scalars()
            .first()
        )

        if record or asset_type != AssetType.STOCK:
            return record

        # Fallback to legacy stock_price_data
        stock = (
            self.db.execute(select(Stock).where(Stock.ticker_symbol == ticker_symbol))
            .scalars()
            .first()
        )
        if not stock:
            return None

        legacy_row = (
            self.db.execute(
                select(StockPriceData).where(
                    and_(
                        StockPriceData.stock_id == stock.id,
                        StockPriceData.date == target_date,
                    )
                )
            )
            .scalars()
            .first()
        )
        if not legacy_row:
            return None

        return AssetPriceData(
            asset_type=AssetType.STOCK,
            ticker_symbol=ticker_symbol,
            date=legacy_row.date,
            open=legacy_row.open,
            high=legacy_row.high,
            low=legacy_row.low,
            close=legacy_row.close,
            volume=legacy_row.volume,
            adjusted_close=legacy_row.adjusted_close,
            dividends=legacy_row.dividends or 0.0,
            stock_splits=legacy_row.stock_splits,
            exchange=legacy_row.exchange,
            currency=legacy_row.currency,
        )

    def delete_price_data(
        self,
        ticker_symbol: str,
        asset_type: AssetType,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
    ) -> int:
        """
        Delete price data for a ticker symbol

        Args:
            ticker_symbol: Ticker symbol
            asset_type: AssetType enum
            start_date: Start date (optional, deletes all if not specified)
            end_date: End date (optional)

        Returns:
            Number of records deleted
        """
        query = select(AssetPriceData).where(
            and_(
                AssetPriceData.asset_type == asset_type,
                AssetPriceData.ticker_symbol == ticker_symbol,
            )
        )

        if start_date:
            query = query.where(AssetPriceData.date >= start_date)
        if end_date:
            query = query.where(AssetPriceData.date <= end_date)

        count = self.db.execute(select(func.count()).select_from(query.subquery())).scalar()
        self.db.execute(
            delete(AssetPriceData).where(
                and_(
                    AssetPriceData.asset_type == asset_type,
                    AssetPriceData.ticker_symbol == ticker_symbol,
                    *([AssetPriceData.date >= start_date] if start_date else []),
                    *([AssetPriceData.date <= end_date] if end_date else []),
                )
            )
        )
        self.db.commit()

        return count
