"""Backward-compatible facade for the schema package.

Implementations live in backend.app.schemas_pkg (split by domain).
Existing imports (`from backend.app import schemas`, `schemas.Stock`)
continue to work unchanged.
"""

from backend.app.schemas_pkg import *  # noqa: F401,F403
from backend.app.schemas_pkg import __all__ as _pkg_all

__all__ = list(_pkg_all)
