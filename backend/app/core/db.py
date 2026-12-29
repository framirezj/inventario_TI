from collections.abc import Generator, Iterator
from contextlib import contextmanager
from typing import Annotated

from sqlalchemy import BigInteger, Integer, create_engine
from sqlalchemy.orm import DeclarativeBase, Session, mapped_column, sessionmaker

from app.core.config import settings

# PK numérica: BIGINT en PostgreSQL, INTEGER en SQLite (para pruebas locales sin PG).
IntPK = Annotated[
    int,
    mapped_column(
        BigInteger().with_variant(Integer, "sqlite"),
        primary_key=True,
        autoincrement=True,
    ),
]

_connect_args = {"check_same_thread": False} if settings.database_url.startswith("sqlite") else {}

engine = create_engine(
    settings.database_url,
    pool_pre_ping=True,
    connect_args=_connect_args,
)

SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@contextmanager
def transaccion(db: Session) -> Iterator[None]:
    """Ejecuta un bloque y hace commit; ante cualquier error hace rollback y relanza."""
    try:
        yield
        db.commit()
    except Exception:
        db.rollback()
        raise
