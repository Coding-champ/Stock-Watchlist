from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any, Literal, Union
from datetime import datetime, date


# Phase 1: Basic Indicators
class Week52Metrics(BaseModel):
    distance_from_52w_high: Optional[float] = None
    distance_from_52w_low: Optional[float] = None
    position_in_52w_range: Optional[float] = None


class SMAMetrics(BaseModel):
    distance_from_sma50: Optional[float] = None
    distance_from_sma200: Optional[float] = None
    golden_cross: Optional[bool] = None
    death_cross: Optional[bool] = None
    trend: Optional[Literal['bullish', 'bearish', 'neutral']] = None
    price_above_sma50: Optional[bool] = None
    price_above_sma200: Optional[bool] = None


class VolumeMetrics(BaseModel):
    relative_volume: Optional[float] = None
    volume_ratio: Optional[float] = None
    volume_category: Optional[Literal['very_low', 'low', 'normal', 'high', 'very_high']] = None


class CrossoverEvent(BaseModel):
    type: Literal['golden_cross', 'death_cross']
    date: str
    price: float
    sma_short: float
    sma_long: float


class SMACrossovers(BaseModel):
    last_crossover_type: Optional[Literal['golden_cross', 'death_cross']] = None
    last_crossover_date: Optional[str] = None
    days_since_crossover: Optional[int] = None
    price_at_crossover: Optional[float] = None
    current_price: Optional[float] = None
    price_change_since_crossover: Optional[float] = None
    all_crossovers: list[CrossoverEvent] = []


class FibonacciLevels(BaseModel):
    swing_high: float
    swing_low: float
    range: float
    retracement: Dict[str, float]  # "0.0", "23.6", "38.2", "50.0", "61.8", "78.6", "100.0"
    extension: Dict[str, float]  # "0.0", "100.0", "127.2", "161.8", "200.0", "261.8"


class SupportResistanceLevel(BaseModel):
    price: float
    type: Literal['support', 'resistance']
    strength: int  # Wie oft getestet
    relevance: float  # Nähe zum aktuellen Preis
    score: float  # Gesamtscore


class SupportResistance(BaseModel):
    support: list[SupportResistanceLevel] = []
    resistance: list[SupportResistanceLevel] = []
    current_price: float


class Phase1BasicIndicators(BaseModel):
    week_52_metrics: Week52Metrics
    sma_metrics: SMAMetrics
    volume_metrics: VolumeMetrics
    fcf_yield: Optional[float] = None
    sma_crossovers: Optional[SMACrossovers] = None
    fibonacci_levels: Optional[FibonacciLevels] = None
    support_resistance: Optional[SupportResistance] = None


# Phase 2: Valuation Scores
class ValueMetrics(BaseModel):
    value_score: Optional[float] = None
    pe_score: Optional[float] = None
    pb_score: Optional[float] = None
    ps_score: Optional[float] = None
    value_category: Optional[Literal['undervalued', 'fair', 'overvalued']] = None


class QualityMetrics(BaseModel):
    quality_score: Optional[float] = None
    roe_score: Optional[float] = None
    roa_score: Optional[float] = None
    profitability_score: Optional[float] = None
    financial_health_score: Optional[float] = None
    quality_category: Optional[Literal['excellent', 'good', 'average', 'poor']] = None


class DividendMetrics(BaseModel):
    dividend_safety_score: Optional[float] = None
    payout_sustainability: Optional[float] = None
    yield_sustainability: Optional[float] = None
    dividend_growth_potential: Optional[float] = None
    safety_category: Optional[Literal['very_safe', 'safe', 'moderate', 'risky', 'very_risky']] = (
        None
    )


class Phase2ValuationScores(BaseModel):
    peg_ratio: Optional[float] = None
    value_metrics: ValueMetrics
    quality_metrics: QualityMetrics
    dividend_metrics: DividendMetrics


# Phase 3: Advanced Analysis
class MACDMetrics(BaseModel):
    macd_line: Optional[float] = None
    signal_line: Optional[float] = None
    histogram: Optional[float] = None
    trend: Optional[Literal['bullish', 'bearish', 'neutral']] = None


class StochasticMetrics(BaseModel):
    k_percent: Optional[float] = None
    d_percent: Optional[float] = None
    signal: Optional[Literal['overbought', 'oversold', 'neutral']] = None
    is_overbought: bool = False
    is_oversold: bool = False


class VolatilityMetrics(BaseModel):
    volatility_30d: Optional[float] = None
    volatility_90d: Optional[float] = None
    volatility_1y: Optional[float] = None
    volatility_category: Optional[Literal['very_low', 'low', 'moderate', 'high', 'very_high']] = (
        None
    )


class DrawdownMetrics(BaseModel):
    max_drawdown: Optional[float] = None
    max_drawdown_duration: Optional[int] = None
    current_drawdown: Optional[float] = None


class AnalystMetrics(BaseModel):
    upside_potential: Optional[float] = None
    target_mean: Optional[float] = None
    target_high: Optional[float] = None
    target_low: Optional[float] = None
    consensus_strength: Optional[Literal['strong', 'moderate', 'weak']] = None
    recommendation_score: Optional[float] = None
    number_of_analysts: Optional[int] = None


class BetaAdjustedMetrics(BaseModel):
    sharpe_ratio: Optional[float] = None
    alpha: Optional[float] = None
    treynor_ratio: Optional[float] = None
    sortino_ratio: Optional[float] = None
    beta_adjusted_return: Optional[float] = None
    information_ratio: Optional[float] = None
    downside_deviation: Optional[float] = None
    total_return: Optional[float] = None
    annualized_return: Optional[float] = None
    risk_rating: Optional[Literal['low', 'moderate', 'high', 'very_high']] = None


class RiskAdjustedPerformance(BaseModel):
    overall_score: Optional[float] = None
    rating: Optional[Literal['excellent', 'good', 'average', 'poor']] = None
    sharpe_contribution: Optional[float] = None
    alpha_contribution: Optional[float] = None
    sortino_contribution: Optional[float] = None
    information_contribution: Optional[float] = None


class Phase3AdvancedAnalysis(BaseModel):
    macd: Optional[MACDMetrics] = None
    stochastic: Optional[StochasticMetrics] = None
    volatility: Optional[VolatilityMetrics] = None
    drawdown: Optional[DrawdownMetrics] = None
    beta_adjusted_metrics: Optional[BetaAdjustedMetrics] = None
    risk_adjusted_performance: Optional[RiskAdjustedPerformance] = None
    analyst_metrics: AnalystMetrics


# Complete Calculated Metrics
class CalculatedMetrics(BaseModel):
    basic_indicators: Phase1BasicIndicators
    valuation_scores: Phase2ValuationScores
    advanced_analysis: Phase3AdvancedAnalysis
    calculation_timestamp: str
