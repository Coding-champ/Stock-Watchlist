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

from .technical import *
from .valuation import *
from .risk import *
from .scores import *
from .chart_display import *

def calculate_all_metrics(stock_data: Dict[str, Any], 
                         historical_prices: Optional[pd.DataFrame] = None,
                         display_period: Optional[str] = None) -> Dict[str, Any]:
    """
    Berechnet alle verfügbaren Metriken
    
    Args:
        stock_data: Dict mit allen verfügbaren Stock-Daten
        historical_prices: DataFrame mit historischen Preisdaten (optional)
        
    Returns:
        Dict mit allen berechneten Metriken, organisiert nach Phasen
    """
    result = {
        'basic_indicators': {},
        'valuation_scores': {},
        'advanced_analysis': {},
        'calculation_timestamp': datetime.now().isoformat()
    }
    
    # ========== BASIC INDICATORS ==========
    
    # 52-Wochen Distanz - merge the dict into basic_indicators
    week_52_metrics = calculate_52week_distance(
        stock_data.get('current_price'),
        stock_data.get('fifty_two_week_high'),
        stock_data.get('fifty_two_week_low')
    )
    result['basic_indicators']['week_52_metrics'] = week_52_metrics
    result['basic_indicators'].update(week_52_metrics)
    
    # SMA Crossover - merge the dict into basic_indicators
    sma_metrics = calculate_sma_crossover(
        stock_data.get('current_price'),
        stock_data.get('fifty_day_average'),
        stock_data.get('two_hundred_day_average')
    )
    result['basic_indicators']['sma_metrics'] = sma_metrics
    result['basic_indicators'].update(sma_metrics)
    # SMA 50 und SMA 200 explizit setzen
    result['basic_indicators']['sma_50'] = stock_data.get('fifty_day_average')
    result['basic_indicators']['sma_200'] = stock_data.get('two_hundred_day_average')
    
    # Relative Volume - merge the dict into basic_indicators
    volume_metrics = calculate_relative_volume(
        stock_data.get('volume'),
        stock_data.get('average_volume')
    )
    result['basic_indicators']['volume_metrics'] = volume_metrics
    result['basic_indicators'].update(volume_metrics)
    
    # Free Cashflow Yield
    result['basic_indicators']['fcf_yield'] = calculate_free_cashflow_yield(
        stock_data.get('free_cashflow'),
        stock_data.get('market_cap')
    )
    
    # SMA Crossover Detection (Golden Cross / Death Cross)
    if historical_prices is not None and not historical_prices.empty:
        crossover_data = detect_sma_crossovers(
            historical_prices,
            sma_short=50,
            sma_long=200,
            lookback_days=365
        )
        result['basic_indicators']['sma_crossovers'] = crossover_data
        
        # Fibonacci Levels (dynamisch abhängig vom Zeitraum)
        close_prices = historical_prices['Close'].tolist() if 'Close' in historical_prices.columns else None
        if close_prices:
            # Zeitraum basierend auf Datenumfang bestimmen
            period_days = len(close_prices) if len(close_prices) < 365 else None
            fibonacci_data = calculate_fibonacci_levels(close_prices, period_days)
            result['basic_indicators']['fibonacci_levels'] = fibonacci_data
            
            # Support & Resistance Levels
            support_resistance_data = find_support_resistance(
                close_prices,
                window=5,
                tolerance=0.02,
                max_levels=3
            )
            result['basic_indicators']['support_resistance'] = support_resistance_data

    # ========== VALUATION SCORES ==========

    # PEG Ratio
    result['valuation_scores']['peg_ratio'] = calculate_peg_ratio(
        stock_data.get('pe_ratio'),
        stock_data.get('earnings_growth')
    )
    
    # Value Score - merge the dict into valuation_scores
    value_metrics = calculate_value_score(
        stock_data.get('pe_ratio'),
        stock_data.get('price_to_book'),
        stock_data.get('price_to_sales')
    )
    result['valuation_scores']['value_metrics'] = value_metrics
    result['valuation_scores'].update(value_metrics)
    
    # Quality Score - merge the dict into valuation_scores
    quality_metrics = calculate_quality_score(
        stock_data.get('return_on_equity'),
        stock_data.get('return_on_assets'),
        stock_data.get('profit_margins'),
        stock_data.get('operating_margins'),
        stock_data.get('debt_to_equity')
    )
    result['valuation_scores']['quality_metrics'] = quality_metrics
    result['valuation_scores'].update(quality_metrics)
    
    # Dividend Safety Score - merge the dict into valuation_scores
    dividend_metrics = calculate_dividend_safety_score(
        stock_data.get('dividend_yield'),
        stock_data.get('payout_ratio'),
        stock_data.get('free_cashflow'),
        stock_data.get('dividend_rate'),
        stock_data.get('five_year_avg_dividend_yield')
    )
    result['valuation_scores']['dividend_metrics'] = dividend_metrics
    result['valuation_scores'].update(dividend_metrics)

    # ========== ADVANCED ANALYSIS ==========

    if historical_prices is not None and not historical_prices.empty:
        # MACD - merge the dict into advanced_analysis
        if 'Close' in historical_prices.columns:
            macd_metrics = calculate_macd(historical_prices['Close'])
            result['advanced_analysis']['macd'] = macd_metrics
            result['advanced_analysis'].update(macd_metrics)
            # MACD und Signal explizit setzen
            result['advanced_analysis']['macd_value'] = macd_metrics.get('macd_line')
            result['advanced_analysis']['macd_signal'] = macd_metrics.get('signal_line')
        # RSI explizit setzen
        if 'Close' in historical_prices.columns:
            rsi_series = calculate_rsi_series(historical_prices['Close'], 14)
            result['advanced_analysis']['rsi'] = rsi_series.iloc[-1] if rsi_series is not None and not rsi_series.empty else None
        # Stochastic Oscillator - merge the dict into advanced_analysis
        if all(col in historical_prices.columns for col in ['High', 'Low', 'Close']):
            stochastic_metrics = calculate_stochastic_oscillator(
                historical_prices['High'],
                historical_prices['Low'],
                historical_prices['Close']
            )
            result['advanced_analysis']['stochastic'] = stochastic_metrics
            result['advanced_analysis'].update(stochastic_metrics)
            # Backwards-compatible aliases used by frontend (CalculatedMetricsTab expects stochastic_k)
            try:
                if stochastic_metrics.get('k_percent') is not None:
                    result['advanced_analysis']['stochastic_k'] = stochastic_metrics.get('k_percent')
                if stochastic_metrics.get('d_percent') is not None:
                    result['advanced_analysis']['stochastic_d'] = stochastic_metrics.get('d_percent')
            except Exception:
                # non-fatal: keep original keys
                pass
        # ATR (Average True Range) - merge the dict into advanced_analysis
        if all(col in historical_prices.columns for col in ['High', 'Low', 'Close']):
            atr_metrics = calculate_atr(
                historical_prices['High'],
                historical_prices['Low'],
                historical_prices['Close'],
                period=14
            )
            result['advanced_analysis'].update(atr_metrics)
        # Volatility & Drawdown Metrics - computed on requested display period (if provided)
        if 'Close' in historical_prices.columns:
            close_series = historical_prices['Close']
            close_for_period = close_series
            try:
                if display_period and isinstance(close_series.index, pd.DatetimeIndex):
                    period = (display_period or '').lower()
                    cutoff = None
                    now_ts = pd.Timestamp.utcnow()
                    # Map common periods to pandas DateOffset
                    if period in ['1mo', '1m']:
                        cutoff = now_ts - pd.DateOffset(months=1)
                    elif period in ['3mo', '3m']:
                        cutoff = now_ts - pd.DateOffset(months=3)
                    elif period in ['6mo', '6m']:
                        cutoff = now_ts - pd.DateOffset(months=6)
                    elif period in ['1y']:
                        cutoff = now_ts - pd.DateOffset(years=1)
                    elif period in ['2y']:
                        cutoff = now_ts - pd.DateOffset(years=2)
                    elif period in ['3y']:
                        cutoff = now_ts - pd.DateOffset(years=3)
                    elif period in ['5y']:
                        cutoff = now_ts - pd.DateOffset(years=5)
                    elif period in ['10y']:
                        cutoff = now_ts - pd.DateOffset(years=10)
                    elif period in ['ytd']:
                        year_start = pd.Timestamp(year=now_ts.year, month=1, day=1)
                        cutoff = year_start
                    # 'max' or unknown -> no cutoff
                    if cutoff is not None:
                        # Normalize timezone awareness
                        cutoff = cutoff.tz_localize(None) if cutoff.tzinfo else cutoff
                        idx_is_tz = getattr(close_series.index, 'tz', None) is not None
                        if idx_is_tz:
                            # If index is tz-aware, make cutoff UTC
                            cutoff = cutoff.tz_localize('UTC') if cutoff.tzinfo is None else cutoff
                        close_for_period = close_series[close_series.index >= cutoff]
                        # Ensure we still have data; fallback to full if empty
                        if close_for_period is None or len(close_for_period) < 2:
                            close_for_period = close_series
            except Exception:
                close_for_period = close_series

            volatility_metrics = calculate_volatility_metrics(close_for_period)
            result['advanced_analysis']['volatility'] = volatility_metrics
            result['advanced_analysis'].update(volatility_metrics)
            drawdown_metrics = calculate_maximum_drawdown(close_for_period)
            result['advanced_analysis'].update(drawdown_metrics)
            # Beta-Adjusted Metrics - merge the dict into advanced_analysis
            beta_adjusted = calculate_beta_adjusted_metrics(
                historical_prices['Close'],
                stock_data.get('beta'),
                risk_free_rate=0.03,  # 3% risikofreier Zins (anpassbar)
                market_return=0.10    # 10% erwartete Marktrendite (anpassbar)
            )
            result['advanced_analysis']['beta_adjusted_metrics'] = beta_adjusted
            result['advanced_analysis'].update(beta_adjusted)
            # Beta explizit setzen
            result['advanced_analysis']['beta'] = stock_data.get('beta')
            # Risk-Adjusted Performance Score - merge the dict into advanced_analysis
            risk_adjusted_perf = calculate_risk_adjusted_performance_score(
                beta_adjusted.get('sharpe_ratio'),
                beta_adjusted.get('alpha'),
                beta_adjusted.get('sortino_ratio'),
                beta_adjusted.get('information_ratio')
            )
            result['advanced_analysis']['risk_adjusted_performance'] = risk_adjusted_perf
            result['advanced_analysis'].update(risk_adjusted_perf)
    
    # Analyst Metrics - merge the dict into advanced_analysis
    analyst_metrics = calculate_analyst_metrics(
        stock_data.get('price_targets'),
        stock_data.get('current_price'),
        stock_data.get('recommendations')
    )
    result['advanced_analysis'].update(analyst_metrics)
    
    return result
