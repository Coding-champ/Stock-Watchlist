"""Add user-confirmed expiry dates for watchlists and stock associations."""

from pathlib import Path
import sys
from sqlalchemy import create_engine, text
import os

project_root = Path(__file__).parent.parent.parent.parent
sys.path.insert(0, str(project_root))

try:
    from backend.app.database import engine
except Exception:
    engine = create_engine(os.getenv("DATABASE_URL", "sqlite:///./stock_watchlist.db"))


def upgrade():
    with engine.begin() as conn:
        for column, definition in (
            ("expiry_enabled", "BOOLEAN NOT NULL DEFAULT FALSE"),
            ("expiry_date", "TIMESTAMP NULL"),
        ):
            try:
                conn.execute(text(f"ALTER TABLE watchlists ADD COLUMN {column} {definition}"))
            except Exception:
                pass
        for column, definition in (
            ("expiry_enabled", "BOOLEAN NOT NULL DEFAULT FALSE"),
            ("expiry_date", "TIMESTAMP NULL"),
        ):
            try:
                conn.execute(text(f"ALTER TABLE stocks_in_watchlist ADD COLUMN {column} {definition}"))
            except Exception:
                pass
        conn.execute(text("""
            CREATE TABLE IF NOT EXISTS watchlist_expiry_notifications (
                id INTEGER PRIMARY KEY,
                target_type VARCHAR NOT NULL,
                watchlist_id INTEGER REFERENCES watchlists(id) ON DELETE SET NULL,
                stock_watchlist_id INTEGER REFERENCES stocks_in_watchlist(id) ON DELETE SET NULL,
                stock_id INTEGER REFERENCES stocks(id) ON DELETE SET NULL,
                due_at TIMESTAMP NOT NULL,
                status VARCHAR NOT NULL DEFAULT 'pending',
                resolved_action VARCHAR NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                resolved_at TIMESTAMP NULL
            )
        """))
        conn.execute(text("""
            CREATE INDEX IF NOT EXISTS idx_expiry_notification_status
            ON watchlist_expiry_notifications(status)
        """))


if __name__ == "__main__":
    upgrade()
