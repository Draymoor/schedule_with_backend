# Создание приложения.
import asyncio
import json
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.orm import sessionmaker

from . import models  # noqa: F401
from .api.routes import router
from .config import CORS_ORIGINS, DATABASE_URL, MAX_BODY_BYTES
from .db import Base, get_session as default_get_session, make_engine


def create_app(database_url: str | None = None, seed: bool = False,
               demo_date: str | None = None, tomorrow: str | None = None, *,
               create_tables: bool = True):
    url = database_url or DATABASE_URL
    engine = make_engine(url)
    if create_tables:
        Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, autoflush=False, future=True)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        # bcrypt блокирует event loop
        if seed:
            await asyncio.to_thread(_seed, Session, demo_date, tomorrow)
        yield
        engine.dispose()

    app = FastAPI(lifespan=lifespan)
    app.add_middleware(CORSMiddleware, allow_origins=CORS_ORIGINS,
                       allow_credentials=True, allow_methods=['*'], allow_headers=['*'])

    @app.middleware('http')
    async def request_limits(request: Request, call_next):
        request.state.json_body = None
        if request.method in ('POST', 'PATCH', 'PUT', 'DELETE'):
            raw = await request.body()
            if len(raw) > MAX_BODY_BYTES:
                return JSONResponse({'message': 'Тело запроса слишком большое'}, status_code=413)
            if raw:
                try:
                    request.state.json_body = json.loads(raw)
                except (ValueError, UnicodeDecodeError):
                    return JSONResponse({'message': 'Некорректный JSON в теле запроса'}, status_code=400)
        response = await call_next(request)
        response.headers['Cache-Control'] = 'no-store'
        return response

    @app.exception_handler(HTTPException)
    async def http_exception(request: Request, exc: HTTPException):
        return JSONResponse({'message': exc.detail}, status_code=exc.status_code)

    def get_db_session():
        db = Session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[default_get_session] = get_db_session
    app.include_router(router)

    app.state.engine = engine
    app.state.Session = Session
    return app


def _seed(Session, demo_date, tomorrow):
    from server.seed import seed_all
    with Session() as db:
        seed_all(db, demo_date, tomorrow)


app = create_app()

