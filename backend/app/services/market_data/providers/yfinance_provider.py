from __future__ import annotations

from typing import Any, Dict

import yfinance as yf
import pandas as pd

from backend.app.models import AssetType

from ..contracts import (
    AssetCapabilities,
    MarketDataProvider,
    OHLCVFrame,
    QuoteDTO,
    SearchResult,
)


class YFinanceProvider(MarketDataProvider):
    name = "yfinance"
    asset_types = (
        AssetType.STOCK,
        AssetType.INDEX,
        AssetType.ETF,
        AssetType.BOND,
    )
    capabilities = AssetCapabilities(
        prices=True,
        history=True,
        search=True,
        fundamentals=True,
        analyst=True,
        dividends=True,
    )

    def get_quote(self, symbol: str) -> QuoteDTO:
        ticker = yf.Ticker(symbol)
        fast_info = getattr(ticker, "fast_info", None)
        price = getattr(fast_info, "last_price", None)
        if price is None:
            info = ticker.info or {}
            price = info.get("currentPrice") or info.get("regularMarketPrice")
        return QuoteDTO(
            symbol=symbol,
            price=float(price) if price is not None else None,
            metadata={"currency": getattr(fast_info, "currency", None)},
        )

    def get_history(
        self,
        symbol: str,
        period: str = "1mo",
        interval: str = "1d",
        start: str | None = None,
        end: str | None = None,
    ) -> OHLCVFrame:
        ticker = yf.Ticker(symbol)
        if start and end:
            frame = ticker.history(start=start, end=end, interval=interval)
        else:
            frame = ticker.history(period=period, interval=interval)
        info = {}
        try:
            info = yf.Ticker(symbol).info or {}
        except Exception:
            pass
        return OHLCVFrame(
            symbol=symbol,
            frame=frame,
            metadata={
                "exchange": info.get("exchange") or info.get("market"),
                "currency": info.get("currency"),
            },
        )

    def search(self, query: str) -> list[SearchResult]:
        results = yf.search(query) or []
        if isinstance(results, dict):
            results = results.get("quotes", [])
        return [
            SearchResult(
                symbol=item.get("symbol", ""),
                name=item.get("longname") or item.get("shortname"),
                exchange=item.get("exchange"),
                metadata=item,
            )
            for item in results
        ]

    def get_info(self, symbol: str) -> Dict[str, Any]:
        return yf.Ticker(symbol).info or {}

    def get_fundamentals(self, symbol: str) -> Dict[str, Any]:
        ticker = yf.Ticker(symbol)
        return {
            "quarterly_income": ticker.quarterly_income_stmt,
            "quarterly_balance": ticker.quarterly_balance_sheet,
            "quarterly_cashflow": ticker.quarterly_cashflow,
            "annual_income": ticker.income_stmt,
            "annual_balance": ticker.balance_sheet,
            "annual_cashflow": ticker.cashflow,
        }

    def get_analyst_data(self, symbol: str) -> Dict[str, Any]:
        ticker = yf.Ticker(symbol)
        info = ticker.info or {}
        return {
            "info": info,
            "recommendations": ticker.recommendations,
            "analyst_price_targets": ticker.analyst_price_targets,
            "current_price": info.get("currentPrice") or info.get("regularMarketPrice"),
        }

    def get_dividends_and_splits(self, symbol: str) -> Dict[str, Any]:
        ticker = yf.Ticker(symbol)
        return {"dividends": ticker.dividends, "splits": ticker.splits}

    def get_earnings_dates(self, symbol: str):
        return yf.Ticker(symbol).earnings_dates

    def get_fast_info(self, symbol: str) -> Dict[str, Any]:
        fast = getattr(yf.Ticker(symbol), "fast_info", None)
        if fast is None:
            return {}
        fields = (
            "last_price",
            "last_volume",
            "day_high",
            "day_low",
            "year_high",
            "year_low",
            "fifty_day_average",
            "two_hundred_day_average",
            "average_volume",
            "average_volume_10days",
            "market_cap",
            "currency",
            "timezone",
            "exchange",
            "quote_type",
            "shares_outstanding",
            "float_shares",
            "last_updated",
        )
        return {
            field: getattr(fast, field, None)
            for field in fields
        }

    def get_institutional_holders(self, symbol: str):
        holders = getattr(yf.Ticker(symbol), "institutional_holders", None)
        return holders if holders is not None else pd.DataFrame()

    def get_major_holders(self, symbol: str):
        holders = getattr(yf.Ticker(symbol), "major_holders", None)
        return holders if holders is not None else pd.DataFrame()

    def get_calendar(self, symbol: str) -> Dict[str, Any]:
        calendar = getattr(yf.Ticker(symbol), "calendar", None)
        if calendar is None:
            return {}
        if isinstance(calendar, dict):
            return calendar
        return {}

    def resolve_isin(self, isin: str) -> str | None:
        try:
            ticker = yf.utils.get_ticker_by_isin(isin)
            return ticker.upper() if ticker else None
        except Exception:
            return None
