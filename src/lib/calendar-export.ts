import ICAL from 'ical.js'

import { localDate } from './calendar.ts'

import type { ScheduleEvent, ScheduleRoom } from '../types/schedule.ts'

function calendarTime (date: string, time: string) {
  const instant = localDate(`${date}T${time}`).toJSDate()
  return ICAL.Time.fromJSDate(instant, true)
}

function normalizeLineBreaks (text: string) {
  return text.replace(/\r\n?/g, '\n')
}

export function generateCalendar (events: readonly ScheduleEvent[], rooms: readonly ScheduleRoom[]): string {
  if (!events.length) throw new Error('Выберите хотя бы одно мероприятие для экспорта')

  const calendar = new ICAL.Component('vcalendar')
  calendar.addPropertyWithValue('version', '2.0')
  calendar.addPropertyWithValue('prodid', '-//SFEDU//Хронограф//RU')

  const stamp = ICAL.Time.fromJSDate(new Date(), true)
  const roomNames = new Map(rooms.map(room => [room.id, room.name]))

  for (const event of events) {
    const entry = new ICAL.Event()
    entry.uid = `${event.id}@sfedu-schedule`
    entry.startDate = calendarTime(event.date, event.startTime)
    entry.endDate = calendarTime(event.date, event.endTime)
    entry.summary = normalizeLineBreaks(event.title)
    entry.location = normalizeLineBreaks(roomNames.get(event.roomId) ?? event.roomId)
    entry.description = `Ответственный: ${normalizeLineBreaks(event.responsible)}`
    entry.component.addPropertyWithValue('dtstamp', stamp)
    calendar.addSubcomponent(entry.component)
  }

  return ICAL.stringify(calendar.toJSON())
}
