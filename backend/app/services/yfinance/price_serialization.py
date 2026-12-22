"""Serialization of loaded price frames into chart payloads."""

import logging
from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd

from backend.app.services.indicators_core import calculate_sma
from backend.app.utils.json_serialization import clean_for_json
from backend.app.utils.time_series_utils import (
    filter_indicators_by_dates as util_filter_indicators,
)

logger = logging.getLogger(__name__)


def _filtered_volume_mas(hist: pd.DataFrame) -> tuple:
    try:
        filtered_volumes = [
            int(row['Volume']) if pd.notna(row['Volume']) else None for _, row in hist.iterrows()
        ]
        vol_series = pd.Series([v if v is not None else np.nan for v in filtered_volumes])
        vol_ma10_filtered = calculate_sma(vol_series, 10).tolist()
        vol_ma20_filtered = calculate_sma(vol_series, 20).tolist()
    except Exception:
        vol_ma10_filtered = [None] * len(hist)
        vol_ma20_filtered = [None] * len(hist)
    return vol_ma10_filtered, vol_ma20_filtered


def build_chart_points(hist: pd.DataFrame, include_volume: bool) -> List[Dict[str, Any]]:
    """Per-bar OHLCV points for the visible frame."""
    vol_ma10_filtered, vol_ma20_filtered = _filtered_volume_mas(hist)
    chart_data = []

    for i, (date, row) in enumerate(hist.iterrows()):
        data_point = {
            'date': date.isoformat(),
            'open': float(row['Open']) if pd.notna(row['Open']) else None,
            'high': float(row['High']) if pd.notna(row['High']) else None,
            'low': float(row['Low']) if pd.notna(row['Low']) else None,
            'close': float(row['Close']) if pd.notna(row['Close']) else None,
        }

        adj_close_col = None
        for col_name in ['Adj Close', 'Adj_Close', 'AdjClose']:
            if col_name in row:
                adj_close_col = col_name
                break

        if adj_close_col:
            data_point['adj_close'] = (
                float(row[adj_close_col]) if pd.notna(row[adj_close_col]) else None
            )
        else:
            data_point['adj_close'] = None

        if include_volume and 'Volume' in row:
            data_point['volume'] = int(row['Volume']) if pd.notna(row['Volume']) else None
            try:
                ma_val = vol_ma10_filtered[i]
                data_point['volumeMA10'] = (
                    None
                    if (ma_val is None or (isinstance(ma_val, float) and pd.isna(ma_val)))
                    else float(ma_val)
                )
            except Exception:
                data_point['volumeMA10'] = None
            try:
                ma20 = vol_ma20_filtered[i]
                data_point['volumeMA20'] = (
                    None
                    if (ma20 is None or (isinstance(ma20, float) and pd.isna(ma20)))
                    else float(ma20)
                )
            except Exception:
                data_point['volumeMA20'] = None

        chart_data.append(data_point)

    return chart_data


def _average_volume_stats(volumes: List[Optional[int]]) -> tuple:
    try:
        avg_volume = (
            int(pd.Series([v for v in volumes if v is not None]).mean())
            if any(v is not None for v in volumes)
            else None
        )
    except Exception:
        avg_volume = None
    try:
        avg_volume_10days = (
            int(pd.Series([v for v in volumes if v is not None]).tail(10).mean())
            if any(v is not None for v in volumes)
            else None
        )
    except Exception:
        avg_volume_10days = None
    return avg_volume, avg_volume_10days


def _inject_atr(chart_data: List[Dict[str, Any]], indicators: Dict[str, Any]) -> None:
    try:
        atr_list = indicators.get('atr')
        if isinstance(atr_list, list) and len(atr_list) == len(chart_data):
            for idx, item in enumerate(chart_data):
                try:
                    val = atr_list[idx]
                    item['atr'] = (
                        None
                        if (val is None or (isinstance(val, float) and pd.isna(val)))
                        else float(val)
                    )
                except Exception:
                    item['atr'] = None
        elif isinstance(atr_list, list) and len(atr_list) > 0:
            for idx, item in enumerate(chart_data):
                try:
                    val = atr_list[idx] if idx < len(atr_list) else None
                    item['atr'] = (
                        None
                        if (val is None or (isinstance(val, float) and pd.isna(val)))
                        else float(val)
                    )
                except Exception:
                    item['atr'] = None
    except Exception:
        pass


def build_chart_payload(
    ticker_symbol: str,
    period: str,
    interval: str,
    hist: pd.DataFrame,
    chart_data: List[Dict[str, Any]],
    indicators_result: Optional[Dict[str, Any]],
    cutoff_date,
    events: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Assemble the frontend chart payload from points, indicators and events."""
    dates = [item['date'] for item in chart_data]
    opens = [item['open'] for item in chart_data]
    highs = [item['high'] for item in chart_data]
    lows = [item['low'] for item in chart_data]
    closes = [item['close'] for item in chart_data]
    volumes = [item.get('volume') for item in chart_data]
    avg_volume, avg_volume_10days = _average_volume_stats(volumes)

    result = {
        'ticker': ticker_symbol,
        'period': period,
        'interval': interval,
        'dates': dates,
        'open': opens,
        'high': highs,
        'low': lows,
        'close': closes,
        'volume': volumes,
        'chart_data': chart_data,
        'data': chart_data,
        'indicators': {},
        'volume_data': {
            'average_volume': avg_volume,
            'average_volume_10days': avg_volume_10days,
        },
    }

    if indicators_result and indicators_result.get('indicators'):
        if cutoff_date and indicators_result.get('dates'):
            result['indicators'] = util_filter_indicators(indicators_result, dates)
        else:
            result['indicators'] = indicators_result.get('indicators', {})

    _inject_atr(chart_data, result.get('indicators', {}))

    if events:
        result.update(events)
        result['metadata'] = {
            'symbol': ticker_symbol,
            'period': period,
            'interval': interval,
            'first_date': dates[0] if dates else None,
            'last_date': dates[-1] if dates else None,
            'data_points': len(dates) if dates else 0,
        }

    return clean_for_json(result)


def build_intraday_payload(ticker_symbol: str, days: int, hist: pd.DataFrame) -> Dict[str, Any]:
    """Intraday points payload for the visible frame."""
    intraday_data = []
    for date, row in hist.iterrows():
        data_point = {
            'datetime': date.isoformat(),
            'open': float(row['Open']) if pd.notna(row['Open']) else None,
            'high': float(row['High']) if pd.notna(row['High']) else None,
            'low': float(row['Low']) if pd.notna(row['Low']) else None,
            'close': float(row['Close']) if pd.notna(row['Close']) else None,
        }
        if 'Volume' in row:
            data_point['volume'] = int(row['Volume']) if pd.notna(row['Volume']) else None
        intraday_data.append(data_point)

    return {
        'ticker': ticker_symbol,
        'days': days,
        'interval': _intraday_interval(days),
        'data': intraday_data,
    }


def _intraday_interval(days: int) -> str:
    if days <= 1:
        return '1m'
    if days <= 2:
        return '2m'
    if days <= 5:
        return '5m'
    if days <= 15:
        return '15m'
    if days <= 30:
        return '30m'
    if days <= 60:
        return '60m'
    return '90m'
