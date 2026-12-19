---
name: db-migration
description: Creates and verifies a database migration after a model change. Use when SQLAlchemy models change or the user asks to add, alter or remove tables, columns, indexes or constraints.
---

# Create and verify a migration

## Steps

1. Confirm the intended schema change and which models are affected.
2. Generate the migration with the project's command
   (<e.g. `alembic revision --autogenerate -m "<message>"`>).
3. Review the generated file by hand. Autogenerate is a draft: renames appear as
   drop and add, and enums, server defaults and some constraints are often missed
   or wrong. Remove unrelated changes.
4. Check data safety. Ask before continuing if the migration:
   - drops or renames a table or column
   - adds a NOT NULL column to an existing table
   - changes a column type
   For these, write an explicit data step (backfill, copy, staged rollout).
5. Verify on a throwaway database, never on one with real data:
   upgrade to head, downgrade one step, upgrade again. Then run the tests.
6. Update docs/architecture.md if it describes the data model.

## Rules

- Never edit a migration that has already been applied elsewhere. Create a new one.
- Implement a working downgrade unless the project states otherwise.

## Final summary

Migration file, what it changes, data risks, verification result.
