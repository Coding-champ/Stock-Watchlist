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

def calculate_quality_score(return_on_equity: Optional[float],
                           return_on_assets: Optional[float],
                           profit_margins: Optional[float],
                           operating_margins: Optional[float],
                           debt_to_equity: Optional[float]) -> Dict[str, Optional[float]]:
    """
    Berechnet Quality Score (0-100, höher = bessere Qualität)
    """
    result = {
        'quality_score': None,
        'roe_score': None,
        'roa_score': None,
        'profitability_score': None,
        'financial_health_score': None,
        'quality_category': None  # 'excellent', 'good', 'average', 'poor'
    }
    
    scores = []
    
    # ROE Score (über 15% = gut)
    if return_on_equity:
        roe_percent = return_on_equity * 100 if return_on_equity < 1 else return_on_equity
        roe_score = min(100, (roe_percent / 20) * 100)
        result['roe_score'] = roe_score
        scores.append(roe_score)
    
    # ROA Score (über 10% = gut)
    if return_on_assets:
        roa_percent = return_on_assets * 100 if return_on_assets < 1 else return_on_assets
        roa_score = min(100, (roa_percent / 15) * 100)
        result['roa_score'] = roa_score
        scores.append(roa_score)
    
    # Profitability Score (Kombination aus Profit und Operating Margins)
    profitability_scores = []
    if profit_margins:
        pm_percent = profit_margins * 100 if profit_margins < 1 else profit_margins
        profitability_scores.append(min(100, (pm_percent / 20) * 100))
    
    if operating_margins:
        om_percent = operating_margins * 100 if operating_margins < 1 else operating_margins
        profitability_scores.append(min(100, (om_percent / 25) * 100))
    
    if profitability_scores:
        profitability_score = sum(profitability_scores) / len(profitability_scores)
        result['profitability_score'] = profitability_score
        scores.append(profitability_score)
    
    # Financial Health Score (niedriger Debt-to-Equity = besser)
    if debt_to_equity is not None:
        if debt_to_equity < 0.5:
            financial_health = 100
        elif debt_to_equity < 1.0:
            financial_health = 80
        elif debt_to_equity < 2.0:
            financial_health = 60
        else:
            financial_health = max(0, 100 - ((debt_to_equity - 2) * 20))
        
        result['financial_health_score'] = financial_health
        scores.append(financial_health)
    
    # Gesamtscore
    if scores:
        quality_score = sum(scores) / len(scores)
        result['quality_score'] = quality_score
        
        # Kategorisierung
        if quality_score >= 80:
            result['quality_category'] = 'excellent'
        elif quality_score >= 60:
            result['quality_category'] = 'good'
        elif quality_score >= 40:
            result['quality_category'] = 'average'
        else:
            result['quality_category'] = 'poor'
    
    return result

def calculate_dividend_safety_score(dividend_yield: Optional[float],
                                   payout_ratio: Optional[float],
                                   free_cashflow: Optional[float],
                                   dividend_rate: Optional[float],
                                   five_year_avg_dividend_yield: Optional[float]) -> Dict[str, Optional[float]]:
    """
    Berechnet Dividend Safety Score (0-100, höher = sicherer)
    """
    result = {
        'dividend_safety_score': None,
        'payout_sustainability': None,
        'yield_sustainability': None,
        'dividend_growth_potential': None,
        'safety_category': None  # 'very_safe', 'safe', 'moderate', 'risky', 'very_risky'
    }
    
    scores = []
    
    # Payout Ratio Score (unter 60% = gut)
    if payout_ratio is not None:
        pr_percent = payout_ratio * 100 if payout_ratio < 1 else payout_ratio
        if pr_percent < 40:
            payout_score = 100
        elif pr_percent < 60:
            payout_score = 80
        elif pr_percent < 80:
            payout_score = 60
        else:
            payout_score = max(0, 100 - pr_percent)
        
        result['payout_sustainability'] = payout_score
        scores.append(payout_score)
    
    # Yield Sustainability (Vergleich mit 5-Jahres-Durchschnitt)
    if dividend_yield and five_year_avg_dividend_yield and five_year_avg_dividend_yield > 0:
        dy_percent = dividend_yield * 100 if dividend_yield < 1 else dividend_yield
        avg_dy_percent = five_year_avg_dividend_yield * 100 if five_year_avg_dividend_yield < 1 else five_year_avg_dividend_yield
        
        ratio = dy_percent / avg_dy_percent
        if 0.8 <= ratio <= 1.2:
            yield_score = 100  # Stabil
        elif 0.6 <= ratio <= 1.4:
            yield_score = 80   # Leicht schwankend
        else:
            yield_score = 60   # Stark schwankend
        
        result['yield_sustainability'] = yield_score
        scores.append(yield_score)
    
    # Dividend Growth Potential (basiert auf FCF Coverage)
    if free_cashflow and dividend_rate and dividend_rate > 0:
        fcf_coverage = free_cashflow / dividend_rate if dividend_rate != 0 else 0
        if fcf_coverage > 2:
            growth_score = 100
        elif fcf_coverage > 1.5:
            growth_score = 80
        elif fcf_coverage > 1:
            growth_score = 60
        else:
            growth_score = 40
        
        result['dividend_growth_potential'] = growth_score
        scores.append(growth_score)
    
    # Gesamtscore
    if scores:
        safety_score = sum(scores) / len(scores)
        result['dividend_safety_score'] = safety_score
        
        # Kategorisierung
        if safety_score >= 85:
            result['safety_category'] = 'very_safe'
        elif safety_score >= 70:
            result['safety_category'] = 'safe'
        elif safety_score >= 50:
            result['safety_category'] = 'moderate'
        elif safety_score >= 30:
            result['safety_category'] = 'risky'
        else:
            result['safety_category'] = 'very_risky'
    
    return result

def calculate_analyst_metrics(price_targets: Optional[Dict[str, float]],
                             current_price: Optional[float],
                             recommendations: Optional[list]) -> Dict[str, Any]:
    """Delegates analyst metric calculation to analyst_formatting utilities.

    Maintains identical return structure while centralizing logic.
    """
    return aggregate_analyst_metrics(price_targets, current_price, recommendations)

def calculate_risk_adjusted_performance_score(sharpe_ratio: Optional[float],
                                             alpha: Optional[float],
                                             sortino_ratio: Optional[float],
                                             information_ratio: Optional[float]) -> Dict[str, Any]:
    """
    Berechnet einen kombinierten Risk-Adjusted Performance Score
    
    Returns:
        Dict mit overall_score, rating, individual_scores
    """
    result = {
        'overall_score': None,
        'rating': None,  # 'excellent', 'good', 'average', 'poor'
        'sharpe_contribution': None,
        'alpha_contribution': None,
        'sortino_contribution': None,
        'information_contribution': None
    }
    
    scores = []
    weights = []
    
    # Sharpe Ratio Score (Gewicht: 30%)
    if sharpe_ratio is not None:
        if sharpe_ratio > 2.0:
            sharpe_score = 100
        elif sharpe_ratio > 1.5:
            sharpe_score = 90
        elif sharpe_ratio > 1.0:
            sharpe_score = 75
        elif sharpe_ratio > 0.5:
            sharpe_score = 60
        elif sharpe_ratio > 0:
            sharpe_score = 40
        else:
            sharpe_score = 20
        
        result['sharpe_contribution'] = sharpe_score
        scores.append(sharpe_score)
        weights.append(0.30)
    
    # Alpha Score (Gewicht: 30%)
    if alpha is not None:
        if alpha > 5:
            alpha_score = 100
        elif alpha > 3:
            alpha_score = 85
        elif alpha > 1:
            alpha_score = 70
        elif alpha > 0:
            alpha_score = 55
        elif alpha > -2:
            alpha_score = 40
        else:
            alpha_score = 20
        
        result['alpha_contribution'] = alpha_score
        scores.append(alpha_score)
        weights.append(0.30)
    
    # Sortino Ratio Score (Gewicht: 25%)
    if sortino_ratio is not None:
        if sortino_ratio > 2.5:
            sortino_score = 100
        elif sortino_ratio > 2.0:
            sortino_score = 90
        elif sortino_ratio > 1.5:
            sortino_score = 75
        elif sortino_ratio > 1.0:
            sortino_score = 60
        elif sortino_ratio > 0.5:
            sortino_score = 45
        else:
            sortino_score = 25
        
        result['sortino_contribution'] = sortino_score
        scores.append(sortino_score)
        weights.append(0.25)
    
    # Information Ratio Score (Gewicht: 15%)
    if information_ratio is not None:
        if information_ratio > 1.0:
            ir_score = 100
        elif information_ratio > 0.75:
            ir_score = 85
        elif information_ratio > 0.5:
            ir_score = 70
        elif information_ratio > 0.25:
            ir_score = 55
        elif information_ratio > 0:
            ir_score = 40
        else:
            ir_score = 25
        
        result['information_contribution'] = ir_score
        scores.append(ir_score)
        weights.append(0.15)
    
    # Gewichteter Durchschnitt
    if scores:
        total_weight = sum(weights)
        weighted_sum = sum(s * w for s, w in zip(scores, weights))
        overall_score = weighted_sum / total_weight if total_weight > 0 else 0
        
        result['overall_score'] = float(overall_score)
        
        # Rating
        if overall_score >= 80:
            result['rating'] = 'excellent'
        elif overall_score >= 65:
            result['rating'] = 'good'
        elif overall_score >= 45:
            result['rating'] = 'average'
        else:
            result['rating'] = 'poor'
    
    return result
