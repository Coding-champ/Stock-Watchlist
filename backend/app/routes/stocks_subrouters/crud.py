from fastapi import APIRouter

from backend.app.routes.stocks_subrouters import crud_read
from backend.app.routes.stocks_subrouters import crud_write

router = APIRouter(tags=["stocks"])
router.include_router(crud_read.router)
router.include_router(crud_write.router)
