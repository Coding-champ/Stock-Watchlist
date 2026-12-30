"""Unit-Tests für Alembic-Baseline-Migrationen und Upgrade-Pfade älterer Datenbanken."""

from pathlib import Path
import shutil

from alembic import command
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from sqlalchemy import create_engine, inspect, text

from backend.app import models as _models  # noqa: F401
from backend.app.database import Base


def _make_config(db_url: str, version_locations: str | None = None) -> Config:
    """Erstellt eine Alembic-Config für eine lokale SQLite-Testdatenbank."""
    cfg = Config('alembic.ini')
    cfg.set_main_option('sqlalchemy.url', db_url)
    if version_locations is not None:
        cfg.set_main_option('version_locations', version_locations)
    return cfg


def test_alembic_upgrade_downgrade_roundtrip(tmp_path):
    """Frische Datenbank lässt sich sauber auf head migrieren, zurückrollen und wieder migrieren."""
    db_path = tmp_path / 'fresh.db'
    db_url = f'sqlite:///{db_path}'
    cfg = _make_config(db_url)

    command.upgrade(cfg, 'head')

    engine = create_engine(db_url)
    try:
        inspector = inspect(engine)
        tables = set(inspector.get_table_names())
        assert set(Base.metadata.tables.keys()).issubset(tables)
        with engine.connect() as conn:
            rev = MigrationContext.configure(conn).get_current_revision()
            assert rev == '0001_baseline'

        command.downgrade(cfg, 'base')
        inspector = inspect(engine)
        remaining = set(inspector.get_table_names()) - {'alembic_version'}
        assert remaining == set()

        command.upgrade(cfg, 'head')
        inspector = inspect(engine)
        assert set(Base.metadata.tables.keys()).issubset(set(inspector.get_table_names()))
    finally:
        engine.dispose()


def test_older_database_stamps_and_migrates_forward_preserving_data(tmp_path):
    """Bestehende ältere Datenbank ohne Alembic-Stand lässt sich stampen und vorwärts migrieren."""
    db_path = tmp_path / 'legacy.db'
    db_url = f'sqlite:///{db_path}'

    # Simuliert eine bestehende Bestandsdatenbank ohne alembic_version-Tabelle
    engine = create_engine(db_url)
    try:
        Base.metadata.create_all(bind=engine)
        with engine.begin() as conn:
            conn.execute(
                text(
                    "INSERT INTO watchlists (name, expiry_enabled, created_at, updated_at) VALUES ('Bestand', 0, datetime('now'), datetime('now'))"
                )
            )
    finally:
        engine.dispose()

    # Temporäres Versionsverzeichnis mit Baseline + synthetischer Folge-Migration
    versions_dir = tmp_path / 'versions'
    versions_dir.mkdir()
    shutil.copy(Path('alembic/versions/0001_baseline.py'), versions_dir / '0001_baseline.py')
    (versions_dir / '0002_add_test_note.py').write_text(
        '''"""Test migration from baseline.

Revision ID: 0002_add_test_note
Revises: 0001_baseline
"""
from alembic import op
import sqlalchemy as sa

revision = '0002_add_test_note'
down_revision = '0001_baseline'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('watchlists', sa.Column('migration_marker', sa.String(), nullable=True))


def downgrade() -> None:
    op.drop_column('watchlists', 'migration_marker')
''',
        encoding='utf-8',
    )

    cfg = _make_config(db_url, version_locations=str(versions_dir))
    command.stamp(cfg, '0001_baseline')
    command.upgrade(cfg, 'head')

    engine = create_engine(db_url)
    try:
        inspector = inspect(engine)
        columns = {col['name'] for col in inspector.get_columns('watchlists')}
        assert 'migration_marker' in columns
        with engine.connect() as conn:
            rev = MigrationContext.configure(conn).get_current_revision()
            assert rev == '0002_add_test_note'
            row = conn.execute(text('SELECT name FROM watchlists')).fetchone()
            assert row == ('Bestand',)
    finally:
        engine.dispose()
