import { shiftDate, today } from '../lib/calendar.ts'

import type { ScheduleEvent, ScheduleRoom } from '../types/schedule.ts'

export const demoDate = today()

export const rooms: ScheduleRoom[] = [
  { id: 'a101', name: 'А-101' },
  { id: 'a102', name: 'А-102' },
  { id: 'b201', name: 'Б-201' },
  { id: 'b202', name: 'Б-202' },
]

export const events: ScheduleEvent[] = [
  {
    id: 'seminar',
    date: demoDate,
    roomId: 'a101',
    title: 'Научный семинар',
    startTime: '09:00',
    endTime: '10:30',
    responsible: 'Анна Смирнова',
  },
  {
    id: 'lecture',
    date: demoDate,
    roomId: 'a102',
    title: 'Введение в программирование',
    startTime: '09:30',
    endTime: '11:00',
    responsible: 'Михаил Петров',
  },
  {
    id: 'projects',
    date: demoDate,
    roomId: 'b201',
    title: 'Защита проектов',
    startTime: '11:00',
    endTime: '13:00',
    responsible: 'Елена Волкова',
  },
  {
    id: 'workshop',
    date: demoDate,
    roomId: 'a101',
    title: 'Практикум по анализу данных',
    startTime: '12:00',
    endTime: '13:30',
    responsible: 'Анна Смирнова',
  },
  {
    id: 'meeting',
    date: demoDate,
    roomId: 'b202',
    title: 'Встреча студенческого совета',
    startTime: '14:00',
    endTime: '15:30',
    responsible: 'Иван Соколов',
  },
  {
    id: 'consultation',
    date: shiftDate(demoDate, 1),
    roomId: 'a102',
    title: 'Консультация по курсовым работам',
    startTime: '10:00',
    endTime: '11:30',
    responsible: 'Михаил Петров',
  },
]
