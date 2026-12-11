import logging

from sqlalchemy.orm import Session

from backend.app.models import Stock
from backend.app.services.historical_price_service import HistoricalPriceService
from backend.app.services.seasonality_service import (
    calculate_monthly_returns,
    calculate_seasonality,
    get_all_seasonalities,
)

logger = logging.getLogger(__name__)


class StockSeasonalityFacade:
    def __init__(self, db: Session):
        self.db = db

    def get_seasonality(
        self,
        stock_id: int,
        years_back=None,
        include_series: bool = False,
        debug: bool = False,
    ) -> dict:
        stock = self.db.query(Stock).filter(Stock.id == stock_id).first()
        if not stock:
            raise LookupError("Stock not found")
        df = HistoricalPriceService(self.db).get_price_dataframe(stock_id)
        if df is None or df.empty:
            return {"seasonality": [], "series": []}

        if years_back is None:
            season_df = get_all_seasonalities(df).get("all")
        elif years_back in (5, 10, 15):
            season_df = get_all_seasonalities(df).get(f"{years_back}y")
        else:
            season_df = calculate_seasonality(
                calculate_monthly_returns(df), years_back=years_back
            )

        try:
            seasonality = (
                season_df.sort_values("month").to_dict(orient="records")
                if season_df is not None
                else []
            )
        except Exception:
            seasonality = []

        series_out = []
        if include_series:
            years = sorted(set(df.index.year), reverse=True)[:10]
            for year in years:
                monthly_closes = []
                for month in range(1, 13):
                    mask = (df.index.year == year) & (df.index.month == month)
                    if mask.any():
                        values = df.loc[mask]["close"] if "close" in df.columns else df.iloc[:, 0]
                        try:
                            value = float(values.iloc[-1])
                        except Exception:
                            value = None
                    else:
                        value = None
                    monthly_closes.append(value)
                series_out.append({"year": int(year), "monthly_closes": monthly_closes})

        output = {"seasonality": seasonality, "series": series_out}
        available_years = sorted(set(df.index.year), reverse=True)
        output["available_years"] = available_years
        output["available_range"] = {
            "start": str(df.index.min()),
            "end": str(df.index.max()),
        }
        if debug:
            output["debug"] = {
                "df_rows": len(df),
                "df_start": str(df.index.min()),
                "df_end": str(df.index.max()),
                "df_columns": list(df.columns),
                "years_pre_limit": available_years,
                "years_used": (
                    [entry["year"] for entry in series_out] if include_series else []
                ),
                "sample_series_first": series_out[0] if series_out else None,
            }
        return output
