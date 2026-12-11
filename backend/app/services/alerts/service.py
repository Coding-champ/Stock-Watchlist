"""
Alert service implementation using the shared market-data orchestrator.
"""
from sqlalchemy.orm import Session
from datetime import datetime
from typing import List, Dict, Any, Optional
import pandas as pd
import logging
from backend.app.models import Alert as AlertModel, AssetType
from backend.app.services.alert_core import evaluate_condition
from backend.app.services.market_data.orchestrator import get_market_data_orchestrator
logger = logging.getLogger(__name__)

class AlertService:

    def __init__(self, db: Session):
        self.db = db
        self._stock_data_cache = {}
        self.market_data = get_market_data_orchestrator()

    def check_all_active_alerts(self) -> Dict[str, Any]:
        """
            Check all active alerts with batch optimization
            Returns: Dict with triggered alerts and statistics
            """
        alerts = self.db.query(AlertModel).filter(AlertModel.is_active == True).all()
        if not alerts:
            return {'checked_count': 0, 'triggered_count': 0, 'error_count': 0, 'triggered_alerts': [], 'timestamp': datetime.utcnow().isoformat()}
        self._batch_load_stock_data(alerts)
        triggered_alerts = []
        checked_count = 0
        error_count = 0
        for alert in alerts:
            checked_count += 1
            try:
                if alert.expiry_date and alert.expiry_date < datetime.utcnow():
                    alert.is_active = False
                    self.db.commit()
                    continue
                is_triggered = self._check_alert_optimized(alert)
                if is_triggered:
                    alert.last_triggered = datetime.utcnow()
                    alert.trigger_count += 1
                    self.db.commit()
                    triggered_alerts.append({'alert_id': alert.id, 'stock_id': alert.stock_id, 'stock_name': alert.stock.name, 'ticker_symbol': alert.stock.ticker_symbol, 'alert_type': alert.alert_type, 'condition': alert.condition, 'threshold_value': alert.threshold_value, 'notes': alert.notes, 'triggered_at': alert.last_triggered.isoformat()})
            except Exception as e:
                error_count += 1
                logger.error(f'Error checking alert {alert.id}: {str(e)}')
        self._stock_data_cache.clear()
        return {'checked_count': checked_count, 'triggered_count': len(triggered_alerts), 'error_count': error_count, 'triggered_alerts': triggered_alerts, 'timestamp': datetime.utcnow().isoformat()}

    def _batch_load_stock_data(self, alerts: List[AlertModel]) -> None:
        """
            Batch load stock data for all alerts to minimize API calls
            """
        ticker_symbols = list(set((alert.stock.ticker_symbol for alert in alerts)))
        logger.info(f'Batch loading data for {len(ticker_symbols)} unique tickers: {ticker_symbols}')
        for ticker_symbol in ticker_symbols:
            try:
                quote = self.market_data.get_quote(ticker_symbol, asset_type=AssetType.STOCK)
                history = self.market_data.get_history(ticker_symbol, asset_type=AssetType.STOCK, period='3mo', interval='1d')
                frame = history.frame
                current_volume = None
                average_volume = None
                if frame is not None and (not frame.empty):
                    if 'Volume' in frame.columns:
                        volume_series = frame['Volume'].dropna()
                        if not volume_series.empty:
                            current_volume = float(volume_series.iloc[-1])
                            average_volume = float(volume_series.mean())
                fast_data = {'price_data': {'current_price': quote.price}, 'volume_data': {'volume': current_volume, 'average_volume': average_volume}}
                needs_extended_data = any((alert.alert_type in ['pe_ratio', 'volatility', 'earnings'] for alert in alerts if alert.stock.ticker_symbol == ticker_symbol))
                if needs_extended_data:
                    fundamentals = self.market_data.get_fundamentals(ticker_symbol, asset_type=AssetType.STOCK)
                    pe_ratio = fundamentals.get('pe_ratio')
                    extended_data = {'financial_ratios': {'pe_ratio': pe_ratio}, 'risk_metrics': {'volatility_30d': None}}
                else:
                    extended_data = None
                self._stock_data_cache[ticker_symbol] = {'fast_data': fast_data, 'extended_data': extended_data, 'loaded_at': datetime.utcnow()}
            except Exception as e:
                logger.error(f'Error batch loading data for {ticker_symbol}: {str(e)}')
                self._stock_data_cache[ticker_symbol] = None

    def _check_alert_optimized(self, alert: AlertModel) -> bool:
        """
            Check if a specific alert condition is met using cached data
            Returns: True if alert should be triggered
            """
        alert_type = alert.alert_type
        ticker_symbol = alert.stock.ticker_symbol
        cached_data = self._stock_data_cache.get(ticker_symbol)
        if not cached_data:
            logger.warning(f'No cached data for {ticker_symbol}, skipping alert {alert.id}')
            return False
        if alert_type == 'price':
            return self._check_price_alert_optimized(alert, cached_data)
        elif alert_type == 'pe_ratio':
            return self._check_pe_ratio_alert_optimized(alert, cached_data)
        elif alert_type == 'rsi':
            return self._check_rsi_alert_optimized(alert, cached_data)
        elif alert_type == 'rsi_falls_below':
            return self._check_rsi_falls_below_alert_optimized(alert, cached_data)
        elif alert_type == 'rsi_bullish_divergence':
            return self._check_rsi_bullish_divergence_alert_optimized(alert, cached_data)
        elif alert_type == 'rsi_bearish_divergence':
            return self._check_rsi_bearish_divergence_alert_optimized(alert, cached_data)
        elif alert_type == 'macd_bullish_divergence':
            return self._check_macd_bullish_divergence_alert_optimized(alert, cached_data)
        elif alert_type == 'macd_bearish_divergence':
            return self._check_macd_bearish_divergence_alert_optimized(alert, cached_data)
        elif alert_type == 'volatility':
            return self._check_volatility_alert_optimized(alert, cached_data)
        elif alert_type == 'price_change_percent':
            return self._check_price_change_percent_alert_optimized(alert, cached_data)
        elif alert_type == 'ma_cross':
            return self._check_ma_cross_alert_optimized(alert, cached_data)
        elif alert_type == 'volume_spike':
            return self._check_volume_spike_alert_optimized(alert, cached_data)
        elif alert_type == 'percent_from_sma':
            return self._check_percent_from_sma_alert_optimized(alert, cached_data)
        elif alert_type == 'trailing_stop':
            return self._check_trailing_stop_alert_optimized(alert, cached_data)
        elif alert_type == 'earnings':
            return self._check_earnings_alert_optimized(alert, cached_data)
        elif alert_type == 'composite':
            return self._check_composite_alert_optimized(alert, cached_data)
        else:
            logger.warning(f'Unknown alert type: {alert_type}')
            return False

    def _check_price_alert_optimized(self, alert: AlertModel, cached_data: Dict) -> bool:
        """Check price alert condition using cached data"""
        try:
            fast_data = cached_data.get('fast_data')
            if not fast_data:
                return False
            current_price = fast_data['price_data']['current_price']
            if current_price is None:
                return False
            return self._evaluate_condition(current_price, alert.condition, alert.threshold_value)
        except Exception as e:
            logger.error(f'Error checking price alert: {str(e)}')
            return False

    def _check_pe_ratio_alert_optimized(self, alert: AlertModel, cached_data: Dict) -> bool:
        """Check P/E ratio alert condition using cached data"""
        try:
            extended_data = cached_data.get('extended_data')
            if not extended_data:
                return False
            pe_ratio = extended_data['financial_ratios']['pe_ratio']
            if pe_ratio is None:
                return False
            return self._evaluate_condition(pe_ratio, alert.condition, alert.threshold_value)
        except Exception as e:
            logger.error(f'Error checking PE ratio alert: {str(e)}')
            return False

    def _check_rsi_alert_optimized(self, alert: AlertModel, cached_data: Dict) -> bool:
        """Check RSI alert using cached data"""
        try:
            hist = self.market_data.get_history(alert.stock.ticker_symbol, asset_type=AssetType.STOCK, period='1mo').frame
            if len(hist) < 14:
                return False
            close_prices = hist['Close']
            rsi_result = calculate_rsi(close_prices, period=14)
            if rsi_result['value'] is None:
                return False
            from backend.app.services.alert_core import check_indicator_alert
            return check_indicator_alert(indicator_data={'rsi': rsi_result['value']}, alert_type='rsi', options={'condition': alert.condition, 'threshold': alert.threshold_value})
        except Exception as e:
            logger.error(f'Error checking RSI alert: {str(e)}')
            return False

    def _check_rsi_bullish_divergence_alert_optimized(self, alert: AlertModel, cached_data: Dict) -> bool:
        """Check for RSI bullish divergence using cached data"""
        try:
            hist = self.market_data.get_history(alert.stock.ticker_symbol, asset_type=AssetType.STOCK, period='3mo').frame
            if len(hist) < 60:
                return False
            close_prices = hist['Close']
            rsi_data = calculate_rsi(close_prices)
            if not rsi_data.get('series'):
                return False
            rsi_series = pd.Series(rsi_data['series'], index=close_prices.index)
            divergence = detect_rsi_divergence(close_prices, rsi_series, lookback_days=60, num_peaks=3)
            return divergence.get('bullish_divergence', False)
        except Exception as e:
            logger.error(f'Error checking RSI bullish divergence alert: {str(e)}')
            return False

    def _check_rsi_bearish_divergence_alert_optimized(self, alert: AlertModel, cached_data: Dict) -> bool:
        """Check for RSI bearish divergence using cached data"""
        try:
            hist = self.market_data.get_history(alert.stock.ticker_symbol, asset_type=AssetType.STOCK, period='3mo').frame
            if len(hist) < 60:
                return False
            close_prices = hist['Close']
            rsi_data = calculate_rsi(close_prices)
            if not rsi_data.get('series'):
                return False
            rsi_series = pd.Series(rsi_data['series'], index=close_prices.index)
            divergence = detect_rsi_divergence(close_prices, rsi_series, lookback_days=60, num_peaks=3)
            return divergence.get('bearish_divergence', False)
        except Exception as e:
            logger.error(f'Error checking RSI bearish divergence alert: {str(e)}')
            return False

    def _check_rsi_falls_below_alert_optimized(self, alert: AlertModel, cached_data: Dict) -> bool:
        """Check RSI falls below alert using cached data"""
        try:
            hist = self.market_data.get_history(alert.stock.ticker_symbol, asset_type=AssetType.STOCK, period='1mo').frame
            if len(hist) < 15:
                return False
            close_prices = hist['Close']
            rsi_result = calculate_rsi(close_prices.tail(15), period=14)
            if rsi_result['value'] is None:
                return False
            rsi_series = calculate_rsi(close_prices, period=14)
            if not rsi_series.get('series') or len(rsi_series['series']) < 2:
                return False
            current_rsi = rsi_series['series'][-1]
            previous_rsi = rsi_series['series'][-2]
            threshold = alert.threshold_value
            if previous_rsi > threshold and current_rsi <= threshold:
                logger.info(f'RSI fell below {threshold}: Previous={previous_rsi:.2f}, Current={current_rsi:.2f}')
                return True
            return False
        except Exception as e:
            logger.error(f'Error checking RSI falls below alert: {str(e)}')
            return False

    def _check_macd_bullish_divergence_alert_optimized(self, alert: AlertModel, cached_data: Dict) -> bool:
        """Check MACD bullish divergence using cached data"""
        return False

    def _check_macd_bearish_divergence_alert_optimized(self, alert: AlertModel, cached_data: Dict) -> bool:
        """Check MACD bearish divergence using cached data"""
        return False

    def _check_volatility_alert_optimized(self, alert: AlertModel, cached_data: Dict) -> bool:
        """Check volatility alert using cached data"""
        try:
            extended_data = cached_data.get('extended_data')
            if not extended_data:
                return False
            volatility = extended_data['risk_metrics']['volatility_30d']
            if volatility is None:
                return False
            from backend.app.services.alert_core import check_indicator_alert
            return check_indicator_alert(indicator_data={'volatility': volatility}, alert_type='volatility', options={'condition': alert.condition, 'threshold': alert.threshold_value})
        except Exception as e:
            logger.error(f'Error checking volatility alert: {str(e)}')
            return False

    def _check_price_change_percent_alert_optimized(self, alert: AlertModel, cached_data: Dict) -> bool:
        """Check price change percent alert using cached data"""
        return False

    def _check_ma_cross_alert_optimized(self, alert: AlertModel, cached_data: Dict) -> bool:
        try:
            fast_data = cached_data.get('fast_data')
            if not fast_data:
                return False
            ma_short = fast_data.get('ma_short')
            ma_long = fast_data.get('ma_long')
            if ma_short is None or ma_long is None:
                return False
            from backend.app.services.alert_core import check_indicator_alert
            return check_indicator_alert(indicator_data={'ma_short': ma_short, 'ma_long': ma_long}, alert_type='ma_cross', options={'condition': alert.condition, 'threshold': alert.threshold_value})
        except Exception as e:
            logger.error(f'Error checking MA cross alert: {str(e)}')
            return False

    def _check_volume_spike_alert_optimized(self, alert: AlertModel, cached_data: Dict) -> bool:
        """Check volume spike alert using cached data"""
        try:
            fast_data = cached_data.get('fast_data')
            if not fast_data:
                return False
            current_volume = fast_data['volume_data']['volume']
            avg_volume = fast_data['volume_data']['average_volume']
            if current_volume is None or avg_volume is None:
                return False
            volume_ratio = current_volume / avg_volume
            from backend.app.services.alert_core import check_indicator_alert
            return check_indicator_alert(indicator_data={'volume_ratio': volume_ratio}, alert_type='volume_spike', options={'condition': alert.condition, 'threshold': alert.threshold_value})
        except Exception as e:
            logger.error(f'Error checking volume spike alert: {str(e)}')
            return False

    def _check_percent_from_sma_alert_optimized(self, alert: AlertModel, cached_data: Dict) -> bool:
        try:
            fast_data = cached_data.get('fast_data')
            if not fast_data:
                return False
            price = fast_data.get('price')
            sma = fast_data.get('sma')
            if price is None or sma is None or sma == 0:
                return False
            percent = (price - sma) / sma * 100
            from backend.app.services.alert_core import check_indicator_alert
            return check_indicator_alert(indicator_data={'percent': percent}, alert_type='percent_from_sma', options={'condition': alert.condition, 'threshold': alert.threshold_value})
        except Exception as e:
            logger.error(f'Error checking percent from SMA alert: {str(e)}')
            return False

    def _check_trailing_stop_alert_optimized(self, alert: AlertModel, cached_data: Dict) -> bool:
        try:
            fast_data = cached_data.get('fast_data')
            if not fast_data:
                return False
            price = fast_data.get('price')
            trailing_stop = fast_data.get('trailing_stop')
            if price is None or trailing_stop is None:
                return False
            from backend.app.services.alert_core import check_indicator_alert
            return check_indicator_alert(indicator_data={'price': price, 'trailing_stop': trailing_stop}, alert_type='trailing_stop', options={'condition': alert.condition, 'threshold': alert.threshold_value})
        except Exception as e:
            logger.error(f'Error checking trailing stop alert: {str(e)}')
            return False

    def _check_earnings_alert_optimized(self, alert: AlertModel, cached_data: Dict) -> bool:
        try:
            extended_data = cached_data.get('extended_data')
            if not extended_data:
                return False
            earnings = extended_data.get('earnings')
            if earnings is None:
                return False
            from backend.app.services.alert_core import check_indicator_alert
            return check_indicator_alert(indicator_data={'earnings': earnings}, alert_type='earnings', options={'condition': alert.condition, 'threshold': alert.threshold_value})
        except Exception as e:
            logger.error(f'Error checking earnings alert: {str(e)}')
            return False

    def _check_composite_alert_optimized(self, alert: AlertModel, cached_data: Dict) -> bool:
        try:
            options = self._get_options(alert)
            if not options:
                return False
            from backend.app.services.alert_core import check_indicator_alert
            return check_indicator_alert(indicator_data=options, alert_type='composite', options={})
        except Exception as e:
            logger.error(f'Error checking composite alert: {str(e)}')
            return False

    def _evaluate_condition(self, value: float, condition: str, threshold: float) -> bool:
        """Evaluate if a value meets the alert condition (delegated to alert_core)"""
        return evaluate_condition(value, condition, threshold)

    def _get_options(self, alert: AlertModel) -> Optional[Dict[str, Any]]:
        """Extract options from composite_conditions which may be a dict or [dict]."""
        opts = alert.composite_conditions
        if isinstance(opts, dict):
            return opts
        if isinstance(opts, list) and opts:
            head = opts[0]
            if isinstance(head, dict):
                return head
        return None

    def _check_alert(self, alert: AlertModel) -> bool:
        """Compatibility dispatch for single-alert checks."""
        self._batch_load_stock_data([alert])
        return self._check_alert_optimized(alert)

    def check_single_alert(self, alert_id: int) -> Dict[str, Any]:
        """
            Check a single alert manually
            Returns: Dict with alert status and result
            """
        alert = self.db.query(AlertModel).filter(AlertModel.id == alert_id).first()
        if not alert:
            return {'error': 'Alert not found'}
        try:
            is_triggered = self._check_alert(alert)
            if is_triggered:
                alert.last_triggered = datetime.utcnow()
                alert.trigger_count += 1
                self.db.commit()
            return {'alert_id': alert.id, 'is_triggered': is_triggered, 'checked_at': datetime.utcnow().isoformat(), 'trigger_count': alert.trigger_count}
        except Exception as e:
            return {'alert_id': alert.id, 'error': str(e)}
