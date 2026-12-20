"""HTTP-роуты: тонкие обработчики над сервисами. Контракт — mocks/server.ts."""
from urllib.parse import parse_qsl

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session

from ..db import get_session
from ..models import Event
from ..models import Booking, Room, User
from ..services import admin, bookings, events, publication, sessions
from ..services.schedule import booking_dict, event_dict, pending_count
from ..services.sessions import SESSION_COOKIE, logout
from ..validation import ApiError, local_date

router = APIRouter()


def _query(request: Request) -> list[tuple[str, str]]:
    return parse_qsl(request.url.query, keep_blank_values=True)


def _check_week_query(request: Request, required: bool):
    """weekQueryRoute: ровно один параметр weekStart; валидный понедельник либо 400."""
    pairs = _query(request)
    keys = [key for key, _ in pairs]
    if len(keys) != len(set(keys)):
        raise ApiError(400, 'Unexpected query property weekStart')
    params = dict(pairs)
    if params and set(params) != {'weekStart'}:
        raise ApiError(400, 'Unexpected query property')
    value = params.get('weekStart')
    if value is None:
        if required:
            raise ApiError(400, 'weekStart is required')
        return None
    date = local_date(value)
    if date is None or date.weekday() != 0:
        raise ApiError(400, 'Укажите дату понедельника в формате YYYY-MM-DD')
    return value


def _body(request: Request):
    # mock читает request.body без strict-типов: не-объекты (в т.ч. null) проходят дальше
    return request.state.json_body


def _require_user(request: Request, db: Session):
    user = sessions.current_user(request, db)
    if not user:
        raise ApiError(401, 'Для доступа нужно войти')
    return user


def _require_organizer(request: Request, db: Session):
    user = sessions.current_user(request, db)
    if not user:
        raise ApiError(401, 'Для доступа нужно войти')
    if user.role != 'organizer':
        raise ApiError(403, 'Действие доступно только организатору')
    return user


def _require_admin(request: Request, db: Session):
    user = sessions.current_user(request, db)
    if not user:
        raise ApiError(401, 'Для доступа нужно войти')
    if user.role != 'admin':
        raise ApiError(403, 'Действие доступно только администратору')
    return user


def _session_response(user) -> dict:
    return {'user': None if user is None else {
        'id': user.id, 'login': user.login, 'name': user.name, 'role': user.role}}


@router.get('/api/session')
def get_session_route(request: Request, db: Session = Depends(get_session)):
    return _session_response(sessions.current_user(request, db))


@router.post('/api/login')
def login_route(request: Request, db: Session = Depends(get_session)):
    body = _body(request)
    sessions.check_login_schema(body)
    user = db.query(User).filter(
        User.login == body.get('login'),
        User.password == body.get('password'),
    ).first()
    if user is None or user.blocked:
        return JSONResponse({'message': 'Неверный логин или пароль'}, status_code=401)
    session_id = sessions.login(user)
    response = JSONResponse(_session_response(user))
    response.set_cookie(SESSION_COOKIE, session_id, httponly=True, samesite='lax', path='/')
    return response


@router.post('/api/logout')
def logout_route(request: Request):
    logout(request.cookies.get(SESSION_COOKIE))
    response = JSONResponse({'user': None})
    response.set_cookie(SESSION_COOKIE, '', httponly=True, samesite='lax', path='/')
    return response


@router.get('/api/schedule')
def schedule_route(request: Request, db: Session = Depends(get_session)):
    week = _check_week_query(request, required=True)
    rooms = [{'id': room.id, 'name': room.name} for room in db.query(Room).order_by(Room.id).all()]
    events_list = [event_dict(event) for event in db.query(Event).order_by(Event.id).all()]
    return {'rooms': rooms, 'events': [event for event in events_list
                                       if _week_start(event['date']) == week]}


def _week_start(value: str) -> str:
    date = local_date(value)
    return date.fromordinal(date.toordinal() - date.weekday()).isoformat()


@router.get('/api/me/bookings')
def me_bookings_list(request: Request, db: Session = Depends(get_session)):
    user = _require_user(request, db)
    week = _check_week_query(request, required=False)
    bookings_list = db.query(Booking)\
        .filter(Booking.user_id == user.id)\
        .order_by(Booking.date, Booking.id).all()
    if week is None:
        rooms = [{'id': room.id, 'name': room.name} for room in db.query(Room).order_by(Room.id).all()]
        return {'bookings': [booking_dict(booking) for booking in bookings_list], 'rooms': rooms}
    return [booking_dict(booking) for booking in bookings_list if _week_start(booking.date) == week]


@router.post('/api/me/bookings', status_code=201)
def me_bookings_submit(request: Request, db: Session = Depends(get_session)):
    user = _require_user(request, db)
    return bookings.submit(db, user, _body(request))


@router.get('/api/me/bookings/{booking_id}')
def me_booking_detail(request: Request, booking_id: str, db: Session = Depends(get_session)):
    user = sessions.current_user(request, db)
    if not user:
        raise ApiError(401, 'Для доступа к заявке нужно войти')
    booking = db.get(Booking, booking_id)
    if booking is None or booking.user_id != user.id:
        raise ApiError(404, 'Заявка не найдена')
    rooms = [{'id': room.id, 'name': room.name} for room in db.query(Room).order_by(Room.id).all()]
    return {'booking': booking_dict(booking), 'rooms': rooms}


@router.patch('/api/me/bookings/{booking_id}')
def me_booking_edit(request: Request, booking_id: str, db: Session = Depends(get_session)):
    user = sessions.current_user(request, db)
    if not user:
        raise ApiError(401, 'Для доступа к заявке нужно войти')
    return bookings.edit(db, user, booking_id, _body(request))


@router.post('/api/me/bookings/{booking_id}/withdraw')
def me_booking_withdraw(request: Request, booking_id: str, db: Session = Depends(get_session)):
    user = sessions.current_user(request, db)
    if not user:
        raise ApiError(401, 'Для доступа к заявке нужно войти')
    return bookings.withdraw(db, user, booking_id, _body(request))


@router.post('/api/organizer/events', status_code=201)
def organizer_event_create(request: Request, db: Session = Depends(get_session)):
    _require_organizer(request, db)
    return events.create(db, sessions.current_user(request, db), _body(request))


@router.post('/api/organizer/events/move')
def organizer_event_move(request: Request, db: Session = Depends(get_session)):
    organizer = _require_organizer(request, db)
    return events.move(db, organizer, _body(request))


@router.get('/api/events/{event_id}')
def event_detail(event_id: str, db: Session = Depends(get_session)):
    event = db.get(Event, event_id)
    if event is None:
        raise ApiError(404, 'Мероприятие не найдено')
    return event_dict(event)


@router.patch('/api/organizer/events/{event_id}')
def organizer_event_edit(request: Request, event_id: str, db: Session = Depends(get_session)):
    _require_organizer(request, db)
    return events.edit(db, event_id, _body(request))


@router.post('/api/organizer/events/{event_id}/cancel')
def organizer_event_cancel(request: Request, event_id: str, db: Session = Depends(get_session)):
    _require_organizer(request, db)
    return events.cancel(db, event_id, _body(request))


@router.get('/api/organizer/bookings')
def organizer_bookings_list(request: Request, db: Session = Depends(get_session)):
    _require_organizer(request, db)
    week = _check_week_query(request, required=True)
    return publication.incoming(db, week)


@router.get('/api/organizer/bookings/count')
def organizer_bookings_count(request: Request, db: Session = Depends(get_session)):
    _require_organizer(request, db)
    return {'count': pending_count(db)}


@router.post('/api/organizer/bookings/publish')
def organizer_bookings_publish(request: Request, db: Session = Depends(get_session)):
    organizer = _require_organizer(request, db)
    return publication.publish(db, organizer, _body(request))


@router.patch('/api/organizer/bookings/{booking_id}/placement')
def organizer_booking_placement(request: Request, booking_id: str, db: Session = Depends(get_session)):
    _require_organizer(request, db)
    return publication.placement(db, booking_id, _body(request))


@router.post('/api/organizer/bookings/{booking_id}/reject')
def organizer_booking_reject(request: Request, booking_id: str, db: Session = Depends(get_session)):
    _require_organizer(request, db)
    return publication.reject(db, booking_id, _body(request))


@router.get('/api/rooms')
def rooms_list(request: Request, db: Session = Depends(get_session)):
    _require_admin(request, db)
    return admin.rooms_list(db)


@router.post('/api/rooms', status_code=201)
def room_create(request: Request, db: Session = Depends(get_session)):
    _require_admin(request, db)
    return admin.room_create(db, _body(request))


@router.patch('/api/rooms/{room_id}')
def room_update(request: Request, room_id: str, db: Session = Depends(get_session)):
    _require_admin(request, db)
    return admin.room_update(db, room_id, _body(request))


@router.delete('/api/rooms/{room_id}')
def room_delete(request: Request, room_id: str, db: Session = Depends(get_session)):
    _require_admin(request, db)
    admin.room_delete(db, room_id)
    return JSONResponse(None, status_code=204)


@router.get('/api/users')
def users_list(request: Request, db: Session = Depends(get_session)):
    _require_admin(request, db)
    return admin.users_list(db)


@router.post('/api/users')
def user_create(request: Request, db: Session = Depends(get_session)):
    _require_admin(request, db)
    return JSONResponse(admin.user_create(db, _body(request)), status_code=201)


@router.patch('/api/users/{user_id}')
def user_update(request: Request, user_id: str, db: Session = Depends(get_session)):
    _require_admin(request, db)
    return admin.user_update(db, user_id, _body(request))


@router.delete('/api/users/{user_id}')
def user_delete(request: Request, user_id: str, db: Session = Depends(get_session)):
    _require_admin(request, db)
    admin.user_delete(db, user_id)
    return JSONResponse(None, status_code=204)


@router.get('/api/health')
def health(db: Session = Depends(get_session)):
    from sqlalchemy import text
    try:
        db.execute(text('SELECT 1'))
    except Exception:
        raise ApiError(503, 'База данных недоступна')
    return {'status': 'ok', 'database': 'connected'}