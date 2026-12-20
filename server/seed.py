"""Демо-данные как в mocks/data.ts; даты демо-дня фиксируются при импорте."""
from datetime import date as Date, timedelta

from sqlalchemy.orm import Session

from server.app.models import Booking, Event, Room, User

DEMO_DATE = Date.today().isoformat()
TOMORROW = (Date.today() + timedelta(days=1)).isoformat()

ROOMS = [
    ('a101', 'А-101'),
    ('a102', 'А-102'),
    ('b201', 'Б-201'),
    ('b202', 'Б-202'),
]

USERS = [
    ('anna', 'anna', 'Анна Смирнова', 'user', 'anna123'),
    ('ivan', 'ivan', 'Иван Соколов', 'organizer', 'ivan123'),
    ('admin', 'admin', 'Администратор', 'admin', 'admin123'),
]


def seed_all(db: Session, demo_date: str | None = None, tomorrow: str | None = None) -> None:
    demo_date = demo_date or DEMO_DATE
    tomorrow = tomorrow or TOMORROW
    if db.query(Booking).count() and db.query(Event).count():
        return
    for room_id, name in ROOMS:
        db.add(Room(id=room_id, name=name))
    for user_id, login, name, role, password in USERS:
        db.add(User(id=user_id, login=login, name=name, role=role, password=password, blocked=False))
    # SQLAlchemy 2.1.10 сортирует вставку не по FK (баг топосорта), поэтому
    # коммитим слоями: rooms/users → events → bookings.
    db.commit()

    events = [
        ('seminar', 'anna', demo_date, 'a101', 'Научный семинар', '09:00', '10:30', 'Анна Смирнова'),
        ('lecture', None, demo_date, 'a102', 'Введение в программирование', '09:30', '11:00', 'Михаил Петров'),
        ('projects', None, demo_date, 'b201', 'Защита проектов', '11:00', '13:00', 'Елена Волкова'),
        ('workshop', 'anna', demo_date, 'a101', 'Практикум по анализу данных', '12:00', '13:30', 'Анна Смирнова'),
        ('meeting', 'ivan', demo_date, 'b202', 'Встреча студенческого совета', '14:00', '15:30', 'Иван Соколов'),
        ('consultation', None, tomorrow, 'a102', 'Консультация по курсовым работам', '10:00', '11:30', 'Михаил Петров'),
    ]
    for event_id, owner_id, date, room_id, title, start, end, responsible in events:
        db.add(Event(id=event_id, date=date, room_id=room_id, title=title,
                     start_time=start, end_time=end, owner_id=owner_id, responsible=responsible))
    db.commit()

    bookings = [
        ('study-group', 'anna', demo_date, 'a102', 'Подготовка к экзамену', '16:00', '17:30'),
        ('late-project', 'anna', tomorrow, 'b201', 'Работа над проектом', '22:00', '24:00'),
        ('presentation', 'ivan', demo_date, 'b202', 'Подготовка к выступлению', '18:00', '19:00'),
        ('equipment-check', 'admin', demo_date, 'b201', 'Проверка оборудования', '20:00', '21:00'),
    ]
    for booking_id, user_id, date, room_id, title, start, end in bookings:
        db.add(Booking(id=booking_id, user_id=user_id, event_id=None, replaces_event_id=None,
                       date=date, room_id=room_id, title=title, start_time=start,
                       end_time=end, status='pending'))
    db.commit()


if __name__ == '__main__':
    from server.app.db import SessionLocal
    with SessionLocal() as db:
        seed_all(db)
    print('seeded')