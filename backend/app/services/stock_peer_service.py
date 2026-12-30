from datetime import date, datetime, timezone
from typing import Dict, List, Optional

from dateutil.relativedelta import relativedelta
from sqlalchemy import select, asc, desc, func
from sqlalchemy.orm import Session

from backend.app.models import (
    ExtendedStockDataCache,
    Stock,
    StockFundamentalData,
    StockPriceData,
)
from backend.app.services.stock_query_service import StockQueryService


def _parse_perf_start_date(perf_period: str, reference_date: date) -> date:
    """Berechnet das Startdatum für die Peer-Performance-Periode."""
    period = perf_period.lower()
    if period.endswith('y') and period[:-1].isdigit():
        return reference_date - relativedelta(years=int(period[:-1]))
    if period.endswith('m') and period[:-1].isdigit():
        return reference_date - relativedelta(months=int(period[:-1]))
    return reference_date - relativedelta(years=1)


class StockPeerService:
    def __init__(self, db: Session):
        self.db = db

    def _load_latest_prices(
        self, stock_ids: List[int], max_date: Optional[date] = None
    ) -> Dict[int, StockPriceData]:
        """Lädt den jeweils jüngsten Schlusskurs (optional <= max_date) je Aktie in einer Query."""
        if not stock_ids:
            return {}
        filters = [StockPriceData.stock_id.in_(stock_ids)]
        if max_date is not None:
            filters.append(StockPriceData.date <= max_date)
        latest_dates_sq = (
            select(
                StockPriceData.stock_id,
                func.max(StockPriceData.date).label('max_date'),
            )
            .where(*filters)
            .group_by(StockPriceData.stock_id)
            .subquery()
        )
        rows = (
            self.db.execute(
                select(StockPriceData).join(
                    latest_dates_sq,
                    (StockPriceData.stock_id == latest_dates_sq.c.stock_id)
                    & (StockPriceData.date == latest_dates_sq.c.max_date),
                )
            )
            .scalars()
            .all()
        )
        return {row.stock_id: row for row in rows}

    def _load_latest_fundamentals(self, stock_ids: List[int]) -> Dict[int, StockFundamentalData]:
        """Lädt den jeweils aktuellsten Fundamentaldatensatz je Aktie in einer Query."""
        rows = (
            self.db.execute(
                select(StockFundamentalData)
                .where(StockFundamentalData.stock_id.in_(stock_ids))
                .order_by(
                    StockFundamentalData.stock_id.asc(),
                    desc(StockFundamentalData.period_end_date),
                )
            )
            .scalars()
            .all()
        )
        latest_by_stock: Dict[int, StockFundamentalData] = {}
        for row in rows:
            latest_by_stock.setdefault(row.stock_id, row)
        return latest_by_stock

    def _load_period_prices(
        self, stock_ids: List[int], start_date: date
    ) -> Dict[int, List[StockPriceData]]:
        """Lädt alle Kursreihen ab start_date je Aktie in einer Query."""
        rows = (
            self.db.execute(
                select(StockPriceData)
                .where(
                    StockPriceData.stock_id.in_(stock_ids),
                    StockPriceData.date >= start_date,
                )
                .order_by(StockPriceData.stock_id.asc(), asc(StockPriceData.date))
            )
            .scalars()
            .all()
        )
        grouped: Dict[int, List[StockPriceData]] = {}
        for row in rows:
            grouped.setdefault(row.stock_id, []).append(row)
        return grouped

    def get_peers(
        self,
        stock_id: int,
        metric: str = 'market_cap',
        by: str = 'sector',
        limit: int = 10,
        perf_period: str = '1y',
        perf_points: int = 12,
    ) -> dict:
        stock = StockQueryService(self.db).get_stock_id_or_404(stock_id)
        key_field = 'sector' if by != 'industry' else 'industry'
        key_value = getattr(stock, key_field, None)
        if not key_value:
            return {'stock_id': stock_id, 'ticker': stock.ticker_symbol, 'peers': []}

        candidates = (
            self.db.execute(
                select(Stock)
                .where(
                    getattr(Stock, key_field) == key_value,
                    Stock.id != stock_id,
                    Stock.is_active.is_(True),
                )
                .limit(limit)
            )
            .scalars()
            .all()
        )
        if not candidates:
            return {
                'stock_id': stock_id,
                'ticker': stock.ticker_symbol,
                'by': by,
                'metric': metric,
                'peers': [],
            }

        candidate_ids = [peer.id for peer in candidates]
        cache_entries = (
            self.db.execute(
                select(ExtendedStockDataCache).where(
                    ExtendedStockDataCache.stock_id.in_(candidate_ids)
                )
            )
            .scalars()
            .all()
        )
        cache_map = {entry.stock_id: entry for entry in cache_entries}
        latest_map = self._load_latest_prices(candidate_ids)

        fundamentals_map: Optional[Dict[int, StockFundamentalData]] = None
        if metric in ('pe_ratio', 'price_to_sales'):
            fundamentals_map = self._load_latest_fundamentals(candidate_ids)

        start_date = _parse_perf_start_date(perf_period, datetime.now(timezone.utc).date())
        period_prices_map = self._load_period_prices(candidate_ids, start_date)
        missing_anchor_ids = [
            pid for pid in candidate_ids if pid in latest_map and pid not in period_prices_map
        ]
        anchor_before_map = self._load_latest_prices(missing_anchor_ids, max_date=start_date)

        peers = []
        for peer in candidates:
            cache = cache_map.get(peer.id)
            latest = latest_map.get(peer.id)
            price = float(latest.close) if latest and latest.close is not None else None
            shares = None
            if cache and cache.extended_data:
                shares = cache.extended_data.get('sharesOutstanding') or cache.extended_data.get(
                    'shares_outstanding'
                )

            value = None
            if metric == 'market_cap':
                if cache and cache.extended_data:
                    extended = cache.extended_data
                    value = extended.get('market_cap') or extended.get('marketCap')
                    if value is None and isinstance(extended.get('financial_ratios'), dict):
                        value = extended['financial_ratios'].get('market_cap')
                if value is None and price and shares:
                    value = price * float(shares)
            elif metric == 'pe_ratio':
                ratios = (
                    cache.extended_data.get('financial_ratios', {})
                    if cache and cache.extended_data
                    else {}
                )
                value = ratios.get('pe_ratio')
                if value is None and price and fundamentals_map is not None:
                    fund = fundamentals_map.get(peer.id)
                    if fund:
                        eps = fund.eps_basic or fund.eps_diluted
                        if eps and float(eps) != 0:
                            value = price / float(eps)
            elif metric == 'price_to_sales':
                ratios = (
                    cache.extended_data.get('financial_ratios', {})
                    if cache and cache.extended_data
                    else {}
                )
                value = ratios.get('price_to_sales')
                if value is None and price and shares and fundamentals_map is not None:
                    fund = fundamentals_map.get(peer.id)
                    if fund and fund.revenue:
                        value = price * float(shares) / float(fund.revenue)

            if value is None:
                continue
            try:
                value = float(value)
            except TypeError, ValueError:
                continue

            performance = None
            price_series = []
            if latest:
                rows = [
                    row for row in period_prices_map.get(peer.id, []) if row.date <= latest.date
                ]
                start = rows[0] if rows else anchor_before_map.get(peer.id)
                if start and start.close not in (None, 0):
                    performance = round(
                        (float(latest.close) - float(start.close)) / float(start.close) * 100.0,
                        2,
                    )

                price_series = [
                    {'date': row.date.strftime('%Y-%m-%d'), 'close': float(row.close)}
                    for row in rows
                    if row.close is not None
                ]
                if len(price_series) > perf_points and perf_points > 1:
                    step = max(1, int(len(price_series) / perf_points))
                    price_series = [price_series[i] for i in range(0, len(price_series), step)][
                        :perf_points
                    ]

            peers.append(
                {
                    'name': peer.name,
                    'ticker': peer.ticker_symbol,
                    'value': value,
                    'performance': performance,
                    'price_series': price_series or None,
                }
            )

        peers.sort(key=lambda item: -(item['value']))
        return {
            'stock_id': stock_id,
            'ticker': stock.ticker_symbol,
            'by': by,
            'metric': metric,
            'peers': peers[:limit],
        }
