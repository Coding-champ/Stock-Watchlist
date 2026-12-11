"""
Modular implementation for stock metrics.
"""

import pandas as pd
import numpy as np
from typing import Optional, Dict, Any, Tuple, List
import logging
from datetime import datetime, timedelta

from backend.app.services.technical_indicators_service import (
    calculate_rsi,
    calculate_macd,
    calculate_rsi_series,
    detect_rsi_divergence,
    detect_macd_divergence,
    analyze_technical_indicators_with_divergence,
)
from backend.app.services.indicators_core import calculate_sma, calculate_stochastic
from backend.app.utils.signal_interpretation import interpret_rsi, interpret_macd
from backend.app.utils.analyst_formatting import aggregate_analyst_metrics

logger = logging.getLogger(__name__)

from .technical import (
    _compare_price_to_sma,
    _calculate_price_momentum,
    _calculate_volume_metrics,
)
from .risk import calculate_maximum_drawdown, calculate_volatility_metrics

def calculate_chart_metrics_for_display(ticker_symbol: str, period: str = "1y") -> Dict[str, Any]:
    """
    Berechnet Chart-spezifische Metriken für das Frontend
    Diese Funktion kombiniert historische Daten und berechnet Metriken,
    die im Chart-Tab des StockDetailModal angezeigt werden.
    
    Args:
        ticker_symbol: Stock ticker symbol
        period: Time period for calculations
        
    Returns:
        Dict mit allen Chart-relevanten Metriken:
        - RSI (current value + series)
        - MACD (current values + series)
        - Volatility (30d, 90d, 365d)
        - Moving Averages (SMA 50, 200)
        - Volume Analysis
        - Price Momentum (1M, 3M, 6M, 12M)
    """
    from backend.app.services.yfinance_service import get_chart_data, calculate_technical_indicators
    
    try:
        # Get chart data
        chart_data = get_chart_data(ticker_symbol, period=period, interval="1d")
        if not chart_data or not chart_data.get('close'):
            return {'error': 'No chart data available'}
        
        close_prices = pd.Series(chart_data['close'])
        dates = chart_data['dates']
        
        # Get technical indicators
        indicators = calculate_technical_indicators(
            ticker_symbol,
            period=period,
            indicators=['sma_50', 'sma_200', 'rsi', 'macd', 'volatility']
        )
        
        result = {
            'ticker': ticker_symbol,
            'period': period,
            'as_of_date': dates[-1] if dates else None,
            'metrics': {}
        }
        
        # ===== RSI =====
        if indicators and 'rsi' in indicators.get('indicators', {}):
            rsi_series = indicators['indicators']['rsi']
            # Get latest non-None RSI value
            rsi_current = None
            for val in reversed(rsi_series):
                if val is not None and not (isinstance(val, float) and val != val):
                    rsi_current = val
                    break
            
            result['metrics']['rsi'] = {
                'current': round(rsi_current, 2) if rsi_current else None,
                'signal': interpret_rsi(rsi_current) if rsi_current else 'unknown',
                'description': 'Relative Strength Index (14-period)',
                'series': rsi_series  # Full series for chart
            }
        
        # ===== MACD =====
        if indicators and 'macd' in indicators.get('indicators', {}):
            macd_data = indicators['indicators']['macd']
            macd_series = macd_data['macd']
            signal_series = macd_data['signal']
            histogram_series = macd_data['histogram']
            
            # Get latest values
            macd_current = None
            signal_current = None
            histogram_current = None
            
            for val in reversed(macd_series):
                if val is not None and not (isinstance(val, float) and val != val):
                    macd_current = val
                    break
            for val in reversed(signal_series):
                if val is not None and not (isinstance(val, float) and val != val):
                    signal_current = val
                    break
            for val in reversed(histogram_series):
                if val is not None and not (isinstance(val, float) and val != val):
                    histogram_current = val
                    break
            
            result['metrics']['macd'] = {
                'macd_line': round(macd_current, 4) if macd_current else None,
                'signal_line': round(signal_current, 4) if signal_current else None,
                'histogram': round(histogram_current, 4) if histogram_current else None,
                'signal': interpret_macd(histogram_current) if histogram_current else 'unknown',
                'description': 'Moving Average Convergence Divergence',
                'series': {
                    'macd': macd_series,
                    'signal': signal_series,
                    'histogram': histogram_series
                }
            }
        
        # ===== Volatility =====
        if indicators and 'volatility' in indicators.get('indicators', {}):
            vol_series = indicators['indicators']['volatility']
            vol_current = None
            for val in reversed(vol_series):
                if val is not None and not (isinstance(val, float) and val != val):
                    vol_current = val
                    break
            
            # Calculate different periods
            volatility_metrics = calculate_volatility_metrics(close_prices)
            
            result['metrics']['volatility'] = {
                'current_30d': round(vol_current, 2) if vol_current else None,
                'volatility_30d': volatility_metrics.get('volatility_30d'),
                'volatility_90d': volatility_metrics.get('volatility_90d'),
                'volatility_annual': volatility_metrics.get('volatility_annual'),
                'volatility_percentile': volatility_metrics.get('volatility_percentile'),
                'risk_category': volatility_metrics.get('risk_category'),
                'description': 'Historical Volatility (Annualized)',
                'series': vol_series
            }
        
        # ===== Moving Averages =====
        if indicators:
            sma_50 = None
            sma_200 = None
            
            if 'sma_50' in indicators.get('indicators', {}):
                sma_50_series = indicators['indicators']['sma_50']
                for val in reversed(sma_50_series):
                    if val is not None and not (isinstance(val, float) and val != val):
                        sma_50 = val
                        break
            
            if 'sma_200' in indicators.get('indicators', {}):
                sma_200_series = indicators['indicators']['sma_200']
                for val in reversed(sma_200_series):
                    if val is not None and not (isinstance(val, float) and val != val):
                        sma_200 = val
                        break
            
            current_price = close_prices.iloc[-1] if len(close_prices) > 0 else None
            
            result['metrics']['moving_averages'] = {
                'sma_50': round(sma_50, 2) if sma_50 else None,
                'sma_200': round(sma_200, 2) if sma_200 else None,
                'current_price': round(current_price, 2) if current_price else None,
                'golden_cross': sma_50 > sma_200 if (sma_50 and sma_200) else None,
                'price_vs_sma50': _compare_price_to_sma(current_price, sma_50),
                'price_vs_sma200': _compare_price_to_sma(current_price, sma_200),
                'description': 'Simple Moving Averages'
            }
        
        # ===== Price Momentum =====
        momentum_metrics = _calculate_price_momentum(close_prices, dates)
        result['metrics']['momentum'] = momentum_metrics
        
        # ===== Volume Analysis =====
        if 'volume' in chart_data:
            volume_series = pd.Series(chart_data['volume'])
            volume_metrics = _calculate_volume_metrics(volume_series)
            result['metrics']['volume'] = volume_metrics
        
        # ===== Maximum Drawdown =====
        drawdown_metrics = calculate_maximum_drawdown(close_prices)
        result['metrics']['drawdown'] = drawdown_metrics
        
        return result
        
    except Exception as e:
        logger.error(f"Error calculating chart metrics for {ticker_symbol}: {str(e)}")
        return {'error': str(e)}
