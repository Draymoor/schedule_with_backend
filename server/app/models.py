from sqlalchemy import JSON, Boolean, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base


class Room(Base):
    __tablename__ = 'rooms'

    id: Mapped[str] = mapped_column(String, primary_key=True)
    name: Mapped[str] = mapped_column(String)


class User(Base):
    __tablename__ = 'users'

    id: Mapped[str] = mapped_column(String, primary_key=True)
    login: Mapped[str] = mapped_column(String, unique=True)
    name: Mapped[str] = mapped_column(String)
    role: Mapped[str] = mapped_column(String)
    password_hash: Mapped[str] = mapped_column(String)
    blocked: Mapped[bool] = mapped_column(Boolean, default=False)


class Event(Base):
    __tablename__ = 'events'

    id: Mapped[str] = mapped_column(String, primary_key=True)
    date: Mapped[str] = mapped_column(String)
    room_id: Mapped[str] = mapped_column(ForeignKey('rooms.id'))
    title: Mapped[str] = mapped_column(String)
    start_time: Mapped[str] = mapped_column(String)
    end_time: Mapped[str] = mapped_column(String)
    owner_id: Mapped[str | None] = mapped_column(ForeignKey('users.id'), nullable=True)
    responsible: Mapped[str] = mapped_column(String)


class Booking(Base):
    __tablename__ = 'bookings'

    id: Mapped[str] = mapped_column(String, primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey('users.id'))
    event_id: Mapped[str | None] = mapped_column(String, nullable=True)
    replaces_event_id: Mapped[str | None] = mapped_column(String, nullable=True)
    date: Mapped[str] = mapped_column(String)
    room_id: Mapped[str] = mapped_column(ForeignKey('rooms.id'))
    title: Mapped[str] = mapped_column(String)
    start_time: Mapped[str] = mapped_column(String)
    end_time: Mapped[str] = mapped_column(String)
    status: Mapped[str] = mapped_column(String)


class UserSubmission(Base):
    __tablename__ = 'user_submissions'

    user_id: Mapped[str] = mapped_column(ForeignKey('users.id'), primary_key=True)
    request_id: Mapped[str] = mapped_column(String, primary_key=True)
    body_json: Mapped[dict] = mapped_column(JSON)
    result_json: Mapped[dict] = mapped_column(JSON)


class UserPublication(Base):
    __tablename__ = 'user_publications'

    user_id: Mapped[str] = mapped_column(ForeignKey('users.id'), primary_key=True)
    request_id: Mapped[str] = mapped_column(String, primary_key=True)
    body_json: Mapped[dict] = mapped_column(JSON)
    result_json: Mapped[dict] = mapped_column(JSON)


class OrganizerEventCreation(Base):
    __tablename__ = 'organizer_event_creations'

    organizer_id: Mapped[str] = mapped_column(ForeignKey('users.id'), primary_key=True)
    request_id: Mapped[str] = mapped_column(String, primary_key=True)
    body_json: Mapped[dict] = mapped_column(JSON)
    result_json: Mapped[dict] = mapped_column(JSON)


class OrganizerEventMove(Base):
    __tablename__ = 'organizer_event_moves'

    organizer_id: Mapped[str] = mapped_column(ForeignKey('users.id'), primary_key=True)
    request_id: Mapped[str] = mapped_column(String, primary_key=True)
    body_json: Mapped[dict] = mapped_column(JSON)


class Session(Base):
    __tablename__ = 'sessions'

    id: Mapped[str] = mapped_column(String, primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey('users.id'))
    created_at: Mapped[str] = mapped_column(String)


class BookingEventSnapshot(Base):
    __tablename__ = 'booking_event_snapshots'

    booking_id: Mapped[str] = mapped_column(ForeignKey('bookings.id'), primary_key=True)
    event_json: Mapped[dict] = mapped_column(JSON)