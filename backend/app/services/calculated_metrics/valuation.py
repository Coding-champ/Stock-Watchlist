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

def calculate_peg_ratio(pe_ratio: Optional[float],
                       earnings_growth: Optional[float]) -> Optional[float]:
    """
    Berechnet PEG Ratio falls nicht vorhanden
    
    Returns:
        PEG Ratio
    """
    if pe_ratio and earnings_growth and earnings_growth > 0:
        # Earnings growth is usually in decimal (0.15 = 15%)
        growth_percent = earnings_growth * 100 if earnings_growth < 1 else earnings_growth
        return pe_ratio / growth_percent
    return None

def calculate_value_score(pe_ratio: Optional[float],
                         price_to_book: Optional[float],
                         price_to_sales: Optional[float],
                         industry_avg_pe: Optional[float] = None,
                         industry_avg_pb: Optional[float] = None,
                         industry_avg_ps: Optional[float] = None) -> Dict[str, Optional[float]]:
    """
    Berechnet Value Score (0-100, höher = besser bewertet/günstiger)
    
    Logik: Niedrigere Ratios = höherer Score
    """
    result = {
        'value_score': None,
        'pe_score': None,
        'pb_score': None,
        'ps_score': None,
        'value_category': None  # 'undervalued', 'fair', 'overvalued'
    }
    
    scores = []
    
    # PE Score (inverse Bewertung)
    if pe_ratio and pe_ratio > 0:
        if industry_avg_pe and industry_avg_pe > 0:
            # Relative zum Branchendurchschnitt
            pe_score = max(0, min(100, 100 - ((pe_ratio / industry_avg_pe - 1) * 100)))
        else:
            # Absolute Bewertung (unter 15 = gut, über 30 = teuer)
            pe_score = max(0, min(100, (30 - pe_ratio) / 30 * 100))
        
        result['pe_score'] = pe_score
        scores.append(pe_score)
    
    # PB Score
    if price_to_book and price_to_book > 0:
        if industry_avg_pb and industry_avg_pb > 0:
            pb_score = max(0, min(100, 100 - ((price_to_book / industry_avg_pb - 1) * 100)))
        else:
            # Unter 1 = sehr gut, über 3 = teuer
            pb_score = max(0, min(100, (3 - price_to_book) / 3 * 100))
        
        result['pb_score'] = pb_score
        scores.append(pb_score)
    
    # PS Score
    if price_to_sales and price_to_sales > 0:
        if industry_avg_ps and industry_avg_ps > 0:
            ps_score = max(0, min(100, 100 - ((price_to_sales / industry_avg_ps - 1) * 100)))
        else:
            # Unter 1 = sehr gut, über 5 = teuer
            ps_score = max(0, min(100, (5 - price_to_sales) / 5 * 100))
        
        result['ps_score'] = ps_score
        scores.append(ps_score)
    
    # Gesamtscore
    if scores:
        value_score = sum(scores) / len(scores)
        result['value_score'] = value_score
        
        # Kategorisierung
        if value_score >= 70:
            result['value_category'] = 'undervalued'
        elif value_score >= 40:
            result['value_category'] = 'fair'
        else:
            result['value_category'] = 'overvalued'
    
    return result
