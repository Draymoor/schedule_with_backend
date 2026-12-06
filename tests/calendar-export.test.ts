import assert from 'node:assert/strict'
import { test } from 'node:test'
import ICAL from 'ical.js'

import { generateCalendar } from '../src/lib/calendar-export.ts'

import type { ScheduleEvent } from '../src/types/schedule.ts'

const rooms = [{ id: 'a101', name: 'А-101, корпус А' }, { id: 'b201', name: 'Б-201' }]
const seminar: ScheduleEvent = {
  id: 'seminar',
  date: '2026-12-31',
  roomId: 'a101',
  title: 'Научный семинар, часть 1; обсуждение\\итоги\nВопросы участников',
  startTime: '23:30',
  endTime: '24:00',
  ownerId: null,
  responsible: 'Анна Смирнова',
}
const lecture: ScheduleEvent = {
  ...seminar,
  id: 'lecture',
  date: '2027-01-01',
  roomId: 'b201',
  title: 'Открытая лекция',
  startTime: '00:00',
  endTime: '03:15',
  responsible: 'Иван Соколов\r\nКафедра',
}

function readCalendar (events: ScheduleEvent[]) {
  const contents = generateCalendar(events, rooms)
  return ICAL.Component.fromString(contents)
}

test('calendar export preserves event details and converts Moscow midnight to UTC', () => {
  const calendar = readCalendar([seminar, lecture])
  assert.equal(calendar.name, 'vcalendar')
  assert.equal(calendar.getFirstPropertyValue('version'), '2.0')
  assert.ok(calendar.getFirstPropertyValue('prodid'))

  const events = calendar.getAllSubcomponents('vevent').map(component => new ICAL.Event(component))
  assert.equal(events.length, 2)
  assert.notEqual(events[0]!.uid, events[1]!.uid)

  for (const [source, room, start, end] of [
    [seminar, rooms[0]!.name, '20261231T203000Z', '20261231T210000Z'],
    [lecture, rooms[1]!.name, '20261231T210000Z', '20270101T001500Z'],
  ] as const) {
    const event = events.find(event => event.summary === source.title)
    assert.ok(event)
    assert.ok(event.uid)
    assert.equal(event.location, room)
    assert.ok(event.description.includes(source.responsible.replace('\r\n', '\n')))
    assert.equal(event.startDate.toICALString(), start)
    assert.equal(event.endDate.toICALString(), end)

    const stamp = event.component.getFirstPropertyValue('dtstamp')
    assert.ok(stamp instanceof ICAL.Time)
    assert.match(stamp.toICALString(), /^\d{8}T\d{6}Z$/)
  }
})

test('a renamed or rescheduled event keeps its UID when exported again', () => {
  const original = readCalendar([seminar]).getFirstSubcomponent('vevent')!
  const edited = { ...lecture, id: seminar.id, title: 'Вечерний семинар' }
  const updatedCalendar = readCalendar([lecture, edited])
  const exported = updatedCalendar.getAllSubcomponents('vevent')
  const updated = exported.find(event => event.getFirstPropertyValue('summary') === edited.title)

  assert.ok(updated)
  assert.equal(updated.getFirstPropertyValue('uid'), original.getFirstPropertyValue('uid'))
})

test('calendar export requires a selected event', () => {
  assert.throws(() => generateCalendar([], rooms), /выберите/i)
})
