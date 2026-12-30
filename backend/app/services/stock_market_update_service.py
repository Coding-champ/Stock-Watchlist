import logging
from datetime import date, datetime

from fastapi import HTTPException
from sqlalchemy import select, desc
from sqlalchemy.orm import Session

from backend.app.models import Stock, StockPriceData
from backend.app.services.persistent_cache_service import StockDataCacheService
from backend.app.services.fundamental_data_service import FundamentalDataService
from backend.app.services.historical_price_service import HistoricalPriceService
from backend.app.services.yfinance_service import (
    get_fast_market_data,
    get_fast_market_data_with_timestamp,
)

logger = logging.getLogger(__name__)


class StockMarketUpdateService:
    def __init__(self, db: Session):
        self.db = db

    def update(self, stock_id: int) -> dict:
        stock = self.db.execute(select(Stock).where(Stock.id == stock_id)).scalars().first()
        if not stock:
            raise HTTPException(status_code=404, detail='Stock not found')

        fundamentals_refreshed = False
        fundamental_service = FundamentalDataService(self.db)
        if fundamental_service.needs_refresh(stock_id):
            result = fundamental_service.load_and_save_fundamental_data(stock_id)
            fundamentals_refreshed = bool(result.get('success'))

        try:
            current_data = get_fast_market_data_with_timestamp(stock.ticker_symbol)
        except Exception:
            current_data = get_fast_market_data(stock.ticker_symbol)
        if not current_data:
            raise HTTPException(
                status_code=400,
                detail=f'Could not fetch market data for {stock.ticker_symbol}',
            )

        historical_service = HistoricalPriceService(self.db)
        try:
            historical_service.load_and_save_historical_prices(
                stock_id=stock_id, period='1mo', interval='1d'
            )
        except Exception as exc:
            logger.warning('Could not refresh historical data: %s', exc)
        self.db.commit()
        self.db.expire_all()

        latest = historical_service.get_latest_price(stock_id)
        change = None
        change_percent = None
        if latest and latest.close:
            previous = (
                self.db.execute(
                    select(StockPriceData)
                    .where(
                        StockPriceData.stock_id == stock_id,
                        StockPriceData.date < latest.date,
                    )
                    .order_by(desc(StockPriceData.date))
                )
                .scalars()
                .first()
            )
            if previous and previous.close:
                change = latest.close - previous.close
                change_percent = (change / previous.close) * 100
        if change is None:
            change = current_data.get('change')
            change_percent = current_data.get('change_percent')

        pe_ratio = None
        try:
            cache_service = StockDataCacheService(self.db)
            extended, _ = cache_service.get_cached_extended_data(stock_id, force_refresh=True)
            if extended and extended.get('extended_data'):
                pe_ratio = extended['extended_data'].get('financial_ratios', {}).get('pe_ratio')
            self.db.commit()
        except Exception as exc:
            logger.warning('Could not update extended data cache: %s', exc)

        current_price = latest.close if latest else current_data.get('current_price')
        volume = latest.volume if latest else current_data.get('volume')
        price_date = latest.date if latest else datetime.now().date()
        data = {
            'current_price': current_price,
            'pe_ratio': pe_ratio,
            'change': change,
            'change_percent': change_percent,
            'volume': volume,
            'date': price_date.isoformat() if isinstance(price_date, date) else str(price_date),
        }
        timestamp = current_data.get('timestamp') or current_data.get('last_updated')
        if timestamp:
            data['timestamp'] = timestamp
        return {
            'success': True,
            'stock_id': stock_id,
            'ticker_symbol': stock.ticker_symbol,
            'data': data,
            'fundamentals_refreshed': fundamentals_refreshed,
            'message': 'Market data updated successfully',
        }
