from datetime import datetime
from typing import Iterable
import logging

from backend.app.models import Alert, AssetType
from backend.app.services.market_data.orchestrator import get_market_data_orchestrator

logger = logging.getLogger(__name__)


class BatchAlertDataLoader:
    """Loads reusable market data for a batch of alerts."""

    def __init__(self, market_data=None):
        self.market_data = market_data or get_market_data_orchestrator()

    def load(self, alerts: Iterable[Alert]) -> dict:
        alert_list = list(alerts)
        ticker_symbols = list({
            alert.stock.ticker_symbol
            for alert in alert_list
            if getattr(alert, "stock", None)
        })
        result = {}

        for ticker_symbol in ticker_symbols:
            try:
                quote = self.market_data.get_quote(ticker_symbol, asset_type=AssetType.STOCK)
                history = self.market_data.get_history(
                    ticker_symbol,
                    asset_type=AssetType.STOCK,
                    period="3mo",
                    interval="1d",
                )
                frame = history.frame
                current_volume = None
                average_volume = None
                if frame is not None and not frame.empty and "Volume" in frame.columns:
                    volume_series = frame["Volume"].dropna()
                    if not volume_series.empty:
                        current_volume = float(volume_series.iloc[-1])
                        average_volume = float(volume_series.mean())

                fast_data = {
                    "price_data": {"current_price": quote.price},
                    "volume_data": {
                        "volume": current_volume,
                        "average_volume": average_volume,
                    },
                    "history": frame,
                }
                needs_extended = any(
                    alert.alert_type in ("pe_ratio", "volatility", "earnings")
                    for alert in alert_list
                    if getattr(alert.stock, "ticker_symbol", None) == ticker_symbol
                )
                if needs_extended:
                    fundamentals = self.market_data.get_fundamentals(
                        ticker_symbol,
                        asset_type=AssetType.STOCK,
                    )
                    extended_data = {
                        "financial_ratios": {
                            "pe_ratio": fundamentals.get("pe_ratio"),
                        },
                        "risk_metrics": {"volatility_30d": None},
                    }
                else:
                    extended_data = None
                result[ticker_symbol] = {
                    "fast_data": fast_data,
                    "extended_data": extended_data,
                    "loaded_at": datetime.utcnow(),
                }
            except Exception:
                result[ticker_symbol] = None

        return result
