"""Сессии — в памяти процесса (ContextVar), как в mock: одно приложение = одно хранилище."""
import uuid
from contextvars import ContextVar
from ..validation import ApiError

from ..models import User

SESSION_COOKIE = 'schedule_session'

# Хранилище сессий (user_id -> session_id) привязано к контексту приложения (create_app).
_store: ContextVar[dict] = ContextVar('schedule_sessions', default={})


def set_session_store(store: dict) -> None:
    _store.set(store)


def reset_sessions() -> None:
    _store.set({})


def _user_id(request) -> str | None:
    session_id = request.cookies.get(SESSION_COOKIE)
    if not session_id:
        return None
    for user_id, value in _store.get().items():
        if value == session_id:
            return user_id
    return None


def current_user(request, db):
    user_id = _user_id(request)
    if user_id is None:
        return None
    return db.get(User, user_id)


def require_organizer(request, db):
    user = current_user(request, db)
    if not user:
        raise ApiError(401, 'Для доступа нужно войти')
    if user.role != 'organizer':
        raise ApiError(403, 'Действие доступно только организатору')
    return user


def login(user: User) -> str:
    session_id = str(uuid.uuid4())
    store = _store.get()
    store.pop(user.id, None)  # повторный вход убивает предыдущую сессию этого пользователя
    store[user.id] = session_id
    return session_id


def logout(session_id: str | None) -> None:
    if session_id:
        store = _store.get()
        for user_id, value in list(store.items()):
            if value == session_id:
                del store[user_id]


def check_login_schema(body) -> None:
    """Пустые/отсутствующие поля логина или пароля — 400 (как fastify minLength: 1)."""
    if not isinstance(body, dict):
        raise ApiError(400, 'Body must be an object')
    for field in ('login', 'password'):
        value = body.get(field)
        if not isinstance(value, str) or value == '':
            raise ApiError(400, f'body/{field} must be defined')


def require_user(request, db):
    user = current_user(request, db)
    if not user:
        raise ApiError(401, 'Для доступа нужно войти')
    return user
