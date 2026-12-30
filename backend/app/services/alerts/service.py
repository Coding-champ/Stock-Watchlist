"""Alert checking service."""

from datetime import datetime, timezone
from typing import Any, Dict, List
import logging

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.models import Alert as AlertModel
from backend.app.services.market_data.orchestrator import get_market_data_orchestrator

from .batch_loader import BatchAlertDataLoader
from .evaluators_fundamental import (
    check_earnings_alert,
    check_pe_ratio_alert,
)
from .evaluators_price import (
    check_price_alert,
    check_price_change_percent_alert,
    check_volume_spike_alert,
)
from .evaluators_technical import (
    check_ma_cross_alert,
    check_macd_divergence_alert,
    check_percent_from_sma_alert,
    check_rsi_alert,
    check_rsi_divergence_alert,
    check_rsi_falls_below_alert,
    check_trailing_stop_alert,
    check_volatility_alert,
)

logger = logging.getLogger(__name__)


class AlertService:
    """Evaluates active alerts from a batch-loaded market-data context."""

    def __init__(self, db: Session):
        self.db = db
        self._stock_data_cache: Dict[str, Any] = {}
        self.market_data = get_market_data_orchestrator()
        self.data_loader = BatchAlertDataLoader(self.market_data)

    def check_all_active_alerts(self) -> Dict[str, Any]:
        alerts = (
            self.db.execute(select(AlertModel).where(AlertModel.is_active == True)).scalars().all()
        )
        if not alerts:
            return {
                'checked_count': 0,
                'triggered_count': 0,
                'error_count': 0,
                'triggered_alerts': [],
                'timestamp': datetime.now(timezone.utc).isoformat(),
            }

        self._batch_load_stock_data(alerts)
        triggered_alerts = []
        error_count = 0

        for alert in alerts:
            try:
                if alert.expiry_date and alert.expiry_date < datetime.now(timezone.utc):
                    alert.is_active = False
                    self.db.commit()
                    continue

                if self._check_alert_optimized(alert):
                    alert.last_triggered = datetime.now(timezone.utc)
                    alert.trigger_count += 1
                    self.db.commit()
                    triggered_alerts.append(
                        {
                            'alert_id': alert.id,
                            'stock_id': alert.stock_id,
                            'stock_name': alert.stock.name,
                            'ticker_symbol': alert.stock.ticker_symbol,
                            'alert_type': alert.alert_type,
                            'condition': alert.condition,
                            'threshold_value': alert.threshold_value,
                            'notes': alert.notes,
                            'triggered_at': alert.last_triggered.isoformat(),
                        }
                    )
            except Exception as exc:
                error_count += 1
                logger.error('Error checking alert %s: %s', alert.id, exc)

        result = {
            'checked_count': len(alerts),
            'triggered_count': len(triggered_alerts),
            'error_count': error_count,
            'triggered_alerts': triggered_alerts,
            'timestamp': datetime.now(timezone.utc).isoformat(),
        }
        self._stock_data_cache.clear()
        return result

    def _batch_load_stock_data(self, alerts: List[AlertModel]) -> None:
        self._stock_data_cache = self.data_loader.load(alerts)

    def _check_alert_optimized(self, alert: AlertModel) -> bool:
        ticker_symbol = alert.stock.ticker_symbol
        cached_data = self._stock_data_cache.get(ticker_symbol)
        if not cached_data:
            logger.warning('No cached data for %s, skipping alert %s', ticker_symbol, alert.id)
            return False

        alert_type = alert.alert_type
        if alert_type == 'price':
            return check_price_alert(alert, cached_data)
        if alert_type == 'pe_ratio':
            return check_pe_ratio_alert(alert, cached_data)
        if alert_type == 'earnings':
            return check_earnings_alert(alert, cached_data)
        if alert_type == 'price_change_percent':
            return check_price_change_percent_alert(alert, cached_data)
        if alert_type == 'volume_spike':
            return check_volume_spike_alert(alert, cached_data)
        if alert_type == 'rsi':
            return check_rsi_alert(alert, self.market_data)
        if alert_type == 'rsi_falls_below':
            return check_rsi_falls_below_alert(alert, self.market_data)
        if alert_type == 'rsi_bullish_divergence':
            return check_rsi_divergence_alert(alert, self.market_data, bullish=True)
        if alert_type == 'rsi_bearish_divergence':
            return check_rsi_divergence_alert(alert, self.market_data, bullish=False)
        if alert_type == 'macd_bullish_divergence':
            return check_macd_divergence_alert(alert, self.market_data, bullish=True)
        if alert_type == 'macd_bearish_divergence':
            return check_macd_divergence_alert(alert, self.market_data, bullish=False)
        if alert_type == 'ma_cross':
            return check_ma_cross_alert(alert, cached_data)
        if alert_type == 'percent_from_sma':
            return check_percent_from_sma_alert(alert, cached_data)
        if alert_type == 'trailing_stop':
            return check_trailing_stop_alert(alert, cached_data)
        if alert_type == 'volatility':
            return check_volatility_alert(alert, self.market_data)
        if alert_type == 'composite':
            options = alert.composite_conditions
            if isinstance(options, list):
                return all(bool(option) for option in options)
            if isinstance(options, dict):
                return all(bool(value) for value in options.values())
            return False

        logger.warning('Unknown alert type: %s', alert_type)
        return False

    def _evaluate_condition(self, value: float, condition: str, threshold: float) -> bool:
        from backend.app.services.alert_core import evaluate_condition

        return evaluate_condition(value, condition, threshold)

    def _check_alert(self, alert: AlertModel) -> bool:
        self._batch_load_stock_data([alert])
        return self._check_alert_optimized(alert)

    def check_single_alert(self, alert_id: int) -> Dict[str, Any]:
        alert = (
            self.db.execute(select(AlertModel).where(AlertModel.id == alert_id)).scalars().first()
        )
        if not alert:
            return {'error': 'Alert not found'}
        try:
            triggered = self._check_alert(alert)
            if triggered:
                alert.last_triggered = datetime.now(timezone.utc)
                alert.trigger_count += 1
                self.db.commit()
            return {
                'alert_id': alert.id,
                'is_triggered': triggered,
                'checked_at': datetime.now(timezone.utc).isoformat(),
                'trigger_count': alert.trigger_count,
            }
        except Exception:
            logger.exception('Error checking single alert id=%s', alert.id)
            return {'alert_id': alert.id, 'error': 'Failed to check alert'}
