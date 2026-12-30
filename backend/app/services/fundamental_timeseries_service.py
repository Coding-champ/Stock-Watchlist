from datetime import datetime, timezone
from typing import Optional

from dateutil.relativedelta import relativedelta
from fastapi import HTTPException
from sqlalchemy import select, desc
from sqlalchemy.orm import Session

from backend.app.models import StockPriceData
from backend.app.services.fundamental_data_service import FundamentalDataService
from backend.app.services.stock_query_service import StockQueryService


class FundamentalTimeseriesService:
    def __init__(self, db: Session):
        self.db = db

    def get_timeseries(
        self,
        stock_id: int,
        metric: str,
        period: str,
        frequency: str,
        metrics: Optional[str],
    ) -> dict:
        stock = StockQueryService(self.db).get_stock_id_or_404(stock_id)
        fund_service = FundamentalDataService(self.db)
        financial_metrics = {
            'revenue',
            'earnings',
            'operating_income',
            'gross_profit',
            'ebitda',
            'total_assets',
            'total_liabilities',
            'shareholders_equity',
            'total_debt',
            'total_cash',
            'operating_cashflow',
            'free_cashflow',
        }

        if metrics is not None:
            selected = [item.strip() for item in metrics.split(',') if item.strip()]
            invalid = sorted(set(selected) - financial_metrics)
            if not selected or invalid:
                raise HTTPException(
                    status_code=400,
                    detail=f'Unsupported financial metric(s): {", ".join(invalid) or "none"}',
                )
            if frequency not in {'annual', 'quarterly'}:
                raise HTTPException(status_code=400, detail='frequency must be annual or quarterly')

            records = [
                record
                for record in fund_service.get_fundamental_data(stock_id)
                if record.period_end_date
                and (
                    (frequency == 'annual' and 'Q' not in record.period)
                    or (frequency == 'quarterly' and 'Q' in record.period)
                )
            ]
            records.sort(key=lambda record: record.period_end_date)
            if frequency == 'quarterly':
                records = records[-5:]
            else:
                years = {'3y': 3, '5y': 5, '10y': 10}.get(period, 5)
                cutoff = datetime.now(timezone.utc).date() - relativedelta(years=years)
                records = [record for record in records if record.period_end_date >= cutoff]
            series = [
                {
                    'date': record.period_end_date.strftime('%Y-%m-%d'),
                    'values': {
                        name: getattr(record, name)
                        for name in selected
                        if getattr(record, name) is not None
                    },
                }
                for record in records
            ]
            return {
                'stock_id': stock_id,
                'ticker': stock.ticker_symbol,
                'frequency': frequency,
                'period': period,
                'metrics': selected,
                'series': series,
            }

        try:
            df = fund_service.get_fundamental_dataframe(stock_id)
        except Exception:
            df = None
        series = []
        if df is not None and not df.empty:
            for rec in sorted(
                df.reset_index().to_dict(orient='records'),
                key=lambda row: row.get('period_end_date') or datetime.min,
            ):
                period_end = rec.get('period_end_date')
                if not period_end:
                    continue
                price_rec = (
                    self.db.execute(
                        select(StockPriceData)
                        .where(
                            StockPriceData.stock_id == stock_id,
                            StockPriceData.date <= period_end,
                        )
                        .order_by(desc(StockPriceData.date))
                    )
                    .scalars()
                    .first()
                )
                price = (
                    float(price_rec.close) if price_rec and price_rec.close is not None else None
                )
                eps = rec.get('eps_basic') or rec.get('eps_diluted')
                shares = rec.get('shares_outstanding')
                earnings = rec.get('earnings')
                if shares is None and earnings is not None and eps not in (None, 0):
                    shares = float(earnings) / float(eps)

                computed = None
                try:
                    if metric == 'pe_ratio' and eps not in (None, 0) and price:
                        computed = price / float(eps)
                    elif metric == 'price_to_sales' and rec.get('revenue') and shares and price:
                        computed = price * float(shares) / float(rec['revenue'])
                    elif (
                        metric == 'price_to_book'
                        and rec.get('shareholders_equity')
                        and shares
                        and price
                    ):
                        computed = price * float(shares) / float(rec['shareholders_equity'])
                    elif metric == 'ev_ebit' and rec.get('operating_income'):
                        if (
                            shares is not None
                            and price
                            and rec.get('total_debt') is not None
                            and rec.get('total_cash') is not None
                        ):
                            ev = (
                                price * float(shares)
                                + float(rec['total_debt'])
                                - float(rec['total_cash'])
                            )
                            if float(rec['operating_income']) != 0:
                                computed = ev / float(rec['operating_income'])
                except Exception:
                    computed = None
                if computed is not None:
                    series.append(
                        {
                            'date': period_end.strftime('%Y-%m-%d'),
                            'value': round(computed, 2),
                        }
                    )

        return {
            'stock_id': stock_id,
            'ticker': stock.ticker_symbol,
            'metric': metric,
            'period': period,
            'used_mock': False,
            'series': series,
        }
