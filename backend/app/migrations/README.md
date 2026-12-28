# Historische Migrationsskripte (veraltet)

> **Hinweis:** Die Skripte in diesem Verzeichnis (`backend/app/migrations/`) sowie
> `scripts/run_migration.py` sind **historisch** und werden nicht mehr aktiv weitergeführt.
>
> Seit Einführung von Alembic (`alembic/` mit Baseline `0001_baseline`) erfolgen alle
> Datenbank-Schemaänderungen ausschließlich über Alembic-Revisionen:
>
> - Migrationen ausführen: `alembic upgrade head`
> - Neue Revision nach Modelländerung erzeugen: `alembic revision --autogenerate -m "<beschreibung>"`
> - Bestehende Datenbank ohne `alembic_version` (oder mit altem Stand) auf Baseline setzen:
>   `alembic stamp --purge 0001_baseline`
> - Drift prüfen: `alembic check`
