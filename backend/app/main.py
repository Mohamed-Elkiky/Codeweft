from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import analyze, health, ws
from app.config import get_settings
from codeweft_core import __version__


def create_app() -> FastAPI:
    settings = get_settings()

    app = FastAPI(title="Codeweft API", version=__version__)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(health.router)
    app.include_router(analyze.router)
    app.include_router(ws.router)
    return app


app = create_app()
