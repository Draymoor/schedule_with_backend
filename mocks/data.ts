import { DateTime } from 'luxon'

import type { ScheduleBooking, ScheduleEvent, ScheduleRoom } from '../src/types/schedule.ts'
import type { User } from '../src/types/session.ts'

export interface MockUser extends User {
  password: string
  bookings: ScheduleBooking[]
}

const today = DateTime.now().setZone('Europe/Moscow')
export const demoDate = today.toISODate()!
export const tomorrow = today.plus({ days: 1 }).toISODate()!

export const rooms: ScheduleRoom[] = [
  { id: 'a101', name: 'А-101' },
  { id: 'a102', name: 'А-102' },
  { id: 'b201', name: 'Б-201' },
  { id: 'b202', name: 'Б-202' },
]

export const events: ScheduleEvent[] = [
  {
    id: 'seminar',
    ownerId: 'anna',
    date: demoDate,
    roomId: 'a101',
    title: 'Научный семинар',
    startTime: '09:00',
    endTime: '10:30',
    responsible: 'Анна Смирнова',
  },
  {
    id: 'lecture',
    ownerId: null,
    date: demoDate,
    roomId: 'a102',
    title: 'Введение в программирование',
    startTime: '09:30',
    endTime: '11:00',
    responsible: 'Михаил Петров',
  },
  {
    id: 'projects',
    ownerId: null,
    date: demoDate,
    roomId: 'b201',
    title: 'Защита проектов',
    startTime: '11:00',
    endTime: '13:00',
    responsible: 'Елена Волкова',
  },
  {
    id: 'workshop',
    ownerId: 'anna',
    date: demoDate,
    roomId: 'a101',
    title: 'Практикум по анализу данных',
    startTime: '12:00',
    endTime: '13:30',
    responsible: 'Анна Смирнова',
  },
  {
    id: 'meeting',
    ownerId: 'ivan',
    date: demoDate,
    roomId: 'b202',
    title: 'Встреча студенческого совета',
    startTime: '14:00',
    endTime: '15:30',
    responsible: 'Иван Соколов',
  },
  {
    id: 'consultation',
    ownerId: null,
    date: tomorrow,
    roomId: 'a102',
    title: 'Консультация по курсовым работам',
    startTime: '10:00',
    endTime: '11:30',
    responsible: 'Михаил Петров',
  },
]

export const users: MockUser[] = [
  {
    id: 'anna',
    login: 'anna',
    name: 'Анна Смирнова',
    role: 'user',
    password: 'anna123',
    bookings: [
      {
        id: 'study-group',
        date: demoDate,
        roomId: 'a102',
        title: 'Подготовка к экзамену',
        startTime: '16:00',
        endTime: '17:30',
        status: 'pending',
      },
      {
        id: 'late-project',
        date: tomorrow,
        roomId: 'b201',
        title: 'Работа над проектом',
        startTime: '22:00',
        endTime: '24:00',
        status: 'pending',
      },
    ],
  },
  {
    id: 'ivan',
    login: 'ivan',
    name: 'Иван Соколов',
    role: 'organizer',
    password: 'ivan123',
    bookings: [
      {
        id: 'presentation',
        date: demoDate,
        roomId: 'b202',
        title: 'Подготовка к выступлению',
        startTime: '18:00',
        endTime: '19:00',
        status: 'pending',
      },
    ],
  },
  {
    id: 'admin',
    login: 'admin',
    name: 'Администратор',
    role: 'admin',
    password: 'admin123',
    bookings: [
      {
        id: 'equipment-check',
        date: demoDate,
        roomId: 'b201',
        title: 'Проверка оборудования',
        startTime: '20:00',
        endTime: '21:00',
        status: 'pending',
      },
    ],
  },
]
