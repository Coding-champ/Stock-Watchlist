"""
Stock Service
Handles CRUD operations for stocks with the new n:m watchlist relationship
"""

from sqlalchemy import select, and_, update, func
from sqlalchemy.orm import Session, joinedload
from typing import Optional, List, Dict, Any
from datetime import datetime
import logging
import math

from backend.app import schemas
from backend.app.models import Stock, StockInWatchlist, Watchlist
from backend.app.services.yfinance_service import (
    get_stock_info,
)
from backend.app.services.historical_price_service import HistoricalPriceService
from backend.app.services.fundamental_data_service import FundamentalDataService

logger = logging.getLogger(__name__)


def get_watchlist_entry_timestamp(entry: StockInWatchlist) -> Optional[datetime]:
    watchlist_created_at = entry.watchlist.created_at if entry.watchlist else None
    # Legacy migration could copy the stock's timestamp onto the association.
    if watchlist_created_at and (
        entry.created_at is None or entry.created_at < watchlist_created_at
    ):
        return watchlist_created_at
    return entry.created_at


def coerce_int_safe(value: Any) -> Optional[int]:
    """Safely coerce a numeric/string value to int, returning None for NaN/inf/invalid inputs."""
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, str) and not value.strip():
        return None
    try:
        numeric = float(value)
    except TypeError, ValueError:
        return None
    if not math.isfinite(numeric):
        return None
    return int(numeric)


def coerce_float_safe(value: Any) -> Optional[float]:
    """Safely coerce a numeric/string value to float, returning None for NaN/inf/invalid inputs."""
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, str) and not value.strip():
        return None
    try:
        numeric = float(value)
    except TypeError, ValueError:
        return None
    if not math.isfinite(numeric):
        return None
    return numeric


def _first_non_none(*values: Any) -> Any:
    for value in values:
        if value is not None:
            return value
    return None


def _first_coerced(coercer, *values: Any):
    for value in values:
        coerced = coercer(value)
        if coerced is not None:
            return coerced
    return None


def build_extended_stock_data(
    extended_data: Optional[Dict[str, Any]],
) -> Optional[schemas.ExtendedStockData]:
    """Normalize cached or raw yfinance extended_data into schemas.ExtendedStockData."""
    if not extended_data:
        return None

    risk_metrics_data = dict(extended_data.get('risk_metrics') or {})
    short_interest = _first_coerced(
        coerce_int_safe,
        extended_data.get('sharesShort'),
        extended_data.get('sharesShortPriorMonth'),
    )
    short_ratio = coerce_float_safe(extended_data.get('shortRatio'))
    short_percent = _first_coerced(
        coerce_float_safe,
        extended_data.get('shortPercent'),
        extended_data.get('shortPercentOfFloat'),
        extended_data.get('shortPercentFloat'),
    )
    if short_interest is not None:
        risk_metrics_data.setdefault('short_interest', short_interest)
    if short_ratio is not None:
        risk_metrics_data.setdefault('short_ratio', short_ratio)
    if short_percent is not None:
        risk_metrics_data.setdefault('short_percent', short_percent)

    book_value = _first_coerced(
        coerce_float_safe,
        extended_data.get('book_value'),
        extended_data.get('bookValue'),
        extended_data.get('bookValuePerShare'),
    )
    enterprise_value = _first_coerced(
        coerce_float_safe,
        extended_data.get('enterprise_value'),
        extended_data.get('enterpriseValue'),
    )

    vol_raw = extended_data.get('volume_data') or {}
    volume = _first_coerced(
        coerce_int_safe,
        vol_raw.get('volume'),
        extended_data.get('volume'),
    )
    average_volume = _first_coerced(
        coerce_int_safe,
        vol_raw.get('average_volume'),
        vol_raw.get('averageVolume'),
        extended_data.get('averageVolume'),
        extended_data.get('average_volume'),
    )
    average_volume_10days = _first_coerced(
        coerce_int_safe,
        vol_raw.get('average_volume_10days'),
        vol_raw.get('averageVolume10days'),
        vol_raw.get('averageVolume10Days'),
        extended_data.get('average_volume_10days'),
        extended_data.get('averageVolume10days'),
        extended_data.get('averageVolume10Days'),
        extended_data.get('ten_day_average_volume'),
    )
    volume_obj = schemas.VolumeData(
        volume=volume,
        average_volume=average_volume,
        average_volume_10days=average_volume_10days,
    )

    info_full = extended_data.get('info_full') or {}
    website = _first_non_none(
        extended_data.get('website'),
        extended_data.get('irWebsite'),
        extended_data.get('ir_website'),
        info_full.get('website') if isinstance(info_full, dict) else None,
    )
    ir_website = _first_non_none(
        extended_data.get('irWebsite'),
        extended_data.get('ir_website'),
        extended_data.get('website'),
    )

    return schemas.ExtendedStockData(
        business_summary=extended_data.get('business_summary'),
        financial_ratios=schemas.FinancialRatios(**(extended_data.get('financial_ratios') or {})),
        cashflow_data=schemas.CashflowData(**(extended_data.get('cashflow_data') or {})),
        dividend_info=schemas.DividendInfo(**(extended_data.get('dividend_info') or {})),
        price_data=schemas.PriceData(**(extended_data.get('price_data') or {})),
        volume_data=volume_obj,
        risk_metrics=schemas.RiskMetrics(**risk_metrics_data),
        book_value=book_value,
        enterprise_value=enterprise_value,
        website=website,
        ir_website=ir_website,
        fiscal_year_data=extended_data.get('fiscal_year_data'),
    )


class StockService:
    """Service for managing stocks and their watchlist associations"""

    def __init__(self, db: Session):
        self.db = db
        self.historical_service = HistoricalPriceService(db)
        self.fundamental_service = FundamentalDataService(db)

    def create_stock(
        self,
        ticker_symbol: str,
        name: Optional[str] = None,
        isin: Optional[str] = None,
        country: Optional[str] = None,
        industry: Optional[str] = None,
        sector: Optional[str] = None,
        business_summary: Optional[str] = None,
        exchange: Optional[str] = None,
        currency: Optional[str] = None,
    ) -> Stock:
        """
        Create a new stock (simple version without watchlist association)

        Args:
            ticker_symbol: Stock ticker symbol
            name: Stock name
            isin: ISIN code
            country: Country
            industry: Industry
            sector: Sector
            business_summary: Business description
            exchange: Exchange
            currency: Currency

        Returns:
            Created Stock object
        """
        # Check if stock already exists
        existing = (
            self.db.execute(select(Stock).where(Stock.ticker_symbol == ticker_symbol))
            .scalars()
            .first()
        )
        if existing:
            logger.warning(f'Stock {ticker_symbol} already exists')
            return existing

        stock = Stock(
            ticker_symbol=ticker_symbol.upper(),
            name=name or ticker_symbol,
            isin=isin,
            country=country,
            industry=industry,
            sector=sector,
            business_summary=business_summary,
        )

        self.db.add(stock)
        self.db.commit()
        self.db.refresh(stock)

        logger.info(f'Created stock: {ticker_symbol} (ID: {stock.id})')
        return stock

    def create_stock_with_watchlist(
        self,
        ticker_symbol: str,
        watchlist_id: int,
        observation_reasons: List[str] = None,
        observation_notes: Optional[str] = None,
        exchange: Optional[str] = None,
        currency: Optional[str] = None,
        expiry_enabled: bool = False,
        expiry_date: Optional[datetime] = None,
        load_historical: bool = True,
        load_fundamentals: bool = True,
    ) -> Dict[str, Any]:
        """
        Create a new stock or get existing, and add to watchlist
        Also loads historical and fundamental data

        Args:
            ticker_symbol: Stock ticker symbol
            watchlist_id: ID of watchlist to add stock to
            observation_reasons: List of observation reasons
            observation_notes: Optional notes
            exchange: Exchange (e.g., "XETRA", "NASDAQ")
            currency: Currency (e.g., "EUR", "USD")
            load_historical: Whether to load historical price data
            load_fundamentals: Whether to load fundamental data

        Returns:
            Dict with stock, watchlist entry, and load status
        """
        try:
            # Check if watchlist exists
            watchlist = (
                self.db.execute(select(Watchlist).where(Watchlist.id == watchlist_id))
                .scalars()
                .first()
            )
            if not watchlist:
                return {'success': False, 'error': 'Watchlist not found'}

            # Get or create stock
            stock = (
                self.db.execute(select(Stock).where(Stock.ticker_symbol == ticker_symbol))
                .scalars()
                .first()
            )

            if not stock:
                # Fetch stock info from yfinance
                stock_info = get_stock_info(ticker_symbol)
                if not stock_info:
                    return {
                        'success': False,
                        'error': f'Stock {ticker_symbol} not found',
                    }

                # Create new stock entry
                stock = Stock(
                    ticker_symbol=ticker_symbol.upper(),
                    name=stock_info.name,
                    isin=stock_info.isin if stock_info.isin else None,
                    country=stock_info.country,
                    industry=stock_info.industry,
                    sector=stock_info.sector,
                    business_summary=stock_info.business_summary,
                )
                self.db.add(stock)
                self.db.flush()  # Get the stock ID

                logger.info(f'Created new stock: {ticker_symbol} (ID: {stock.id})')

                # Load historical data in background
                if load_historical:
                    try:
                        hist_result = self.historical_service.load_and_save_historical_prices(
                            stock.id, period='max'
                        )
                        logger.info(
                            f'Loaded {hist_result.get("count", 0)} historical records for {ticker_symbol}'
                        )
                    except Exception as e:
                        logger.error(f'Error loading historical data: {e}')

                # Load fundamental data
                if load_fundamentals:
                    try:
                        fund_result = self.fundamental_service.load_and_save_fundamental_data(
                            stock.id
                        )
                        logger.info(
                            f'Loaded {fund_result.get("count", 0)} fundamental records for {ticker_symbol}'
                        )
                    except Exception as e:
                        logger.error(f'Error loading fundamental data: {e}')

            # Check if stock is already in this watchlist
            existing_entry = (
                self.db.execute(
                    select(StockInWatchlist).where(
                        and_(
                            StockInWatchlist.watchlist_id == watchlist_id,
                            StockInWatchlist.stock_id == stock.id,
                        )
                    )
                )
                .scalars()
                .first()
            )

            if existing_entry:
                return {
                    'success': False,
                    'error': 'Stock already in this watchlist',
                    'stock': stock,
                    'entry': existing_entry,
                }

            # Get max position in watchlist
            max_position = self.db.execute(
                select(func.count(StockInWatchlist.id)).where(
                    StockInWatchlist.watchlist_id == watchlist_id
                )
            ).scalar()

            # Create watchlist entry
            watchlist_entry = StockInWatchlist(
                watchlist_id=watchlist_id,
                stock_id=stock.id,
                position=max_position,
                exchange=exchange,
                currency=currency,
                observation_reasons=observation_reasons or [],
                observation_notes=observation_notes,
                expiry_enabled=expiry_enabled,
                expiry_date=expiry_date if expiry_enabled else None,
            )
            self.db.add(watchlist_entry)
            self.db.commit()

            logger.info(f'Added {ticker_symbol} to watchlist {watchlist_id}')

            return {
                'success': True,
                'stock': stock,
                'entry': watchlist_entry,
                'created_new': True,
            }

        except Exception as e:
            self.db.rollback()
            logger.exception(f'Error creating stock with watchlist: {e}')
            return {'success': False, 'error': 'Failed to add stock to watchlist'}

    def get_stocks_in_watchlist(self, watchlist_id: int) -> List[Dict[str, Any]]:
        """
        Get all stocks in a watchlist with their association data
        Returns API-compatible format

        Args:
            watchlist_id: ID of the watchlist

        Returns:
            List of stock dictionaries with watchlist context
        """
        try:
            # Query with join
            entries = (
                self.db.execute(
                    select(StockInWatchlist)
                    .where(StockInWatchlist.watchlist_id == watchlist_id)
                    .options(
                        joinedload(StockInWatchlist.stock),
                        joinedload(StockInWatchlist.watchlist),
                    )
                    .order_by(StockInWatchlist.position)
                )
                .scalars()
                .all()
            )

            # Format for API compatibility
            stocks = []
            for entry in entries:
                stock = entry.stock
                if not stock.is_active:
                    continue
                stock_dict = {
                    'id': stock.id,
                    'ticker_symbol': stock.ticker_symbol,
                    'name': stock.name,
                    'isin': stock.isin,
                    'wkn': stock.wkn,
                    'country': stock.country,
                    'industry': stock.industry,
                    'sector': stock.sector,
                    'business_summary': stock.business_summary,
                    'is_active': stock.is_active,
                    # Watchlist context from StockInWatchlist
                    'watchlist_id': entry.watchlist_id,
                    'position': entry.position,
                    'exchange': entry.exchange,
                    'currency': entry.currency,
                    'observation_reasons': entry.observation_reasons,
                    'observation_notes': entry.observation_notes,
                    'watchlist_added_at': get_watchlist_entry_timestamp(entry),
                    'created_at': stock.created_at,
                    'updated_at': stock.updated_at,
                }
                stocks.append(stock_dict)

            return stocks

        except Exception as e:
            logger.error(f'Error getting stocks in watchlist: {e}')
            return []

    def update_stock_master_data(
        self, stock_id: int, update_data: Dict[str, Any]
    ) -> Optional[Stock]:
        """
        Update stock master data (Stammdaten)

        Args:
            stock_id: Stock ID
            update_data: Dict with fields to update

        Returns:
            Updated stock or None
        """
        try:
            stock = self.db.execute(select(Stock).where(Stock.id == stock_id)).scalars().first()
            if not stock:
                return None

            # Update allowed fields
            allowed_fields = [
                'name',
                'isin',
                'wkn',
                'country',
                'industry',
                'sector',
                'business_summary',
            ]
            for field in allowed_fields:
                if field in update_data:
                    setattr(stock, field, update_data[field])

            self.db.commit()
            return stock

        except Exception as e:
            self.db.rollback()
            logger.error(f'Error updating stock master data: {e}')
            return None

    def update_watchlist_entry(
        self, watchlist_id: int, stock_id: int, update_data: Dict[str, Any]
    ) -> Optional[StockInWatchlist]:
        """
        Update stock-watchlist association data

        Args:
            watchlist_id: Watchlist ID
            stock_id: Stock ID
            update_data: Dict with fields to update

        Returns:
            Updated entry or None
        """
        try:
            entry = (
                self.db.execute(
                    select(StockInWatchlist).where(
                        and_(
                            StockInWatchlist.watchlist_id == watchlist_id,
                            StockInWatchlist.stock_id == stock_id,
                        )
                    )
                )
                .scalars()
                .first()
            )

            if not entry:
                return None

            # Update allowed fields
            allowed_fields = [
                'position',
                'exchange',
                'currency',
                'observation_reasons',
                'observation_notes',
            ]
            for field in allowed_fields:
                if field in update_data:
                    setattr(entry, field, update_data[field])

            self.db.commit()
            return entry

        except Exception as e:
            self.db.rollback()
            logger.error(f'Error updating watchlist entry: {e}')
            return None

    def move_stock_in_watchlist(self, watchlist_id: int, stock_id: int, new_position: int) -> bool:
        """
        Move a stock to a new position within the same watchlist

        Args:
            watchlist_id: Watchlist ID
            stock_id: Stock ID
            new_position: New position index

        Returns:
            True if successful
        """
        try:
            entry = (
                self.db.execute(
                    select(StockInWatchlist).where(
                        and_(
                            StockInWatchlist.watchlist_id == watchlist_id,
                            StockInWatchlist.stock_id == stock_id,
                        )
                    )
                )
                .scalars()
                .first()
            )

            if not entry:
                return False

            old_position = entry.position

            # Update positions of other stocks
            if new_position < old_position:
                # Moving up - shift others down
                self.db.execute(
                    update(StockInWatchlist)
                    .where(
                        and_(
                            StockInWatchlist.watchlist_id == watchlist_id,
                            StockInWatchlist.position >= new_position,
                            StockInWatchlist.position < old_position,
                        )
                    )
                    .values({StockInWatchlist.position: StockInWatchlist.position + 1})
                )
            elif new_position > old_position:
                # Moving down - shift others up
                self.db.execute(
                    update(StockInWatchlist)
                    .where(
                        and_(
                            StockInWatchlist.watchlist_id == watchlist_id,
                            StockInWatchlist.position > old_position,
                            StockInWatchlist.position <= new_position,
                        )
                    )
                    .values({StockInWatchlist.position: StockInWatchlist.position - 1})
                )

            # Update target position
            entry.position = new_position
            self.db.commit()

            return True

        except Exception as e:
            self.db.rollback()
            logger.error(f'Error moving stock: {e}')
            return False

    def copy_stock_to_watchlist(
        self,
        source_watchlist_id: int,
        stock_id: int,
        target_watchlist_id: int,
        position: Optional[int] = None,
    ) -> Optional[StockInWatchlist]:
        """
        Copy a stock to another watchlist

        Args:
            source_watchlist_id: Source watchlist ID
            stock_id: Stock ID
            target_watchlist_id: Target watchlist ID
            position: Optional position in target watchlist

        Returns:
            New watchlist entry or None
        """
        try:
            # Get source entry
            source_entry = (
                self.db.execute(
                    select(StockInWatchlist).where(
                        and_(
                            StockInWatchlist.watchlist_id == source_watchlist_id,
                            StockInWatchlist.stock_id == stock_id,
                        )
                    )
                )
                .scalars()
                .first()
            )

            if not source_entry:
                return None

            # Check if already in target
            existing = (
                self.db.execute(
                    select(StockInWatchlist).where(
                        and_(
                            StockInWatchlist.watchlist_id == target_watchlist_id,
                            StockInWatchlist.stock_id == stock_id,
                        )
                    )
                )
                .scalars()
                .first()
            )

            if existing:
                logger.warning(
                    f'Stock {stock_id} already in target watchlist {target_watchlist_id}'
                )
                return existing

            # Determine position
            if position is None:
                position = self.db.execute(
                    select(func.count(StockInWatchlist.id)).where(
                        StockInWatchlist.watchlist_id == target_watchlist_id
                    )
                ).scalar()

            # Create new entry
            new_entry = StockInWatchlist(
                watchlist_id=target_watchlist_id,
                stock_id=stock_id,
                position=position,
                exchange=source_entry.exchange,
                currency=source_entry.currency,
                observation_reasons=source_entry.observation_reasons,
                observation_notes=source_entry.observation_notes,
            )
            self.db.add(new_entry)
            self.db.commit()

            return new_entry

        except Exception as e:
            self.db.rollback()
            logger.error(f'Error copying stock to watchlist: {e}')
            return None

    def remove_stock_from_watchlist(self, watchlist_id: int, stock_id: int) -> bool:
        """
        Remove a stock from a watchlist

        Args:
            watchlist_id: Watchlist ID
            stock_id: Stock ID

        Returns:
            True if successful
        """
        try:
            entry = (
                self.db.execute(
                    select(StockInWatchlist).where(
                        and_(
                            StockInWatchlist.watchlist_id == watchlist_id,
                            StockInWatchlist.stock_id == stock_id,
                        )
                    )
                )
                .scalars()
                .first()
            )

            if not entry:
                return False

            self.db.delete(entry)

            # Re-index remaining stocks
            remaining = (
                self.db.execute(
                    select(StockInWatchlist).where(
                        and_(
                            StockInWatchlist.watchlist_id == watchlist_id,
                            StockInWatchlist.position > entry.position,
                        )
                    )
                )
                .scalars()
                .all()
            )

            for item in remaining:
                item.position -= 1

            self.db.commit()
            return True

        except Exception as e:
            self.db.rollback()
            logger.error(f'Error removing stock from watchlist: {e}')
            return False

    def delete_stock_completely(self, stock_id: int) -> bool:
        """
        Delete a stock completely from the database
        This will cascade delete all related data

        Args:
            stock_id: Stock ID

        Returns:
            True if successful
        """
        try:
            stock = self.db.execute(select(Stock).where(Stock.id == stock_id)).scalars().first()
            if not stock:
                return False

            self.db.delete(stock)
            self.db.commit()

            logger.info(f'Deleted stock {stock_id} completely')
            return True

        except Exception as e:
            self.db.rollback()
            logger.error(f'Error deleting stock: {e}')
            return False
