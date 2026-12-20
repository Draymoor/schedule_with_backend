"""Создание приложения с БД-зависимостью через app.dependency_overrides."""
import json

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse

from .api.routes import router
from .config import DATABASE_URL

def create_app(database_url: str | None = None, seed: bool = False,
               demo_date: str | None = None, tomorrow: str | None = None):
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    from sqlalchemy.pool import StaticPool

    from .db import Base
    from . import models  # noqa: F401

    url = database_url or DATABASE_URL
    kwargs = {'future': True, 'connect_args': {'check_same_thread': False},
              'poolclass': StaticPool} if url.startswith('sqlite') else {'future': True}
    engine = create_engine(url, **kwargs)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, autoflush=False, future=True)
    from .services import sessions
    sessions.set_session_store({})

    if seed:
        from server.seed import seed_all
        with Session() as db:
            seed_all(db, demo_date, tomorrow)
    app = FastAPI()

    @app.middleware('http')
    async def guards(request: Request, call_next):
        origin = request.headers.get('origin')
        if origin and request.method in ('POST', 'PATCH', 'PUT', 'DELETE'):
            from urllib.parse import urlparse
            parsed = urlparse(origin)
            forwarded_host = request.headers.get('x-forwarded-host') or request.headers.get('host', '')
            forwarded_proto = request.headers.get('x-forwarded-proto') or parsed.scheme
            same_origin = parsed.netloc == forwarded_host and parsed.scheme == forwarded_proto
            local = parsed.netloc in ('localhost:5173', '127.0.0.1:5173')
            if not (same_origin or local):
                return JSONResponse({'message': 'CSRF-проверка не пройдена'}, status_code=403)
        version = request.headers.get('x-api-version')
        if version is not None and version != '1.0':
            return JSONResponse({'message': 'Несовпадение версий API'}, status_code=400)

        request.state.json_body = None
        if request.method in ('POST', 'PATCH', 'PUT', 'DELETE'):
            raw = await request.body()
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

    def get_session():
        db = Session()
        try:
            yield db
        finally:
            db.close()

    from .db import get_session as default_get_session
    app.dependency_overrides[default_get_session] = get_session
    app.include_router(router)

    app.state.engine = engine
    app.state.Session = Session
    return app


def _default_app():
    try:
        return create_app()
    except Exception:  # БД недоступна при импорте — приложение поднимется лениво
        return FastAPI()


app = _default_app()

