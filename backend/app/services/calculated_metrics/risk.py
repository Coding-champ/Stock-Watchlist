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

def calculate_volatility_metrics(close_prices: pd.Series) -> Dict[str, Optional[float]]:
    """
    Berechnet Volatilitäts-Metriken für verschiedene Zeiträume
    
    Returns:
        Dict mit volatility_30d, volatility_90d, volatility_1y (annualisiert)
    """
    result = {
        'volatility_30d': None,
        'volatility_90d': None,
        'volatility_1y': None,
        'volatility_category': None  # 'very_low', 'low', 'moderate', 'high', 'very_high'
    }
    
    if close_prices is None or len(close_prices) < 30:
        return result
    
    try:
        # Returns berechnen
        returns = close_prices.pct_change().dropna()
        
        # 30-Tage Volatilität (annualisiert)
        if len(returns) >= 30:
            vol_30d = returns.tail(30).std() * np.sqrt(252) * 100
            result['volatility_30d'] = float(vol_30d)
        
        # 90-Tage Volatilität
        if len(returns) >= 90:
            vol_90d = returns.tail(90).std() * np.sqrt(252) * 100
            result['volatility_90d'] = float(vol_90d)
        
        # 1-Jahr Volatilität
        if len(returns) >= 252:
            vol_1y = returns.tail(252).std() * np.sqrt(252) * 100
            result['volatility_1y'] = float(vol_1y)
        
        # Kategorisierung basierend auf 30d Volatilität
        if result['volatility_30d']:
            vol = result['volatility_30d']
            if vol < 15:
                result['volatility_category'] = 'very_low'
            elif vol < 25:
                result['volatility_category'] = 'low'
            elif vol < 40:
                result['volatility_category'] = 'moderate'
            elif vol < 60:
                result['volatility_category'] = 'high'
            else:
                result['volatility_category'] = 'very_high'
        
    except Exception as e:
        logger.error(f"Error calculating volatility metrics: {e}")
    
    return result

def calculate_maximum_drawdown(close_prices: pd.Series) -> Dict[str, Optional[float]]:
    """
    Berechnet Maximum Drawdown
    
    Returns:
        Dict mit max_drawdown (in Prozent), max_drawdown_duration (in Tagen)
    """
    result = {
        'max_drawdown': None,
        'max_drawdown_duration': None,
        'current_drawdown': None
    }
    
    if close_prices is None or len(close_prices) < 2:
        return result
    
    try:
        # Kumulatives Maximum
        cummax = close_prices.cummax()
        
        # Drawdown berechnen
        drawdown = (close_prices - cummax) / cummax * 100
        
        # Maximum Drawdown
        result['max_drawdown'] = float(drawdown.min())
        
        # Aktueller Drawdown
        result['current_drawdown'] = float(drawdown.iloc[-1])
        
        # Duration (vereinfachte Berechnung)
        if result['max_drawdown'] < 0:
            max_dd_idx = drawdown.idxmin()
            # Finde vorheriges High
            pre_dd_high = cummax.loc[:max_dd_idx].idxmax()
            result['max_drawdown_duration'] = (max_dd_idx - pre_dd_high).days if hasattr(max_dd_idx, 'days') else None
        
    except Exception as e:
        logger.error(f"Error calculating maximum drawdown: {e}")
    
    return result

def calculate_beta_adjusted_metrics(close_prices: pd.Series,
                                   beta: Optional[float],
                                   risk_free_rate: float = 0.03,
                                   market_return: float = 0.10) -> Dict[str, Optional[float]]:
    """
    Berechnet Beta-adjustierte Risiko-Metriken
    
    Args:
        close_prices: Historische Schlusskurse
        beta: Beta-Wert der Aktie
        risk_free_rate: Risikofreier Zins (Standard: 3% = 0.03)
        market_return: Erwartete Marktrendite (Standard: 10% = 0.10)
        
    Returns:
        Dict mit Sharpe Ratio, Alpha, Treynor Ratio, Sortino Ratio, etc.
    """
    result = {
        'sharpe_ratio': None,
        'alpha': None,
        'treynor_ratio': None,
        'sortino_ratio': None,
        'beta_adjusted_return': None,
        'information_ratio': None,
        'downside_deviation': None,
        'total_return': None,
        'annualized_return': None,
        'risk_rating': None  # 'low', 'moderate', 'high', 'very_high'
    }
    
    if close_prices is None or len(close_prices) < 30:
        return result
    
    try:
        # Berechne Returns
        returns = close_prices.pct_change().dropna()
        
        if returns.empty:
            return result
        
        # Total Return und Annualized Return
        total_return = (close_prices.iloc[-1] / close_prices.iloc[0] - 1)
        days = len(close_prices)
        years = days / 252  # Trading days
        annualized_return = (1 + total_return) ** (1 / years) - 1 if years > 0 else 0
        
        result['total_return'] = float(total_return * 100)  # In Prozent
        result['annualized_return'] = float(annualized_return * 100)  # In Prozent
        
        # Volatilität (annualisiert)
        volatility = returns.std() * np.sqrt(252)
        
        # 1. SHARPE RATIO
        # Misst Überrendite pro Einheit Gesamtrisiko
        excess_return = annualized_return - risk_free_rate
        if volatility > 0:
            result['sharpe_ratio'] = float(excess_return / volatility)
        
        # 2. ALPHA (Jensen's Alpha)
        # Überrendite gegenüber CAPM-Erwartung
        if beta is not None:
            expected_return = risk_free_rate + beta * (market_return - risk_free_rate)
            result['alpha'] = float((annualized_return - expected_return) * 100)  # In Prozent
        
        # 3. TREYNOR RATIO
        # Überrendite pro Einheit systematisches Risiko (Beta)
        if beta is not None and beta > 0:
            result['treynor_ratio'] = float(excess_return / beta)
        
        # 4. DOWNSIDE DEVIATION
        # Nur negative Returns berücksichtigen
        negative_returns = returns[returns < 0]
        if len(negative_returns) > 0:
            downside_deviation = negative_returns.std() * np.sqrt(252)
            result['downside_deviation'] = float(downside_deviation * 100)  # In Prozent
            
            # 5. SORTINO RATIO
            # Wie Sharpe, aber nur Downside-Risiko
            if downside_deviation > 0:
                result['sortino_ratio'] = float(excess_return / downside_deviation)
        
        # 6. BETA-ADJUSTED RETURN
        # Normalisierte Rendite auf Beta = 1.0
        if beta is not None and beta > 0:
            result['beta_adjusted_return'] = float((annualized_return / beta) * 100)  # In Prozent
        
        # 7. INFORMATION RATIO
        # Konsistenz der Outperformance vs. Markt
        # Vereinfacht: Excess Return / Tracking Error
        excess_returns = returns - (market_return / 252)  # Daily market return
        tracking_error = excess_returns.std() * np.sqrt(252)
        if tracking_error > 0:
            result['information_ratio'] = float((annualized_return - market_return) / tracking_error)
        
        # 8. RISK RATING
        # Kombinierte Risikobewertung
        if result['sharpe_ratio'] is not None:
            sharpe = result['sharpe_ratio']
            if sharpe > 1.5:
                result['risk_rating'] = 'low'  # Sehr gutes Risk-Return-Verhältnis
            elif sharpe > 1.0:
                result['risk_rating'] = 'moderate'
            elif sharpe > 0.5:
                result['risk_rating'] = 'high'
            else:
                result['risk_rating'] = 'very_high'
        
    except Exception as e:
        logger.error(f"Error calculating beta-adjusted metrics: {e}")
    
    return result
