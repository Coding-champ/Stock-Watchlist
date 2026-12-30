from datetime import datetime, timezone

import pandas as pd
from dateutil.relativedelta import relativedelta
from sqlalchemy import select, asc, desc
from sqlalchemy.orm import Session

from backend.app.models import Stock, StockPriceData
from backend.app.services.technical_indicators_service import (
    calculate_macd,
    calculate_rsi,
)
from backend.app.utils.signal_interpretation import interpret_macd, interpret_rsi


class StockPerformanceService:
    def __init__(self, db: Session):
        self.db = db

    def list_performance(
        self,
        period: str = '6m',
        points: int = 24,
        sort: str = 'desc',
        page: int = 1,
        limit: int = 24,
        include_signals: bool = True,
    ) -> dict:
        now = datetime.now(timezone.utc).date()
        period = (period or '6m').lower()
        if period.endswith('y') and period[:-1].isdigit():
            start_date = now - relativedelta(years=int(period[:-1]))
        elif period.endswith('m') and period[:-1].isdigit():
            start_date = now - relativedelta(months=int(period[:-1]))
        else:
            start_date = now - relativedelta(months=6)

        items = []
        for stock in self.db.execute(select(Stock)).scalars().all():
            latest = (
                self.db.execute(
                    select(StockPriceData)
                    .where(StockPriceData.stock_id == stock.id)
                    .order_by(desc(StockPriceData.date))
                )
                .scalars()
                .first()
            )
            if not latest:
                continue

            start_row = (
                self.db.execute(
                    select(StockPriceData)
                    .where(
                        StockPriceData.stock_id == stock.id,
                        StockPriceData.date >= start_date,
                    )
                    .order_by(asc(StockPriceData.date))
                )
                .scalars()
                .first()
            )
            if not start_row:
                start_row = (
                    self.db.execute(
                        select(StockPriceData)
                        .where(
                            StockPriceData.stock_id == stock.id,
                            StockPriceData.date <= start_date,
                        )
                        .order_by(desc(StockPriceData.date))
                    )
                    .scalars()
                    .first()
                )

            performance = None
            if start_row and start_row.close not in (None, 0) and latest.close is not None:
                performance = round(
                    (float(latest.close) - float(start_row.close)) / float(start_row.close) * 100.0,
                    2,
                )

            price_rows = (
                self.db.execute(
                    select(StockPriceData)
                    .where(
                        StockPriceData.stock_id == stock.id,
                        StockPriceData.date >= start_date,
                        StockPriceData.date <= latest.date,
                    )
                    .order_by(asc(StockPriceData.date))
                )
                .scalars()
                .all()
            )
            points_list = [
                {'date': row.date.strftime('%Y-%m-%d'), 'close': float(row.close)}
                for row in price_rows
                if row.close is not None
            ]

            if len(points_list) > points and points > 1:
                step = max(1, int(len(points_list) / points))
                price_series = [points_list[i] for i in range(0, len(points_list), step)][:points]
            else:
                price_series = points_list

            signals = None
            closes = [point['close'] for point in points_list]
            if include_signals and len(closes) >= 30:
                try:
                    rsi = calculate_rsi(pd.Series(closes))
                    macd = calculate_macd(pd.Series(closes))
                    rsi_value = rsi.get('value')
                    histogram = macd.get('histogram')
                    signals = {
                        'rsi': {
                            'value': float(rsi_value) if rsi_value is not None else None,
                            'signal': rsi.get('signal') or interpret_rsi(rsi_value)
                            if rsi_value is not None
                            else None,
                        },
                        'macd': {
                            'histogram': float(histogram) if histogram is not None else None,
                            'trend': macd.get('trend') or interpret_macd(histogram)
                            if histogram is not None
                            else None,
                        },
                    }
                except Exception:
                    signals = None

            items.append(
                {
                    'id': stock.id,
                    'ticker': stock.ticker_symbol,
                    'name': stock.name,
                    'performance_pct': performance,
                    'price_series': price_series,
                    'signals': signals,
                }
            )

        items.sort(
            key=lambda item: (
                item['performance_pct'] is None,
                item['performance_pct'] if sort == 'asc' else -(item['performance_pct'] or 0),
            )
        )
        total = len(items)
        start = (page - 1) * limit
        return {
            'items': items[start : start + limit],
            'total': total,
            'page': page,
            'limit': limit,
        }
