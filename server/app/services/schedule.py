"""Перенос бизнес-логики mocks/server.ts. dict-формы записей совпадают с ScheduleEvent/ScheduleBooking."""
from sqlalchemy.orm import Session

from ..models import Booking, Event, OrganizerEventCreation, OrganizerEventMove, User, UserPublication, UserSubmission
from ..validation import ApiError, fields_changed, slots_overlap, week_start


def event_dict(event: Event) -> dict:
    return {
        'id': event.id,
        'date': event.date,
        'roomId': event.room_id,
        'title': event.title,
        'startTime': event.start_time,
        'endTime': event.end_time,
        'ownerId': event.owner_id,
        'responsible': event.responsible,
    }


def booking_dict(booking: Booking, *, with_owner: bool = False) -> dict:
    data = {
        'id': booking.id,
        'date': booking.date,
        'roomId': booking.room_id,
        'title': booking.title,
        'startTime': booking.start_time,
        'endTime': booking.end_time,
        'status': booking.status,
    }
    if booking.event_id is not None:
        data['eventId'] = booking.event_id
    if booking.replaces_event_id is not None:
        data['replacesEventId'] = booking.replaces_event_id
    return data


def find_booking(db: Session, booking_id: str):
    booking = db.get(Booking, booking_id)
    if booking is None:
        return None
    applicant = db.get(User, booking.user_id)
    return booking, applicant.name


def find_event_booking(db: Session, event: Event):
    if event.owner_id is None:
        return None
    return db.query(Booking).filter(
        Booking.event_id == event.id, Booking.status == 'confirmed').first()


def apply_event_changes(db: Session, event: Event, changes: dict) -> None:
    booking = find_event_booking(db, event)
    if booking is not None:
        booking.date = changes.get('date', booking.date)
        booking.room_id = changes.get('roomId', booking.room_id)
        booking.title = changes.get('title', booking.title)
        booking.start_time = changes.get('startTime', booking.start_time)
        booking.end_time = changes.get('endTime', booking.end_time)
    event.date = changes.get('date', event.date)
    event.room_id = changes.get('roomId', event.room_id)
    event.title = changes.get('title', event.title)
    event.start_time = changes.get('startTime', event.start_time)
    event.end_time = changes.get('endTime', event.end_time)


def cancel_event_booking(db: Session, event: Event) -> None:
    booking = find_event_booking(db, event)
    if booking is None:
        return
    booking.status = 'cancelled'
    booking.event_id = None


def own_bookings(db: Session, user: User):
    return db.query(Booking).filter(Booking.user_id == user.id).order_by(Booking.id).all()


def pending_bookings(db: Session, week: str | None):
    query = db.query(Booking).filter(Booking.status == 'pending').order_by(Booking.id)
    if week is not None:
        query = query.filter(Booking.date.isnot(None))
    return query.all()


def pending_count(db: Session) -> int:
    return db.query(Booking).filter(Booking.status == 'pending').count()


def _retry_lookup(db: Session, model, user_id: str, request_id: str):
    return db.get(model, {'user_id': user_id, 'request_id': request_id})


def retry_or_conflict(db: Session, model, user_id: str, request_id: str, body: dict, message: str, with_result: bool = True):
    """Возвращает сохранённый snapshot или None; при несовпадении body — 409."""
    previous = _retry_lookup(db, model, user_id, request_id)
    if previous is None:
        return None
    if previous.body_json == body:
        return previous.result_json if with_result else previous
    raise ApiError(409, message)