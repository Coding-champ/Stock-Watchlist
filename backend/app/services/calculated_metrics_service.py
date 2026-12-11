"""
Compatibility facade for calculated metrics.

The implementation is organized under backend.app.services.calculated_metrics.
"""

from .calculated_metrics.technical import (
    calculate_52week_distance,
    calculate_sma_crossover,
    calculate_relative_volume,
    calculate_free_cashflow_yield,
    detect_sma_crossovers,
    calculate_fibonacci_levels,
    find_support_resistance,
    calculate_stochastic_oscillator,
    calculate_atr,
    _compare_price_to_sma,
    _calculate_price_momentum,
    _calculate_volume_metrics,
)
from .calculated_metrics.valuation import (
    calculate_peg_ratio,
    calculate_value_score,
)
from .calculated_metrics.risk import (
    calculate_volatility_metrics,
    calculate_maximum_drawdown,
    calculate_beta_adjusted_metrics,
)
from .calculated_metrics.scores import (
    calculate_quality_score,
    calculate_dividend_safety_score,
    calculate_analyst_metrics,
    calculate_risk_adjusted_performance_score,
)
from .calculated_metrics.chart_display import calculate_chart_metrics_for_display
from .calculated_metrics.aggregator import calculate_all_metrics

__all__ = [
    "calculate_52week_distance",
    "calculate_sma_crossover",
    "calculate_relative_volume",
    "calculate_free_cashflow_yield",
    "detect_sma_crossovers",
    "calculate_fibonacci_levels",
    "find_support_resistance",
    "calculate_stochastic_oscillator",
    "calculate_atr",
    "_compare_price_to_sma",
    "_calculate_price_momentum",
    "_calculate_volume_metrics",
    "calculate_peg_ratio",
    "calculate_value_score",
    "calculate_volatility_metrics",
    "calculate_maximum_drawdown",
    "calculate_beta_adjusted_metrics",
    "calculate_quality_score",
    "calculate_dividend_safety_score",
    "calculate_analyst_metrics",
    "calculate_risk_adjusted_performance_score",
    "calculate_chart_metrics_for_display",
    "calculate_all_metrics",
]
