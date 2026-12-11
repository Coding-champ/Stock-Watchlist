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

def calculate_52week_distance(current_price: Optional[float], 
                              fifty_two_week_high: Optional[float],
                              fifty_two_week_low: Optional[float]) -> Dict[str, Optional[float]]:
    """
    Berechnet den Abstand vom 52-Wochen-Hoch und -Tief
    
    Returns:
        Dict mit distance_from_52w_high, distance_from_52w_low, position_in_52w_range
    """
    result = {
        'distance_from_52w_high': None,
        'distance_from_52w_low': None,
        'position_in_52w_range': None  # 0-100%, wo 100% = am Hoch
    }
    
    if not current_price:
        return result
    
    if fifty_two_week_high:
        result['distance_from_52w_high'] = ((current_price - fifty_two_week_high) / fifty_two_week_high) * 100
    
    if fifty_two_week_low:
        result['distance_from_52w_low'] = ((current_price - fifty_two_week_low) / fifty_two_week_low) * 100
    
    if fifty_two_week_high and fifty_two_week_low and fifty_two_week_high != fifty_two_week_low:
        result['position_in_52w_range'] = ((current_price - fifty_two_week_low) / 
                                           (fifty_two_week_high - fifty_two_week_low)) * 100
    
    return result

def calculate_sma_crossover(current_price: Optional[float],
                           fifty_day_average: Optional[float],
                           two_hundred_day_average: Optional[float]) -> Dict[str, Any]:
    """
    Berechnet SMA50/200-Crossover Status und Abstände
    
    Returns:
        Dict mit sma50_distance, sma200_distance, golden_cross, death_cross, trend
    """
    result = {
        'distance_from_sma50': None,
        'distance_from_sma200': None,
        'golden_cross': None,  # SMA50 > SMA200 (bullish)
        'death_cross': None,   # SMA50 < SMA200 (bearish)
        'trend': None,         # 'bullish', 'bearish', 'neutral'
        'price_above_sma50': None,
        'price_above_sma200': None
    }
    
    # Use central SMA calculation from technical_indicators_service (which uses indicators_core.py)
    # If you have a price series, use calculate_sma from technical_indicators_service
    # For compatibility, keep the logic but document the preferred usage
    if current_price and fifty_day_average:
        result['distance_from_sma50'] = ((current_price - fifty_day_average) / fifty_day_average) * 100
        result['price_above_sma50'] = current_price > fifty_day_average
    if current_price and two_hundred_day_average:
        result['distance_from_sma200'] = ((current_price - two_hundred_day_average) / two_hundred_day_average) * 100
        result['price_above_sma200'] = current_price > two_hundred_day_average
    if fifty_day_average and two_hundred_day_average:
        result['golden_cross'] = fifty_day_average > two_hundred_day_average
        result['death_cross'] = fifty_day_average < two_hundred_day_average
        if result['golden_cross']:
            result['trend'] = 'bullish'
        elif result['death_cross']:
            result['trend'] = 'bearish'
        else:
            result['trend'] = 'neutral'
    # TODO: For future refactoring, replace manual SMA calculation with:
    # from backend.app.services.technical_indicators_service import calculate_sma
    # sma50 = calculate_sma(price_series, window=50)
    # sma200 = calculate_sma(price_series, window=200)
    return result

def calculate_relative_volume(volume: Optional[int],
                              average_volume: Optional[int]) -> Dict[str, Optional[float]]:
    """
    Berechnet relatives Volumen
    
    Returns:
        Dict mit relative_volume, volume_ratio_category
    """
    result = {
        'relative_volume': None,
        'volume_ratio': None,
        'volume_category': None  # 'very_low', 'low', 'normal', 'high', 'very_high'
    }
    
    if volume and average_volume and average_volume > 0:
        ratio = volume / average_volume
        result['relative_volume'] = ratio
        result['volume_ratio'] = ratio
        
        # Kategorisierung
        if ratio < 0.5:
            result['volume_category'] = 'very_low'
        elif ratio < 0.8:
            result['volume_category'] = 'low'
        elif ratio < 1.2:
            result['volume_category'] = 'normal'
        elif ratio < 2.0:
            result['volume_category'] = 'high'
        else:
            result['volume_category'] = 'very_high'
    
    return result

def calculate_free_cashflow_yield(free_cashflow: Optional[float],
                                  market_cap: Optional[float]) -> Optional[float]:
    """
    Berechnet Free Cashflow Yield
    
    Returns:
        FCF Yield in Prozent
    """
    if free_cashflow and market_cap and market_cap > 0:
        return (free_cashflow / market_cap) * 100
    return None

def detect_sma_crossovers(historical_prices: pd.DataFrame, 
                          sma_short: int = 50, 
                          sma_long: int = 200,
                          lookback_days: int = 365) -> Dict[str, Any]:
    """
    Detektiert Golden Cross und Death Cross Events in historischen Daten
    
    Golden Cross: SMA50 kreuzt SMA200 von unten nach oben (bullish)
    Death Cross: SMA50 kreuzt SMA200 von oben nach unten (bearish)
    
    Args:
        historical_prices: DataFrame mit 'Close' Spalte
        sma_short: Periode für kurzen SMA (default: 50)
        sma_long: Periode für langen SMA (default: 200)
        lookback_days: Wie weit zurückschauen (default: 365 Tage)
    
    Returns:
        Dict mit:
        - last_crossover_type: 'golden_cross', 'death_cross', oder None
        - last_crossover_date: ISO-Format Datum oder None
        - days_since_crossover: Anzahl Tage seit letztem Crossover
        - price_at_crossover: Preis beim Crossover
        - current_price: Aktueller Preis
        - price_change_since_crossover: Prozentuale Änderung seit Crossover
        - all_crossovers: Liste aller Crossovers im Zeitraum
    """
    result = {
        'last_crossover_type': None,
        'last_crossover_date': None,
        'days_since_crossover': None,
        'price_at_crossover': None,
        'current_price': None,
        'price_change_since_crossover': None,
        'all_crossovers': []
    }
    
    if historical_prices is None or historical_prices.empty:
        return result
    
    # Check for 'Close' column (case-insensitive)
    close_col = None
    for col in historical_prices.columns:
        if col.lower() == 'close':
            close_col = col
            break
    
    if close_col is None:
        logging.warning(f"[detect_sma_crossovers] No 'Close' column found. Available columns: {list(historical_prices.columns)}")
        return result
    
    try:
        # Kopie erstellen um Original nicht zu verändern
        df = historical_prices.copy()
        
        # Ensure we use the correct column name
        if close_col != 'Close':
            df['Close'] = df[close_col]
        
        # SMAs berechnen using centralized calculation from indicators_core
        df[f'SMA{sma_short}'] = calculate_sma(df['Close'], sma_short)
        df[f'SMA{sma_long}'] = calculate_sma(df['Close'], sma_long)
        
        # NaN-Werte entfernen (erste 200 Tage haben keine vollständigen SMAs)
        df = df.dropna(subset=[f'SMA{sma_short}', f'SMA{sma_long}'])
        
        if len(df) < 2:
            return result
        
        # Nur die letzten lookback_days betrachten
        if len(df) > lookback_days:
            df = df.tail(lookback_days)
        
        # Crossover-Detection: Vergleiche vorherigen Tag mit aktuellem Tag
        df['SMA_diff'] = df[f'SMA{sma_short}'] - df[f'SMA{sma_long}']
        df['SMA_diff_prev'] = df['SMA_diff'].shift(1)
        
        # Golden Cross: SMA_diff wechselt von negativ zu positiv
        df['golden_cross'] = (df['SMA_diff_prev'] < 0) & (df['SMA_diff'] > 0)
        
        # Death Cross: SMA_diff wechselt von positiv zu negativ
        df['death_cross'] = (df['SMA_diff_prev'] > 0) & (df['SMA_diff'] < 0)
        
        # Alle Crossovers sammeln
        crossovers = []
        
        for idx, row in df.iterrows():
            if row['golden_cross']:
                crossovers.append({
                    'type': 'golden_cross',
                    'date': idx.strftime('%Y-%m-%d') if hasattr(idx, 'strftime') else str(idx),
                    'price': float(row['Close']),
                    'sma_short': float(row[f'SMA{sma_short}']),
                    'sma_long': float(row[f'SMA{sma_long}'])
                })
            elif row['death_cross']:
                crossovers.append({
                    'type': 'death_cross',
                    'date': idx.strftime('%Y-%m-%d') if hasattr(idx, 'strftime') else str(idx),
                    'price': float(row['Close']),
                    'sma_short': float(row[f'SMA{sma_short}']),
                    'sma_long': float(row[f'SMA{sma_long}'])
                })
        
        result['all_crossovers'] = crossovers
        
        # Letzter Crossover (falls vorhanden)
        if crossovers:
            last_crossover = crossovers[-1]
            result['last_crossover_type'] = last_crossover['type']
            result['last_crossover_date'] = last_crossover['date']
            result['price_at_crossover'] = last_crossover['price']
            
            # Aktueller Preis
            current_price = float(df['Close'].iloc[-1])
            result['current_price'] = current_price
            
            # Tage seit Crossover
            try:
                crossover_date = pd.to_datetime(last_crossover['date'])
                last_date = df.index[-1]
                # Handle timezone-aware/naive datetime comparison
                if hasattr(last_date, 'tz') and last_date.tz is not None:
                    # last_date is tz-aware, make crossover_date tz-aware too
                    if crossover_date.tz is None:
                        crossover_date = crossover_date.tz_localize('UTC').tz_convert(last_date.tz)
                elif crossover_date.tz is not None:
                    # crossover_date is tz-aware, convert to tz-naive
                    crossover_date = crossover_date.tz_localize(None)
                days_diff = (last_date - crossover_date).days
                result['days_since_crossover'] = days_diff
            except Exception as e:
                logger.warning(f"Fehler bei Berechnung days_since_crossover: {e}")
            
            # Performance seit Crossover
            if result['price_at_crossover'] and result['price_at_crossover'] > 0:
                price_change = ((current_price - result['price_at_crossover']) / result['price_at_crossover']) * 100
                result['price_change_since_crossover'] = price_change
        
        logger.info(f"SMA Crossover Detection: Gefunden {len(crossovers)} Crossovers, letzter: {result['last_crossover_type']}")
        
    except Exception as e:
        logger.error(f"Fehler bei SMA Crossover Detection: {str(e)}")
    
    return result

def calculate_fibonacci_levels(historical_prices: List[float], 
                               period_days: Optional[int] = None) -> Optional[Dict]:
    """
    Berechnet Fibonacci Retracement und Extension Levels
    
    Args:
        historical_prices: Liste historischer Preise
        period_days: Anzahl der Tage für Swing High/Low (None = alle verfügbaren)
    
    Returns:
        Dict mit Fibonacci Levels oder None
    """
    if not historical_prices or len(historical_prices) < 10:
        return None
    
    try:
        # Zeitraum bestimmen
        if period_days and len(historical_prices) > period_days:
            data = historical_prices[-period_days:]
        else:
            data = historical_prices
        
        # Swing High und Low finden
        swing_high = max(data)
        swing_low = min(data)
        range_value = swing_high - swing_low
        
        if range_value == 0:
            return None
        
        # Fibonacci Retracement Levels (von Hoch nach Tief)
        retracement_levels = {
            "0.0": swing_low,
            "23.6": swing_high - (range_value * 0.236),
            "38.2": swing_high - (range_value * 0.382),
            "50.0": swing_high - (range_value * 0.5),
            "61.8": swing_high - (range_value * 0.618),
            "78.6": swing_high - (range_value * 0.786),
            "100.0": swing_high
        }
        
        # Fibonacci Extension Levels (für Ziele nach oben)
        extension_levels = {
            "0.0": swing_low,
            "100.0": swing_high,
            "127.2": swing_low + (range_value * 1.272),
            "161.8": swing_low + (range_value * 1.618),
            "200.0": swing_low + (range_value * 2.0),
            "261.8": swing_low + (range_value * 2.618)
        }
        
        return {
            "swing_high": swing_high,
            "swing_low": swing_low,
            "range": range_value,
            "retracement": retracement_levels,
            "extension": extension_levels
        }
        
    except Exception as e:
        logger.error(f"Fehler bei Fibonacci Berechnung: {str(e)}")
        return None

def find_support_resistance(historical_prices: List[float], 
                            window: int = 5, 
                            tolerance: float = 0.02,
                            max_levels: int = 3) -> Optional[Dict]:
    """
    Findet Support und Resistance Levels basierend auf lokalen Hochs/Tiefs
    
    Args:
        historical_prices: Liste historischer Preise
        window: Fenster für lokale Hoch/Tief Erkennung (Standard: 5)
        tolerance: Prozent-Toleranz für Clustering (Standard: 0.02 = 2%)
        max_levels: Max. Anzahl der stärksten Levels (Standard: 3)
    
    Returns:
        Dict mit Support/Resistance Levels oder None
    """
    if not historical_prices or len(historical_prices) < (window * 2 + 1):
        return None
    
    try:
        levels = []
        current_price = historical_prices[-1]
        
        # Finde lokale Hochs und Tiefs
        for i in range(window, len(historical_prices) - window):
            price = historical_prices[i]
            
            # Lokales Hoch (Resistance)?
            is_local_high = all(price >= historical_prices[i-j] for j in range(1, window+1)) and \
                           all(price >= historical_prices[i+j] for j in range(1, window+1))
            
            # Lokales Tief (Support)?
            is_local_low = all(price <= historical_prices[i-j] for j in range(1, window+1)) and \
                          all(price <= historical_prices[i+j] for j in range(1, window+1))
            
            if is_local_high:
                levels.append({"price": price, "type": "resistance", "index": i})
            elif is_local_low:
                levels.append({"price": price, "type": "support", "index": i})
        
        if not levels:
            return None
        
        # Clustering: Ähnliche Levels zusammenfassen
        clustered_levels = []
        levels_sorted = sorted(levels, key=lambda x: x['price'])
        
        i = 0
        while i < len(levels_sorted):
            cluster = [levels_sorted[i]]
            j = i + 1
            
            # Sammle alle Levels innerhalb der Toleranz
            while j < len(levels_sorted):
                if abs(levels_sorted[j]['price'] - cluster[0]['price']) / cluster[0]['price'] <= tolerance:
                    cluster.append(levels_sorted[j])
                    j += 1
                else:
                    break
            
            # Berechne Durchschnitt und Stärke des Clusters
            avg_price = sum(l['price'] for l in cluster) / len(cluster)
            strength = len(cluster)  # Wie oft wurde dieses Level getestet
            level_type = max(set(l['type'] for l in cluster), key=lambda x: sum(1 for l in cluster if l['type'] == x))
            
            # Berechne Relevanz (Nähe zum aktuellen Preis)
            distance_percent = abs(avg_price - current_price) / current_price
            relevance_score = 1.0 / (1.0 + distance_percent * 10)  # Je näher, desto relevanter
            
            # Gesamtscore: 60% Stärke, 40% Relevanz
            total_score = (strength * 0.6) + (relevance_score * strength * 0.4)
            
            clustered_levels.append({
                "price": avg_price,
                "type": level_type,
                "strength": strength,
                "relevance": relevance_score,
                "score": total_score
            })
            
            i = j
        
        # Sortiere nach Score und nimm die Top N
        clustered_levels.sort(key=lambda x: x['score'], reverse=True)
        top_levels = clustered_levels[:max_levels]
        
        # Trenne in Support und Resistance
        support_levels = [l for l in top_levels if l['type'] == 'support']
        resistance_levels = [l for l in top_levels if l['type'] == 'resistance']
        
        return {
            "support": support_levels,
            "resistance": resistance_levels,
            "current_price": current_price
        }
        
    except Exception as e:
        logger.error(f"Fehler bei Support/Resistance Berechnung: {str(e)}")
        return None

def calculate_stochastic_oscillator(high_prices: pd.Series,
                                   low_prices: pd.Series,
                                   close_prices: pd.Series,
                                   period: int = 14,
                                   smooth_k: int = 3,
                                   smooth_d: int = 3) -> Dict[str, Optional[float]]:
    """
    Berechnet Stochastic Oscillator
    
    Returns:
        Dict mit k_percent, d_percent, signal, overbought, oversold
    """
    result = {
        'k_percent': None,
        'd_percent': None,
        'signal': None,  # 'overbought', 'oversold', 'neutral'
        'is_overbought': False,
        'is_oversold': False
    }
    
    if (high_prices is None or low_prices is None or close_prices is None or 
        len(close_prices) < period):
        return result
    
    try:
        # Use centralized stochastic calculation
        stoch_df = calculate_stochastic(
            high=high_prices,
            low=low_prices,
            close=close_prices,
            period=period,
            smooth_k=smooth_k,
            smooth_d=smooth_d
        )
        
        # Aktuelle Werte
        result['k_percent'] = float(stoch_df['k_percent'].iloc[-1])
        result['d_percent'] = float(stoch_df['d_percent'].iloc[-1])
        
        # Signale
        if result['k_percent'] >= 80:
            result['signal'] = 'overbought'
            result['is_overbought'] = True
        elif result['k_percent'] <= 20:
            result['signal'] = 'oversold'
            result['is_oversold'] = True
        else:
            result['signal'] = 'neutral'
        
    except Exception as e:
        logger.error(f"Error calculating Stochastic Oscillator: {e}")
    
    return result

def calculate_atr(high_prices: pd.Series,
                  low_prices: pd.Series,
                  close_prices: pd.Series,
                  period: int = 14) -> Dict[str, Any]:
    """
    Berechnet Average True Range (ATR) für Volatilitätsmessung und Stop-Loss-Platzierung
    
    Args:
        high_prices: High prices
        low_prices: Low prices
        close_prices: Close prices
        period: ATR period (default: 14)
        
    Returns:
        Dict mit:
        - atr_current: Aktueller ATR-Wert
        - atr_percentage: ATR als % vom aktuellen Preis
        - stop_loss_conservative: Aktueller Preis - 1.5x ATR
        - stop_loss_standard: Aktueller Preis - 2x ATR
        - stop_loss_aggressive: Aktueller Preis - 3x ATR
        - take_profit_conservative: Aktueller Preis + 2x ATR
        - take_profit_standard: Aktueller Preis + 3x ATR
        - take_profit_aggressive: Aktueller Preis + 4x ATR
        - volatility_rating: 'low', 'moderate', 'high', 'very_high'
    """
    result = {
        'atr_current': None,
        'atr_percentage': None,
        'stop_loss_conservative': None,
        'stop_loss_standard': None,
        'stop_loss_aggressive': None,
        'take_profit_conservative': None,
        'take_profit_standard': None,
        'take_profit_aggressive': None,
        'volatility_rating': None,
        'risk_reward_ratio': None  # Standard 2x ATR Stop vs 3x ATR Target = 1:1.5
    }
    
    if (high_prices is None or low_prices is None or close_prices is None or 
        len(close_prices) < period + 1):
        return result
    
    try:
        # True Range berechnen
        # TR = max(high - low, abs(high - prev_close), abs(low - prev_close))
        high_low = high_prices - low_prices
        high_close = abs(high_prices - close_prices.shift())
        low_close = abs(low_prices - close_prices.shift())
        
        # Maximum der drei Werte
        true_range = pd.concat([high_low, high_close, low_close], axis=1).max(axis=1)
        
        # ATR = Exponential Moving Average von True Range
        atr = true_range.ewm(span=period, adjust=False).mean()
        
        # Aktuelle Werte
        current_price = close_prices.iloc[-1]
        current_atr = atr.iloc[-1]
        
        result['atr_current'] = float(current_atr)
        result['atr_percentage'] = float((current_atr / current_price) * 100)
        
        # Stop-Loss Levels (unter dem aktuellen Preis für Long-Positionen)
        result['stop_loss_conservative'] = float(current_price - (1.5 * current_atr))
        result['stop_loss_standard'] = float(current_price - (2.0 * current_atr))
        result['stop_loss_aggressive'] = float(current_price - (3.0 * current_atr))
        
        # Take-Profit Levels (über dem aktuellen Preis)
        result['take_profit_conservative'] = float(current_price + (2.0 * current_atr))
        result['take_profit_standard'] = float(current_price + (3.0 * current_atr))
        result['take_profit_aggressive'] = float(current_price + (4.0 * current_atr))
        
        # Risk/Reward Ratio (Standard: 2x ATR Stop vs 3x ATR Target)
        stop_distance = 2.0 * current_atr
        target_distance = 3.0 * current_atr
        result['risk_reward_ratio'] = float(target_distance / stop_distance)
        
        # Volatility Rating basierend auf ATR als Prozentsatz
        atr_pct = result['atr_percentage']
        if atr_pct < 2:
            result['volatility_rating'] = 'low'
        elif atr_pct < 4:
            result['volatility_rating'] = 'moderate'
        elif atr_pct < 6:
            result['volatility_rating'] = 'high'
        else:
            result['volatility_rating'] = 'very_high'
        
    except Exception as e:
        logger.error(f"Error calculating ATR: {e}")
    
    return result

def _compare_price_to_sma(price: Optional[float], sma: Optional[float]) -> Dict[str, Any]:
    """Compare current price to SMA"""
    if not price or not sma:
        return {'above': None, 'distance_pct': None}
    
    distance_pct = ((price - sma) / sma) * 100
    return {
        'above': price > sma,
        'distance_pct': round(distance_pct, 2)
    }

def _calculate_price_momentum(prices: pd.Series, dates: list) -> Dict[str, Any]:
    """Calculate price momentum over different periods"""
    if len(prices) < 2:
        return {'error': 'Insufficient data'}
    
    current_price = prices.iloc[-1]
    result = {
        'current_price': round(current_price, 2),
        'momentum': {}
    }
    
    # Define periods in trading days
    periods = {
        '1M': 21,   # ~1 month
        '3M': 63,   # ~3 months
        '6M': 126,  # ~6 months
        '12M': 252  # ~12 months
    }
    
    for period_name, days in periods.items():
        if len(prices) > days:
            past_price = prices.iloc[-days]
            change_pct = ((current_price - past_price) / past_price) * 100
            result['momentum'][period_name] = {
                'change_pct': round(change_pct, 2),
                'past_price': round(past_price, 2),
                'signal': 'bullish' if change_pct > 0 else 'bearish'
            }
    
    return result

def _calculate_volume_metrics(volume: pd.Series) -> Dict[str, Any]:
    """Calculate volume-related metrics"""
    if len(volume) < 2:
        return {'error': 'Insufficient data'}
    
    current_volume = volume.iloc[-1]
    avg_volume = volume.mean()
    avg_volume_20d = volume.tail(20).mean() if len(volume) >= 20 else avg_volume
    
    return {
        'current_volume': int(current_volume),
        'average_volume': int(avg_volume),
        'average_volume_20d': int(avg_volume_20d),
        'relative_volume': round(current_volume / avg_volume, 2) if avg_volume > 0 else None,
        'volume_trend': 'above_average' if current_volume > avg_volume else 'below_average',
        'description': 'Volume Analysis'
    }
