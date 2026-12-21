from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from .config import DATABASE_URL


class Base(DeclarativeBase):
    pass


def make_engine(database_url: str):
    from sqlalchemy.pool import StaticPool

    if database_url == 'sqlite://':
        return create_engine(database_url, future=True, poolclass=StaticPool,
                             connect_args={'check_same_thread': False})
    return create_engine(database_url, future=True)


engine = make_engine(DATABASE_URL)
SessionLocal = sessionmaker(bind=engine, autoflush=False, future=True)


def get_session():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()