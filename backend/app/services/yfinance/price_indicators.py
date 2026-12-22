"""Indicator and corporate-action event computation for chart data."""

import logging
import re
from typing import Any, Dict, List, Optional

import pandas as pd

from backend.app.models import AssetType
from backend.app.services.indicators_core import (
    calculate_bollinger_bands,
    calculate_ichimoku,
    calculate_macd,
    calculate_rsi,
    calculate_sma,
    calculate_stochastic,
)
from backend.app.services.market_data.orchestrator import get_market_data_orchestrator
from .price_periods import estimate_required_warmup_bars

logger = logging.getLogger(__name__)

_market_data = get_market_data_orchestrator()


def _to_float_list(series) -> List[Optional[float]]:
    return [None if pd.isna(v) else float(v) for v in series.tolist()]


def compute_chart_indicators(
    hist: pd.DataFrame,
    indicators: Optional[List[str]],
    include_volume: bool,
) -> Optional[Dict[str, Any]]:
    """Compute requested indicators (plus volume MAs) on the full loaded frame."""
    indicators_result = None
    if indicators:
        indicators_result = {
            'dates': [d.isoformat() for d in hist.index],
            'indicators': {},
        }

        for ind in indicators:
            name = ind.lower() if isinstance(ind, str) else ''
            try:
                if name.startswith('sma'):
                    m = re.search(r'(\d+)', name)
                    window = int(m.group(1)) if m else 50
                    indicators_result['indicators'][f'sma_{window}'] = calculate_sma(
                        hist['Close'], window
                    ).tolist()
                elif name == 'rsi':
                    indicators_result['indicators']['rsi'] = calculate_rsi(
                        hist['Close'], 14
                    ).tolist()
                elif name == 'macd':
                    macd_df = calculate_macd(hist['Close'])
                    indicators_result['indicators']['macd'] = {
                        'macd': macd_df['macd'].tolist(),
                        'signal': macd_df['signal'].tolist(),
                        'hist': macd_df['hist'].tolist(),
                    }
                elif 'bollinger' in name:
                    bb = calculate_bollinger_bands(hist['Close'])
                    indicators_result['indicators']['bollinger'] = {
                        'upper': bb['upper'].tolist(),
                        'middle': bb['sma'].tolist(),
                        'lower': bb['lower'].tolist(),
                    }
                elif name == 'ichimoku':
                    try:
                        ich = calculate_ichimoku(hist['High'], hist['Low'], hist['Close'])
                        indicators_result['indicators']['ichimoku'] = {
                            'conversion': _to_float_list(ich['conversion']),
                            'base': _to_float_list(ich['base']),
                            'span_a': _to_float_list(ich['span_a']),
                            'span_b': _to_float_list(ich['span_b']),
                            'chikou': _to_float_list(ich['chikou']),
                        }
                    except Exception:
                        indicators_result['indicators']['ichimoku'] = None
                elif name in ('atr', 'atr_14'):
                    try:
                        from backend.app.services.yfinance.indicators import (
                            _calculate_atr_series,
                        )

                        atr_series = _calculate_atr_series(
                            hist['High'], hist['Low'], hist['Close'], 14
                        )
                        if atr_series is None:
                            indicators_result['indicators']['atr'] = None
                        else:
                            indicators_result['indicators']['atr'] = _to_float_list(atr_series)
                    except Exception:
                        indicators_result['indicators']['atr'] = None
                elif 'stochastic' in name or 'stoch' in name:
                    try:
                        stoch_df = calculate_stochastic(
                            high=hist['High'],
                            low=hist['Low'],
                            close=hist['Close'],
                            period=14,
                            smooth_k=3,
                            smooth_d=3,
                        )
                        indicators_result['indicators']['stochastic'] = {
                            'k_percent': _to_float_list(stoch_df['k_percent']),
                            'd_percent': _to_float_list(stoch_df['d_percent']),
                        }
                    except Exception:
                        indicators_result['indicators']['stochastic'] = None
                else:
                    m = re.search(r'(\d+)', name)
                    if m:
                        window = int(m.group(1))
                        indicators_result['indicators'][name] = calculate_sma(
                            hist['Close'], window
                        ).tolist()
            except Exception:
                indicators_result['indicators'][name] = None

    if include_volume and 'Volume' in hist.columns:
        try:
            vol_ma10 = calculate_sma(hist['Volume'], 10)
            vol_ma20 = calculate_sma(hist['Volume'], 20)
            indicators_result = indicators_result or {
                'dates': [d.isoformat() for d in hist.index],
                'indicators': {},
            }
            indicators_result['indicators']['volumeMA10'] = _to_float_list(vol_ma10)
            indicators_result['indicators']['volumeMA20'] = _to_float_list(vol_ma20)
        except Exception:
            logger.debug('volumeMA10 calculation failed, skipping')

    return indicators_result


def apply_visible_cutoff(
    hist: pd.DataFrame,
    cutoff_date,
    indicators: Optional[List[str]],
    include_volume: bool,
) -> pd.DataFrame:
    """Filter the loaded frame to the visible range, keeping enough warmup bars."""
    if not cutoff_date:
        return hist

    try:
        required_warmup = estimate_required_warmup_bars(indicators)
    except Exception:
        required_warmup = 0
    if include_volume:
        required_warmup = max(required_warmup, 10)
    logger.debug('required_warmup=%s', required_warmup)

    idx_positions = [i for i, d in enumerate(hist.index) if d >= cutoff_date]
    first_pos = idx_positions[0] if idx_positions else 0
    logger.debug('first_pos=%s, hist_len=%s', first_pos, len(hist))

    if required_warmup and len(hist) > required_warmup and first_pos < required_warmup:
        new_start_pos = required_warmup
        logger.debug('shifting start from pos %s to %s', first_pos, new_start_pos)
        if new_start_pos < len(hist):
            cutoff_date = hist.index[new_start_pos]

    filtered = hist[hist.index >= cutoff_date]
    logger.debug('Filtered data from %s to %s', cutoff_date, hist.index[-1])
    return filtered


def collect_chart_events(
    ticker_symbol: str,
    dates: List[str],
    hist: pd.DataFrame,
    include_dividends: bool,
    include_earnings: bool,
) -> Dict[str, Any]:
    """Dividends, splits and (optionally) earnings events within the visible range."""
    events: Dict[str, Any] = {}
    try:
        if dates:
            start_date = pd.to_datetime(dates[0])
            end_date = pd.to_datetime(dates[-1])
        else:
            start_date = hist.index[0] if not hist.empty else None
            end_date = hist.index[-1] if not hist.empty else None

        dividends = _market_data.get_dividends_and_splits(
            ticker_symbol,
            asset_type=AssetType.STOCK,
        )['dividends']
        dividend_data = []
        dividends_by_year: Dict[int, Dict[str, Any]] = {}

        if not dividends.empty and start_date and end_date:
            filtered_divs = dividends[
                (dividends.index >= start_date) & (dividends.index <= end_date)
            ]

            for date, amount in filtered_divs.items():
                dividend_data.append({'date': date.isoformat(), 'amount': float(amount)})

                year = date.year
                if year not in dividends_by_year:
                    dividends_by_year[year] = {'total': 0.0, 'count': 0, 'dates': []}
                dividends_by_year[year]['total'] += float(amount)
                dividends_by_year[year]['count'] += 1
                dividends_by_year[year]['dates'].append(date.isoformat())

        dividends_annual = []
        for year, data in sorted(dividends_by_year.items()):
            dividends_annual.append(
                {
                    'year': year,
                    'date': f'{year}-12-31T00:00:00',
                    'total_amount': round(data['total'], 4),
                    'count': data['count'],
                    'individual_dates': data['dates'],
                }
            )

        events['dividends'] = dividend_data
        events['dividends_annual'] = dividends_annual

        splits = _market_data.get_dividends_and_splits(
            ticker_symbol,
            asset_type=AssetType.STOCK,
        )['splits']
        split_data = []

        if not splits.empty and start_date and end_date:
            filtered_splits = splits[(splits.index >= start_date) & (splits.index <= end_date)]

            for date, ratio in filtered_splits.items():
                split_data.append({'date': date.isoformat(), 'ratio': float(ratio)})

        events['splits'] = split_data

        if include_earnings and start_date and end_date:
            try:
                earnings_dates_df = _market_data.get_earnings_dates(
                    ticker_symbol,
                    asset_type=AssetType.STOCK,
                )
                earnings_data = []

                if earnings_dates_df is not None and not earnings_dates_df.empty:
                    filtered_earnings = earnings_dates_df[
                        (earnings_dates_df.index >= start_date)
                        & (earnings_dates_df.index <= end_date)
                    ]

                    for date, row in filtered_earnings.iterrows():
                        eps_estimate = None
                        eps_actual = None

                        for col in [
                            'EPS Estimate',
                            'Reported EPS',
                            'epsEstimate',
                            'Surprise(%)',
                            'Estimated EPS',
                        ]:
                            if col in row and pd.notna(row[col]):
                                if 'Estimate' in col or 'estimate' in col.lower():
                                    eps_estimate = float(row[col])
                                break

                        for col in [
                            'Reported EPS',
                            'EPS Estimate',
                            'reportedEPS',
                            'Actual EPS',
                        ]:
                            if col in row and pd.notna(row[col]):
                                if (
                                    'Reported' in col
                                    or 'Actual' in col
                                    or 'reported' in col.lower()
                                ):
                                    eps_actual = float(row[col])
                                elif eps_actual is None:
                                    eps_actual = float(row[col])
                                break

                        earnings_data.append(
                            {
                                'date': date.isoformat(),
                                'eps_estimate': eps_estimate,
                                'eps_actual': eps_actual,
                            }
                        )

                events['earnings'] = earnings_data
            except Exception as e:
                logger.warning('Could not fetch earnings data for %s: %s', ticker_symbol, e)
                events['earnings'] = []

    except Exception as e:
        logger.warning('Error adding dividends/splits/earnings data: %s', e)
        events['dividends'] = []
        events['dividends_annual'] = []
        events['splits'] = []
        if include_earnings:
            events['earnings'] = []

    return events
