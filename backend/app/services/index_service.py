"""
Index Service
Service for managing market indices and their operations
"""

from datetime import date, datetime, timezone
from typing import Optional, List, Dict, Any
from sqlalchemy.orm import Session
from sqlalchemy import select, func, desc
import logging

from backend.app.models import MarketIndex, AssetType, StockPriceData
from backend.app.services.asset_price_service import AssetPriceService
from backend.app.services.index_constituent_service import IndexConstituentService

logger = logging.getLogger(__name__)


class IndexService:
    """Service for managing market indices"""

    def __init__(self, db: Session):
        self.db = db
        self.asset_price_service = AssetPriceService(db)
        self.constituent_service = IndexConstituentService(db)

    def create_index(
        self,
        ticker_symbol: str,
        name: str,
        region: Optional[str] = None,
        index_type: Optional[str] = None,
        calculation_method: Optional[str] = None,
        benchmark_index: Optional[str] = None,
        description: Optional[str] = None,
    ) -> MarketIndex:
        """
        Create a new market index

        Args:
            ticker_symbol: Ticker symbol (e.g., "^GSPC", "^DJI")
            name: Index name (e.g., "S&P 500")
            region: Geographic region (e.g., "US", "Germany")
            index_type: Type of index (e.g., "broad_market", "sector", "style")
            calculation_method: Method (e.g., "market_cap_weighted", "price_weighted")
            benchmark_index: Parent benchmark ticker (e.g., "^GSPC" for sector indices)
            description: Description text

        Returns:
            Created MarketIndex
        """
        # Check if index already exists
        existing = (
            self.db.execute(select(MarketIndex).where(MarketIndex.ticker_symbol == ticker_symbol))
            .scalars()
            .first()
        )

        if existing:
            logger.warning(f'Index {ticker_symbol} already exists')
            return existing

        index = MarketIndex(
            ticker_symbol=ticker_symbol,
            name=name,
            region=region,
            index_type=index_type,
            calculation_method=calculation_method,
            benchmark_index=benchmark_index,
            description=description,
        )

        self.db.add(index)
        self.db.commit()
        self.db.refresh(index)

        logger.info(f'Created index: {name} ({ticker_symbol})')
        return index

    def get_index_by_symbol(self, ticker_symbol: str) -> Optional[MarketIndex]:
        """
        Get index by ticker symbol

        Args:
            ticker_symbol: Ticker symbol

        Returns:
            MarketIndex or None
        """
        index = (
            self.db.execute(select(MarketIndex).where(MarketIndex.ticker_symbol == ticker_symbol))
            .scalars()
            .first()
        )
        if not index and ticker_symbol:
            # Fallback: Try with/without leading caret to be lenient ("^GSPC" vs "GSPC")
            alt_symbol = ticker_symbol[1:] if ticker_symbol.startswith('^') else f'^{ticker_symbol}'
            index = (
                self.db.execute(select(MarketIndex).where(MarketIndex.ticker_symbol == alt_symbol))
                .scalars()
                .first()
            )
        if not index and ticker_symbol:
            # Fallback: case-insensitive match
            index = (
                self.db.execute(
                    select(MarketIndex).where(
                        func.lower(MarketIndex.ticker_symbol) == ticker_symbol.lower()
                    )
                )
                .scalars()
                .first()
            )
        return index

    def get_index_by_id(self, index_id: int) -> Optional[MarketIndex]:
        """
        Get index by ID

        Args:
            index_id: Index ID

        Returns:
            MarketIndex or None
        """
        return (
            self.db.execute(select(MarketIndex).where(MarketIndex.id == index_id)).scalars().first()
        )

    def get_all_indices(
        self, region: Optional[str] = None, index_type: Optional[str] = None
    ) -> List[MarketIndex]:
        """
        Get all indices with optional filtering

        Args:
            region: Filter by region (optional)
            index_type: Filter by type (optional)

        Returns:
            List of MarketIndex
        """
        query = select(MarketIndex)

        if region:
            query = query.where(MarketIndex.region == region)
        if index_type:
            query = query.where(MarketIndex.index_type == index_type)

        return self.db.execute(query.order_by(MarketIndex.name)).scalars().all()

    def update_index(self, ticker_symbol: str, **kwargs) -> Optional[MarketIndex]:
        """
        Update index metadata

        Args:
            ticker_symbol: Ticker symbol
            **kwargs: Fields to update

        Returns:
            Updated MarketIndex or None
        """
        index = self.get_index_by_symbol(ticker_symbol)
        if not index:
            return None

        for key, value in kwargs.items():
            if hasattr(index, key):
                setattr(index, key, value)

        index.updated_at = datetime.now(timezone.utc)
        self.db.commit()
        self.db.refresh(index)

        logger.info(f'Updated index: {ticker_symbol}')
        return index

    def delete_index(self, ticker_symbol: str) -> bool:
        """
        Delete an index (cascades to constituents and price data)

        Args:
            ticker_symbol: Ticker symbol

        Returns:
            True if deleted, False if not found
        """
        index = self.get_index_by_symbol(ticker_symbol)
        if not index:
            return False

        # Delete price data
        self.asset_price_service.delete_price_data(
            ticker_symbol=ticker_symbol, asset_type=AssetType.INDEX
        )

        # Delete index (constituents cascade automatically)
        self.db.delete(index)
        self.db.commit()

        logger.info(f'Deleted index: {ticker_symbol}')
        return True

    def load_index_price_data(
        self,
        ticker_symbol: str,
        period: str = 'max',
        interval: str = '1d',
        force_refresh: bool = False,
    ) -> Dict[str, Any]:
        """
        Load historical price data for an index

        Args:
            ticker_symbol: Index ticker symbol
            period: Time period
            interval: Data interval
            force_refresh: Re-fetch the full period window instead of only
                the missing head/tail

        Returns:
            Result dict with status and count
        """
        # Check if index exists
        index = self.get_index_by_symbol(ticker_symbol)
        if not index:
            return {'success': False, 'error': 'Index not found', 'count': 0}

        # Use AssetPriceService to load data
        return self.asset_price_service.load_and_save_price_data(
            ticker_symbol=ticker_symbol,
            asset_type=AssetType.INDEX,
            period=period,
            interval=interval,
            force_refresh=force_refresh,
        )

    def get_index_latest_price(self, ticker_symbol: str) -> Optional[Dict[str, Any]]:
        """
        Get latest price for an index

        Args:
            ticker_symbol: Index ticker symbol

        Returns:
            Price data dict or None
        """
        price_data = self.asset_price_service.get_latest_price(
            ticker_symbol=ticker_symbol, asset_type=AssetType.INDEX
        )

        if not price_data:
            return None

        return {
            'ticker_symbol': price_data.ticker_symbol,
            'date': price_data.date.isoformat(),
            'open': price_data.open,
            'high': price_data.high,
            'low': price_data.low,
            'close': price_data.close,
            'volume': price_data.volume,
            'currency': price_data.currency,
        }

    def get_index_price_history(
        self,
        ticker_symbol: str,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
        limit: Optional[int] = None,
    ) -> List[Dict[str, Any]]:
        """
        Get price history for an index

        Args:
            ticker_symbol: Index ticker symbol
            start_date: Start date (optional)
            end_date: End date (optional)
            limit: Max records (optional)

        Returns:
            List of price data dicts
        """
        price_data = self.asset_price_service.get_price_data(
            ticker_symbol=ticker_symbol,
            asset_type=AssetType.INDEX,
            start_date=start_date,
            end_date=end_date,
            limit=limit,
        )

        return [
            {
                'date': p.date.isoformat(),
                'open': p.open,
                'high': p.high,
                'low': p.low,
                'close': p.close,
                'volume': p.volume,
            }
            for p in price_data
        ]

    def get_index_top_flops(
        self, ticker_symbol: str, limit: Optional[int] = None
    ) -> Dict[str, Any]:
        """Return top and flop movers for an index based on daily % change.

        Uses last two available daily closes for each active constituent.

        If `limit` is `None`, all available movers are returned (no artificial cap).
        """
        index = self.get_index_by_symbol(ticker_symbol)
        if not index:
            return {'error': 'Index not found'}

        constituents = self.constituent_service.get_active_constituents(index.id)
        movers = []
        latest_ref_date = None

        for c in constituents:
            sym = c.stock.ticker_symbol
            recs = (
                self.db.execute(
                    select(StockPriceData)
                    .where(StockPriceData.stock_id == c.stock_id)
                    .order_by(desc(StockPriceData.date))
                    .limit(2)
                )
                .scalars()
                .all()
            )
            if not recs or len(recs) < 2:
                continue
            last, prev = recs[0], recs[1]
            if last.close is None or prev.close in (None, 0):
                continue
            try:
                change_pct = float((last.close / prev.close - 1.0) * 100.0)
            except Exception:
                continue
            latest_ref_date = latest_ref_date or last.date
            movers.append(
                {
                    'ticker': sym,
                    'name': c.stock.name,
                    'sector': c.stock.sector,
                    'industry': c.stock.industry,
                    'last_price': float(last.close),
                    'currency': last.currency,
                    'change_pct': round(change_pct, 2),
                }
            )

        # Sort all movers by percent change
        movers_sorted = sorted(movers, key=lambda x: x['change_pct'], reverse=True)

        # Apply limiting
        if limit is None:
            # Return all movers
            top = movers_sorted
            flops = list(reversed(movers_sorted))
        else:
            count = max(0, int(limit))
            # Top N best performers
            top = movers_sorted[:count]
            # Bottom N worst performers
            flops = movers_sorted[-count:] if count <= len(movers_sorted) else []
            flops.reverse()  # Show worst first

        return {
            'date': latest_ref_date.isoformat() if latest_ref_date else None,
            'limit': limit,
            'count_scanned': len(movers),
            'top': top,
            'flops': flops,
        }

    def get_sector_breakdown(self, ticker_symbol: str) -> Dict[str, Any]:
        """Aggregate active index constituents into a sector breakdown."""
        index = self.get_index_by_symbol(ticker_symbol)
        if not index:
            raise LookupError(f'Index {ticker_symbol} not found')

        constituents = self.constituent_service.get_active_constituents(index.id)
        sector_data: Dict[str, Dict[str, Any]] = {}
        total_weight = 0.0

        for constituent in constituents:
            stock = constituent.stock
            sector = stock.sector or 'Unknown'
            weight = constituent.weight or 0

            if sector not in sector_data:
                sector_data[sector] = {
                    'count': 0,
                    'total_weight': 0,
                    'stocks': [],
                }

            sector_data[sector]['count'] += 1
            sector_data[sector]['total_weight'] += weight
            sector_data[sector]['stocks'].append(
                {
                    'ticker_symbol': stock.ticker_symbol,
                    'name': stock.name,
                    'weight': weight,
                }
            )
            total_weight += weight

        sectors = []
        for sector, sector_info in sector_data.items():
            percentage = sector_info['total_weight'] / total_weight * 100 if total_weight > 0 else 0
            sectors.append(
                {
                    'sector': sector,
                    'count': sector_info['count'],
                    'weight': round(sector_info['total_weight'], 2),
                    'percentage': round(percentage, 2),
                    'top_stocks': sorted(
                        sector_info['stocks'],
                        key=lambda item: item['weight'],
                        reverse=True,
                    )[:5],
                }
            )

        sectors.sort(key=lambda item: item['weight'], reverse=True)
        return {
            'ticker_symbol': ticker_symbol,
            'total_constituents': len(constituents),
            'total_weight': round(total_weight, 2),
            'sectors': sectors,
        }
