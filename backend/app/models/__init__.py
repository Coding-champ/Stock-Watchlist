"""Backward-compatible facade for the model package.

Implementations live in backend.app.models_pkg (split by domain).
Existing imports (`from backend.app.models import Stock`,
`from backend.app import models`) continue to work unchanged, and
importing this module registers all tables on Base.metadata.
"""

from backend.app.models_pkg import *  # noqa: F401,F403
from backend.app.models_pkg import __all__ as _pkg_all

__all__ = list(_pkg_all)
