---
description: Python conventions for the backend
applyTo: "**/*.py"
---

- After creating or editing a Python file, run `ruff format <file>` and
  `ruff check --fix <file>` before the next step. (Adjust if you don't use ruff.)
- Target is Python 3.14: use `X | None`, built-in generics and PEP 695 syntax
  (`def first[T](items: list[T]) -> T`, `type` aliases) instead of `TypeVar`.
  Annotations are evaluated lazily, so `from __future__ import annotations`
  is not needed.
- Type hints on all function signatures.
- Google-style docstrings for public functions, classes and modules. Keep them short.
- Comments explain why, never what. State a rationale once at its source,
  not at every call site.
- Imports at the top of the file. Exceptions: circular imports, lazy loading,
  `TYPE_CHECKING` blocks.
- Name functions with action verbs (`get_`, `build_`, `compute_`). Predicates use
  `is_`/`has_`. Properties are exempt.
- Use the project's logger with appropriate levels (DEBUG, INFO, WARNING, ERROR),
  not `print()`. Raise specific exceptions, no bare `except`.
- Database access is async (SQLAlchemy 2.0 style), Pydantic v2 for schemas.
- If a file grows beyond roughly 300 lines, propose a split by responsibility.
