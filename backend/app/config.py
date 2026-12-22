from typing import Literal

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


DEFAULT_DEV_DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/stock_watchlist'


class Settings(BaseSettings):
    database_url: str = DEFAULT_DEV_DATABASE_URL
    cors_origins: list[str] = [
        'http://localhost:3000',
        'http://127.0.0.1:3000',
        'http://localhost:5173',
        'http://127.0.0.1:5173',
    ]
    rate_limit_default: str = '100/minute'
    rate_limit_market_data: str = '20/minute'
    log_format: Literal['json', 'text'] = 'json'
    environment: str = 'development'
    enable_scheduler: bool = False
    provider_timeout_seconds: float = 15.0
    provider_circuit_failure_threshold: int = Field(
        default=5,
        description='Fehler in Folge pro logischem Provider-Aufruf, bevor der Circuit Breaker öffnet',
    )
    provider_circuit_recovery_seconds: float = Field(
        default=30.0,
        description='Cooldown in Sekunden, bevor der Circuit Breaker einen Probe-Request erlaubt',
    )
    # Eingabe- und Ressourcenlimits (Phase B)
    max_bulk_identifiers: int = Field(
        default=100, description='Maximale Anzahl Identifikatoren pro Bulk-Anfrage'
    )
    max_csv_upload_bytes: int = Field(
        default=5 * 1024 * 1024,
        description='Maximale CSV-Upload-Größe in Bytes (5 MiB)',
    )
    max_csv_rows: int = Field(default=3000, description='Maximale Zeilenanzahl pro CSV-Upload')
    max_pagination_limit: int = Field(
        default=100, description='Maximale Pagination-Limit (skip/limit)'
    )
    max_search_results: int = Field(default=50, description='Maximale Suchergebnisse pro Anfrage')
    max_refresh_period_days: int = Field(
        default=365,
        description='Maximaler Zeitraum in Tagen für explizite Tages-Refreshs (<N>d) und Lookbacks',
    )
    docs_enabled: bool = Field(
        default=True,
        description='/docs, /redoc und /openapi.json in Produktion aktivieren',
    )

    model_config = SettingsConfigDict(
        env_file='.env',
        env_file_encoding='utf-8',
        extra='ignore',
        case_sensitive=False,
    )

    @field_validator('cors_origins', mode='before')
    @classmethod
    def parse_cors_origins(cls, value):
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(',') if origin.strip()]
        return value

    @model_validator(mode='after')
    def validate_database_url_production(self) -> 'Settings':
        if self.environment.lower() == 'production':
            if not self.database_url:
                raise ValueError('DATABASE_URL ist in der Produktion erforderlich')
            if (
                'database_url' not in self.model_fields_set
                or self.database_url == DEFAULT_DEV_DATABASE_URL
            ):
                raise ValueError(
                    'DATABASE_URL muss in der Produktion explizit gesetzt sein und darf nicht auf den Beispiel-Standardwert zurückfallen'
                )
        return self


settings = Settings()

NAMED_REFRESH_PERIODS = frozenset(
    {
        '1d',
        '5d',
        '7d',
        '1mo',
        '3mo',
        '6mo',
        '1y',
        '2y',
        '3y',
        '5y',
        '10y',
        'ytd',
        'max',
    }
)


def validate_refresh_period(period: str, max_days: int | None = None) -> str:
    """Validate refresh period tokens and bound explicit '<N>d' day counts."""
    normalized = (period or '').strip().lower()
    if not normalized:
        raise ValueError('Period darf nicht leer sein')
    if normalized in NAMED_REFRESH_PERIODS:
        return normalized
    if normalized.endswith('d') and normalized[:-1].isdigit():
        days = int(normalized[:-1])
        limit = max_days if max_days is not None else settings.max_refresh_period_days
        if days < 1 or days > limit:
            raise ValueError(f'Tages-Periode muss zwischen 1d und {limit}d liegen')
        return normalized
    raise ValueError(f"Ungültige Periode '{period}'")
