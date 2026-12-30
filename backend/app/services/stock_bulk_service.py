from typing import Any, Dict, List

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.app.config import settings
from backend.app.models import Watchlist
from backend.app.services.stock_service import StockService
from backend.app.services.yfinance_service import (
    get_stock_info,
    get_stock_info_by_identifier,
    get_ticker_from_isin,
)


class StockBulkService:
    def __init__(self, db: Session):
        self.db = db

    def bulk_add(
        self,
        payload,
        load_historical: bool = False,
        load_fundamentals: bool = False,
    ) -> Dict[str, Any]:
        identifiers = payload.identifiers or []
        if not identifiers:
            raise HTTPException(status_code=400, detail='No identifiers provided')
        if len(identifiers) > settings.max_bulk_identifiers:
            raise HTTPException(
                status_code=400,
                detail=f'Maximal {settings.max_bulk_identifiers} Identifikatoren pro Bulk-Anfrage erlaubt',
            )
        watchlist = (
            self.db.execute(select(Watchlist).where(Watchlist.id == payload.watchlist_id))
            .scalars()
            .first()
        )
        if not watchlist:
            raise HTTPException(status_code=404, detail='Watchlist not found')

        stock_service = StockService(self.db)
        existing_entries = stock_service.get_stocks_in_watchlist(payload.watchlist_id)
        existing_tickers = {
            (entry.get('ticker_symbol') or '').upper() for entry in existing_entries
        }
        existing_isins = {
            (entry.get('isin') or '').upper() for entry in existing_entries if entry.get('isin')
        }
        batch_tickers: set[str] = set()
        batch_isins: set[str] = set()
        results: List[Dict[str, Any]] = []

        for raw_identifier in identifiers:
            identifier = (raw_identifier or '').strip()
            normalized = identifier.upper()
            if not normalized:
                results.append(
                    {
                        'identifier': identifier,
                        'resolved_ticker': None,
                        'status': 'invalid',
                        'message': 'Identifier is empty',
                        'stock': None,
                    }
                )
                continue

            try:
                stock_info = None
                resolved_ticker = None
                if payload.identifier_type == 'ticker':
                    resolved_ticker = normalized
                    stock_info = get_stock_info(resolved_ticker)
                elif payload.identifier_type == 'isin':
                    resolved_ticker = get_ticker_from_isin(normalized)
                    if resolved_ticker:
                        stock_info = get_stock_info(resolved_ticker)
                else:
                    stock_info = get_stock_info_by_identifier(normalized)
                    if stock_info:
                        resolved_ticker = stock_info.ticker
                    elif len(normalized) == 12 and normalized[:2].isalpha():
                        resolved_ticker = get_ticker_from_isin(normalized)
                        if resolved_ticker:
                            stock_info = get_stock_info(resolved_ticker)

                if not stock_info or not resolved_ticker:
                    results.append(
                        {
                            'identifier': identifier,
                            'resolved_ticker': resolved_ticker,
                            'status': 'not_found',
                            'message': 'No stock information found',
                            'stock': None,
                        }
                    )
                    continue

                resolved = resolved_ticker.upper()
                candidate_isin = None
                if stock_info.isin:
                    candidate_isin = stock_info.isin.upper()
                elif len(normalized) == 12 and normalized[:2].isalpha():
                    candidate_isin = normalized

                if (
                    resolved in existing_tickers
                    or resolved in batch_tickers
                    or (
                        candidate_isin
                        and (candidate_isin in existing_isins or candidate_isin in batch_isins)
                    )
                ):
                    results.append(
                        {
                            'identifier': identifier,
                            'resolved_ticker': resolved,
                            'status': 'exists',
                            'message': 'Stock already exists in this watchlist',
                            'stock': None,
                        }
                    )
                    continue

                result = stock_service.create_stock_with_watchlist(
                    ticker_symbol=resolved,
                    watchlist_id=payload.watchlist_id,
                    observation_reasons=[],
                    observation_notes=None,
                    expiry_enabled=payload.expiry_enabled,
                    expiry_date=payload.expiry_date,
                    load_historical=load_historical,
                    load_fundamentals=load_fundamentals,
                )
                if not result.get('success'):
                    results.append(
                        {
                            'identifier': identifier,
                            'resolved_ticker': resolved,
                            'status': 'error',
                            'message': f'Failed to create stock: {result.get("error", "Unknown error")}',
                            'stock': None,
                        }
                    )
                    continue

                created = result['stock']
                entry = result['entry']
                created.watchlist_id = entry.watchlist_id
                created.position = entry.position
                created.observation_reasons = entry.observation_reasons
                created.observation_notes = entry.observation_notes
                created.exchange = entry.exchange
                created.currency = entry.currency
                created.expiry_enabled = entry.expiry_enabled
                created.expiry_date = entry.expiry_date

                batch_tickers.add(resolved)
                existing_tickers.add(resolved)
                if candidate_isin:
                    batch_isins.add(candidate_isin)
                    existing_isins.add(candidate_isin)
                results.append(
                    {
                        'identifier': identifier,
                        'resolved_ticker': resolved,
                        'status': 'created',
                        'message': 'Stock added successfully',
                        'stock': created,
                    }
                )
            except Exception:
                results.append(
                    {
                        'identifier': identifier,
                        'resolved_ticker': None,
                        'status': 'error',
                        'message': 'Unexpected error during processing',
                        'stock': None,
                    }
                )

        created_count = sum(result['status'] == 'created' for result in results)
        return {
            'watchlist_id': payload.watchlist_id,
            'results': results,
            'created_count': created_count,
            'failed_count': len(results) - created_count,
        }
