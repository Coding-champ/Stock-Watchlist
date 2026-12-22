# Helper Functions Summary

**Datum:** 2025-11-04  
**Status:** Abgeschlossen

## Alle verfügbaren Utils

```python
# Signal Interpretation
from backend.app.utils import interpret_rsi, interpret_macd

# JSON Serialization
from backend.app.utils import clean_for_json, clean_json_floats

# Time Series
from backend.app.utils import (
    calculate_period_cutoff_date,
    filter_indicators_by_dates,
    format_period_string,
    estimate_required_warmup_bars,
)

# Analyst Formatting
from backend.app.utils.analyst_formatting import (
    compute_upside_potential,
    classify_consensus_strength,
    score_recommendations,
    aggregate_analyst_metrics,
)

# Screener Query Builder
from backend.app.utils.screener_query_builder import build_query_parts
```
