# Сессии в БД.
import uuid
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from ..models import Session as SessionRow, User
from ..validation import ApiError

SESSION_COOKIE = 'schedule_session'

def current_user(request, db) -> User | None:
    session_id = request.cookies.get(SESSION_COOKIE)
    if not session_id:
        return None
    row = db.get(SessionRow, session_id)
    if row is None:
        return None
    return db.get(User, row.user_id)


def login(db: Session, user: User) -> str:
    session_id = str(uuid.uuid4())
    db.query(SessionRow).filter(SessionRow.user_id == user.id).delete(
        synchronize_session=False)
    db.add(SessionRow(id=session_id, user_id=user.id,
                      created_at=datetime.now(timezone.utc).isoformat()))
    db.commit()
    return session_id


def logout(db: Session, session_id: str | None) -> None:
    if session_id:
        db.query(SessionRow).filter(SessionRow.id == session_id).delete(
            synchronize_session=False)
        db.commit()


def check_login_schema(body) -> None:
    # Пустые/отсутствующие поля логина или пароля — 400.
    if not isinstance(body, dict):
        raise ApiError(400, 'Body must be an object')
    for field in ('login', 'password'):
        value = body.get(field)
        if not isinstance(value, str) or value == '':
            raise ApiError(400, f'body/{field} must be defined')