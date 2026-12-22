from datetime import datetime

from dateutil.relativedelta import relativedelta
from sqlalchemy import asc, desc
from sqlalchemy.orm import Session

from backend.app.models import (
    ExtendedStockDataCache,
    Stock,
    StockPriceData,
)
from backend.app.services.fundamental_data_service import FundamentalDataService
from backend.app.services.stock_query_service import StockQueryService


class StockPeerService:
    def __init__(self, db: Session):
        self.db = db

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

        peers_query = (
            self.db.query(Stock)
            .filter(getattr(Stock, key_field) == key_value, Stock.id != stock_id)
            .limit(limit)
            .all()
        )
        candidates = peers_query or self.db.query(Stock).filter(Stock.id != stock_id).all()
        peers = []

        for peer in candidates:
            cache = (
                self.db.query(ExtendedStockDataCache)
                .filter(ExtendedStockDataCache.stock_id == peer.id)
                .first()
            )
            latest = (
                self.db.query(StockPriceData)
                .filter(StockPriceData.stock_id == peer.id)
                .order_by(desc(StockPriceData.date))
                .first()
            )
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
                if value is None and price:
                    fund_df = FundamentalDataService(self.db).get_fundamental_dataframe(peer.id)
                    if fund_df is not None and not fund_df.empty:
                        rec = fund_df.reset_index().iloc[0]
                        eps = rec.get('eps_basic') or rec.get('eps_diluted')
                        if eps and float(eps) != 0:
                            value = price / float(eps)
            elif metric == 'price_to_sales':
                ratios = (
                    cache.extended_data.get('financial_ratios', {})
                    if cache and cache.extended_data
                    else {}
                )
                value = ratios.get('price_to_sales')
                if value is None and price and shares:
                    fund_df = FundamentalDataService(self.db).get_fundamental_dataframe(peer.id)
                    if fund_df is not None and not fund_df.empty:
                        revenue = fund_df.reset_index().iloc[0].get('revenue')
                        if revenue:
                            value = price * float(shares) / float(revenue)

            if value is not None:
                try:
                    value = float(value)
                except TypeError, ValueError:
                    continue
            else:
                continue

            performance = None
            now = datetime.utcnow().date()
            period = perf_period.lower()
            if period.endswith('y') and period[:-1].isdigit():
                start_date = now - relativedelta(years=int(period[:-1]))
            elif period.endswith('m') and period[:-1].isdigit():
                start_date = now - relativedelta(months=int(period[:-1]))
            else:
                start_date = now - relativedelta(years=1)

            start = (
                self.db.query(StockPriceData)
                .filter(
                    StockPriceData.stock_id == peer.id,
                    StockPriceData.date >= start_date,
                )
                .order_by(asc(StockPriceData.date))
                .first()
            )
            if not start:
                start = (
                    self.db.query(StockPriceData)
                    .filter(
                        StockPriceData.stock_id == peer.id,
                        StockPriceData.date <= start_date,
                    )
                    .order_by(desc(StockPriceData.date))
                    .first()
                )
            if start and latest and start.close not in (None, 0):
                performance = round(
                    (float(latest.close) - float(start.close)) / float(start.close) * 100.0,
                    2,
                )

            price_series = []
            if start_date and latest:
                rows = (
                    self.db.query(StockPriceData)
                    .filter(
                        StockPriceData.stock_id == peer.id,
                        StockPriceData.date >= start_date,
                        StockPriceData.date <= latest.date,
                    )
                    .order_by(asc(StockPriceData.date))
                    .all()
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
